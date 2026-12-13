import { calendarDocSchema, type CalendarDoc, type CenterDoc } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { buildBookingReminderEmailMessage, type AuthMailer } from "../auth/mailer.js";
import {
  getMadridDateParts,
  getMadridDayRange,
  madridLocalToUtcMs,
} from "../repositories/booking.js";
import { fetchActivePhysicalCenters } from "../repositories/centers.js";
import { addCalendarDays, type JobLogger } from "./dailyScheduler.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const DAY_NOTE_PROCESS_ID = 96;
const DEFAULT_DELAY_MS = 150;
const DEFAULT_STALE_LOCK_MS = 15 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BookingReminderFailure {
  bookingId: string;
  email: string;
  reason: string;
}

export interface BookingRemindersResult {
  targetDate: string;
  scanned: number;
  eligible: number;
  sent: number;
  skipped: number;
  failed: number;
  dryRun: boolean;
  errors: BookingReminderFailure[];
}

export interface RunBookingRemindersOptions {
  db: Db;
  mailer: AuthMailer;
  webOrigin?: string;
  logger?: JobLogger;
  nowMs?: number;
  /** Override target `YYYY-MM-DD` in `Europe/Madrid`. Defaults to tomorrow relative to `nowMs`. */
  targetDateStr?: string;
  /** When non-empty, only sends reminders to these lowercase email addresses (useful in staging/dev). */
  devAllowlistEmails?: readonly string[];
  /** Polite delay between SMTP sends in milliseconds (default: 150; set 0 in tests). */
  delayMs?: number;
  /** When true, computes eligible reminders without claiming DB records or sending emails. */
  dryRun?: boolean;
  /** Age in ms after which a `"sending"` lock is considered stale and reclaimable (default: 15 min). */
  staleLockMs?: number;
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString().trim();
  }
  return "";
}

function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseDocs<T>(rawDocs: readonly unknown[], parse: (doc: unknown) => T): T[] {
  const out: T[] = [];
  for (const raw of rawDocs) {
    try {
      out.push(parse(raw));
    } catch {
      // Skip malformed legacy docs
    }
  }
  return out;
}

function getStartOfMadridWeekMs(timestampMs: number): number {
  const parts = getMadridDateParts(timestampMs);
  const dayMidnightMs = madridLocalToUtcMs(parts.dateStr, 0);
  return dayMidnightMs - parts.dayOfWeek * DAY_MS;
}

/** Resolves the centerIndex where `workerIndex` is scheduled on `dateStr` (accounting for calendar exceptions). */
function resolveWorkerCenterIndexForDay(
  calendars: readonly CalendarDoc[],
  workerIndex: number,
  dateStr: string,
): number | null {
  if (calendars.length === 0) return null;

  const dayMidMs = madridLocalToUtcMs(dateStr, 12);
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const matching = calendars
    .filter((cal) => cal.from <= dayMidMs && cal.to >= dayMidMs)
    .sort((a, b) => b.from - a.from);
  const cal = matching[0] ?? [...calendars].sort((a, b) => b.from - a.from)[0];
  if (!cal || cal.weeks.length === 0) return null;

  const exception = cal.exceptions.find(
    (ex) => ex.workerIndex === workerIndex && ex.timestamp >= dayStartMs && ex.timestamp <= dayEndMs,
  );
  if (exception) {
    return exception.centerIndex;
  }

  const targetParts = getMadridDateParts(dayMidMs);
  const calStartWeekMs = getStartOfMadridWeekMs(cal.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weeksDiff = Math.max(0, Math.round((targetWeekMs - calStartWeekMs) / WEEK_MS));
  const week = cal.weeks[weeksDiff % cal.weeks.length];
  const daySlots = week?.days[targetParts.dayOfWeek] ?? [];
  const slot = daySlots.find((s) => s.workerIndex === workerIndex);
  return slot ? slot.centerIndex : null;
}

interface ReminderWorker {
  id: string;
  index: number;
  isWaitingList: boolean;
}

function resolveBookingCenter(
  centers: readonly CenterDoc[],
  calendars: readonly CalendarDoc[],
  worker: ReminderWorker | undefined,
  bookingLabel: string,
  dateStr: string,
): CenterDoc | undefined {
  if (worker) {
    const centerIndex = resolveWorkerCenterIndexForDay(calendars, worker.index, dateStr);
    if (centerIndex !== null) {
      const byIndex = centers.find((c) => c.index === centerIndex);
      if (byIndex) return byIndex;
    }
  }

  const normalizedLabel = bookingLabel.trim().toLowerCase();
  if (normalizedLabel) {
    const byLabel = centers.find(
      (c) =>
        c.label.trim().toLowerCase() === normalizedLabel ||
        c.id.trim().toLowerCase() === normalizedLabel,
    );
    if (byLabel) return byLabel;
  }

  return centers[0];
}

function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email);
}

/**
 * Finds all eligible next-day appointments and sends email reminders idempotently.
 * Uses an atomic MongoDB claim (`none` -> `sending` -> `email`) to prevent duplicate sends across restarts or instances.
 */
export async function runBookingReminders(
  options: RunBookingRemindersOptions,
): Promise<BookingRemindersResult> {
  const { db, mailer, webOrigin, logger } = options;
  const nowMs = options.nowMs ?? Date.now();
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const dryRun = options.dryRun ?? false;
  const staleLockMs = options.staleLockMs ?? DEFAULT_STALE_LOCK_MS;

  const todayMadrid = getMadridDateParts(nowMs).dateStr;
  const targetDate = options.targetDateStr ?? addCalendarDays(todayMadrid, 1);
  const { dayStartMs, dayEndMs } = getMadridDayRange(targetDate);

  const allowlist = new Set(
    (options.devAllowlistEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean),
  );

  const [rawBookings, rawWorkers, rawCalendars, rawTreatments, centersResult] = await Promise.all([
    db
      .collection<Record<string, unknown>>("bookings")
      .find({ start: { $gte: dayStartMs, $lte: dayEndMs } })
      .sort({ start: 1 })
      .toArray(),
    db.collection<Record<string, unknown>>("workers").find({}).toArray(),
    db.collection<Record<string, unknown>>("calendars").find({}).toArray(),
    db
      .collection<Record<string, unknown>>("treatments")
      .find({}, { projection: { id: 1, title: 1 } })
      .toArray(),
    fetchActivePhysicalCenters(db),
  ]);

  const centers: CenterDoc[] = centersResult;
  const calendars = parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));

  const workersById = new Map<string, ReminderWorker>();
  for (const raw of rawWorkers) {
    const id = asCleanString(raw.id);
    if (!id) continue;
    const index = typeof raw.index === "number" && Number.isFinite(raw.index) ? raw.index : -1;
    workersById.set(id, {
      id,
      index,
      isWaitingList: raw.isWaitingList === true,
    });
  }

  const treatmentTitleById = new Map<string, string>();
  for (const t of rawTreatments) {
    const id = asCleanString(t.id);
    const title = asCleanString(t.title);
    if (id && title) {
      treatmentTitleById.set(id, title);
    }
  }

  // Batch-load referenced clients from `users` to avoid N+1 queries.
  const clientObjectIds: ObjectId[] = [];
  const clientStringIds: string[] = [];
  const seenClientIds = new Set<string>();
  for (const raw of rawBookings) {
    const cid = asIdString(raw.clientId);
    if (!cid || seenClientIds.has(cid)) continue;
    seenClientIds.add(cid);
    clientStringIds.push(cid);
    if (ObjectId.isValid(cid)) {
      clientObjectIds.push(new ObjectId(cid));
    }
  }

  const clientsById = new Map<string, { name: string; email: string }>();
  if (clientStringIds.length > 0) {
    const orClauses: Record<string, unknown>[] = [{ _id: { $in: clientStringIds } }];
    if (clientObjectIds.length > 0) {
      orClauses.push({ _id: { $in: clientObjectIds } });
    }
    const rawClients = await db
      .collection<Record<string, unknown>>("users")
      .find({ $or: orClauses }, { projection: { _id: 1, name: 1, email: 1 } })
      .toArray();

    for (const c of rawClients) {
      const cid = asIdString(c._id);
      if (!cid) continue;
      clientsById.set(cid, {
        name: asCleanString(c.name),
        email: asCleanString(c.email).toLowerCase(),
      });
    }
  }

  const result: BookingRemindersResult = {
    targetDate,
    scanned: rawBookings.length,
    eligible: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    dryRun,
    errors: [],
  };

  const staleBeforeMs = nowMs - staleLockMs;

  for (const raw of rawBookings) {
    const bookingId = asIdString(raw._id);
    const startMs = typeof raw.start === "number" && Number.isFinite(raw.start) ? raw.start : NaN;
    const endMs = typeof raw.end === "number" && Number.isFinite(raw.end) ? raw.end : NaN;
    const processId = typeof raw.processId === "number" ? raw.processId : 98;
    const reminderSent = typeof raw.reminderSent === "string" ? raw.reminderSent : "none";
    const reminderClaimedAt =
      typeof raw.reminderClaimedAt === "number" ? raw.reminderClaimedAt : 0;

    // Exclude day notes, invalid timestamps, or past appointments.
    if (
      !bookingId ||
      processId === DAY_NOTE_PROCESS_ID ||
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs) ||
      endMs <= startMs ||
      startMs <= nowMs
    ) {
      result.skipped += 1;
      continue;
    }

    // Check reminder state (allow reclaiming stale "sending" locks).
    const isUnclaimed = reminderSent === "none" || reminderSent === "";
    const isStaleLock = reminderSent === "sending" && reminderClaimedAt < staleBeforeMs;
    if (!isUnclaimed && !isStaleLock) {
      result.skipped += 1;
      continue;
    }

    // Exclude waiting-list workers.
    const workerId = asCleanString(raw.workerId);
    const worker = workersById.get(workerId);
    const embeddedWorker =
      raw.worker && typeof raw.worker === "object"
        ? (raw.worker as Record<string, unknown>)
        : undefined;
    const isWaitingList = worker?.isWaitingList === true || embeddedWorker?.isWaitingList === true;
    if (isWaitingList) {
      result.skipped += 1;
      continue;
    }

    // Resolve client email & name (must be tied to a client or have a valid email).
    const clientId = asIdString(raw.clientId);
    const client = clientId ? clientsById.get(clientId) : undefined;
    const fallbackEmail = asCleanString(raw.email).toLowerCase();
    const email = (client?.email || fallbackEmail).trim().toLowerCase();

    if (!clientId && !email) {
      result.skipped += 1;
      continue;
    }
    if (!isValidEmail(email)) {
      result.skipped += 1;
      continue;
    }
    if (allowlist.size > 0 && !allowlist.has(email)) {
      result.skipped += 1;
      continue;
    }

    result.eligible += 1;

    if (dryRun) {
      continue;
    }

    // Atomically claim the booking so concurrent instances cannot send duplicates.
    const claimResult = await db.collection<Record<string, unknown>>("bookings").findOneAndUpdate(
      {
        _id: raw._id,
        $or: [
          { reminderSent: "none" },
          { reminderSent: "" },
          { reminderSent: { $exists: false } },
          { reminderSent: "sending", reminderClaimedAt: { $lt: staleBeforeMs } },
        ],
      },
      {
        $set: {
          reminderSent: "sending",
          reminderClaimedAt: nowMs,
        },
      },
    );

    if (!claimResult) {
      result.skipped += 1;
      result.eligible -= 1;
      continue;
    }

    const treatmentIds = Array.isArray(raw.treatments)
      ? raw.treatments.filter((t): t is string => typeof t === "string")
      : [];
    const resolvedTitles = treatmentIds
      .map((id) => treatmentTitleById.get(id))
      .filter((title): title is string => Boolean(title));
    const summary =
      resolvedTitles.length > 0
        ? resolvedTitles.join(", ")
        : asCleanString(raw.summary) || "Cita en In&Out Belleza";

    const center = resolveBookingCenter(
      centers,
      calendars,
      worker,
      asCleanString(raw.label),
      targetDate,
    );

    const startParts = getMadridDateParts(startMs);
    const endParts = getMadridDateParts(endMs);

    const message = buildBookingReminderEmailMessage({
      bookingId,
      email,
      clientName: client?.name || "Cliente",
      summary,
      centerLabel: center?.label || asCleanString(raw.label) || "In&Out Belleza",
      centerAddress: center?.address || "Málaga",
      centerPhone: center?.phone || center?.mobile,
      startMs,
      endMs,
      timeLabel: startParts.timeLabel,
      endTimeLabel: endParts.timeLabel,
      webOrigin,
    });

    try {
      await mailer.sendEmail(message);
      await db.collection<Record<string, unknown>>("bookings").updateOne(
        { _id: raw._id },
        {
          $set: {
            reminderSent: "email",
            reminderSentAt: Date.now(),
          },
          $unset: {
            reminderClaimedAt: "",
          },
        },
      );
      result.sent += 1;
      logger?.info({ bookingId, email, targetDate }, "Sent appointment reminder email");
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      result.failed += 1;
      result.errors.push({ bookingId, email, reason });
      logger?.error({ bookingId, email, err: error }, "Failed to send appointment reminder email");

      // Roll back claim so a subsequent retry can send the reminder.
      await db
        .collection<Record<string, unknown>>("bookings")
        .updateOne(
          { _id: raw._id, reminderSent: "sending" },
          {
            $set: { reminderSent: "none" },
            $unset: { reminderClaimedAt: "" },
          },
        )
        .catch(() => {});
    }

    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return result;
}
