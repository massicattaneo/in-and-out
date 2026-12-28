import { isBasicEmail } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { buildBookingReminderEmailMessage, type AuthMailer } from "../auth/mailer.js";
import { getMadridDateParts, getMadridDayRange } from "../repositories/booking.js";
import { resolveBookingCenter, type ReminderWorker } from "./bookingReminders/centerResolution.js";
import {
  asCleanString,
  asIdString,
  loadBookingReminderContext,
  type BookingReminderContext,
  type RawBookingDocument,
  type ReminderClient,
} from "./bookingReminders/reminderContext.js";
import { addCalendarDays, type JobLogger } from "./dailyScheduler.js";

const DAY_NOTE_PROCESS_ID = 96;
const DEFAULT_DELAY_MS = 150;
const DEFAULT_STALE_LOCK_MS = 15 * 60 * 1000;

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

interface EligibleBookingCandidate {
  raw: RawBookingDocument;
  bookingId: string;
  startMs: number;
  endMs: number;
  worker: ReminderWorker | undefined;
  clientName: string;
  email: string;
}

interface EvaluateCandidateParams {
  raw: RawBookingDocument;
  context: BookingReminderContext;
  allowlist: ReadonlySet<string>;
  nowMs: number;
  staleBeforeMs: number;
}

interface DeliverReminderParams {
  db: Db;
  mailer: AuthMailer;
  candidate: EligibleBookingCandidate;
  context: BookingReminderContext;
  targetDate: string;
  webOrigin?: string;
  logger?: JobLogger;
  result: BookingRemindersResult;
}

function asFiniteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
}

function extractValidTiming(
  raw: Record<string, unknown>,
  nowMs: number,
): { bookingId: string; startMs: number; endMs: number } | null {
  const bookingId = asIdString(raw._id);
  const startMs = asFiniteNumber(raw.start);
  const endMs = asFiniteNumber(raw.end);
  const processId = typeof raw.processId === "number" ? raw.processId : 98;

  if (
    !bookingId ||
    processId === DAY_NOTE_PROCESS_ID ||
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    endMs <= startMs ||
    startMs <= nowMs
  ) {
    return null;
  }

  return { bookingId, startMs, endMs };
}

function isReminderClaimable(raw: Record<string, unknown>, staleBeforeMs: number): boolean {
  const reminderSent = typeof raw.reminderSent === "string" ? raw.reminderSent : "none";
  const reminderClaimedAt = typeof raw.reminderClaimedAt === "number" ? raw.reminderClaimedAt : 0;
  const isUnclaimed = reminderSent === "none" || reminderSent === "";
  const isStaleLock = reminderSent === "sending" && reminderClaimedAt < staleBeforeMs;
  return isUnclaimed || isStaleLock;
}

function isWaitingListBooking(
  raw: Record<string, unknown>,
  worker: ReminderWorker | undefined,
): boolean {
  const embeddedWorker =
    raw.worker && typeof raw.worker === "object"
      ? (raw.worker as Record<string, unknown>)
      : undefined;
  return worker?.isWaitingList === true || embeddedWorker?.isWaitingList === true;
}

function isClientReminderBlocked(client: ReminderClient | undefined): boolean {
  return client?.emailBounced === true || client?.bookReminderDisabled === true;
}

function resolveEligibleRecipient(
  raw: Record<string, unknown>,
  clientsById: ReadonlyMap<string, ReminderClient>,
  allowlist: ReadonlySet<string>,
): { email: string; clientName: string } | null {
  const clientId = asIdString(raw.clientId);
  const client = clientId ? clientsById.get(clientId) : undefined;
  if (isClientReminderBlocked(client)) return null;
  const email = (client?.email || asCleanString(raw.email)).trim().toLowerCase();

  if (!isBasicEmail(email)) return null;
  if (allowlist.size > 0 && !allowlist.has(email)) return null;

  return { email, clientName: client?.name || "Cliente" };
}

function evaluateReminderCandidate(
  params: EvaluateCandidateParams,
): EligibleBookingCandidate | null {
  const { raw, context, allowlist, nowMs, staleBeforeMs } = params;
  const timing = extractValidTiming(raw, nowMs);
  if (!timing) return null;
  if (!isReminderClaimable(raw, staleBeforeMs)) return null;

  const worker = context.workersById.get(asCleanString(raw.workerId));
  if (isWaitingListBooking(raw, worker)) return null;

  const recipient = resolveEligibleRecipient(raw, context.clientsById, allowlist);
  if (!recipient) return null;

  return {
    raw,
    bookingId: timing.bookingId,
    startMs: timing.startMs,
    endMs: timing.endMs,
    worker,
    clientName: recipient.clientName,
    email: recipient.email,
  };
}

/** Atomically claims a booking so concurrent instances cannot send duplicate reminders. */
async function claimBookingReminder(
  db: Db,
  bookingRawId: RawBookingDocument["_id"],
  nowMs: number,
  staleBeforeMs: number,
): Promise<boolean> {
  const claimResult = await db.collection<Record<string, unknown>>("bookings").findOneAndUpdate(
    {
      _id: bookingRawId,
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
  return Boolean(claimResult);
}

function resolveBookingSummary(
  raw: Record<string, unknown>,
  treatmentTitleById: ReadonlyMap<string, string>,
): string {
  const treatmentIds = Array.isArray(raw.treatments)
    ? raw.treatments.filter((t): t is string => typeof t === "string")
    : [];
  const resolvedTitles = treatmentIds
    .map((id) => treatmentTitleById.get(id))
    .filter((title): title is string => Boolean(title));
  if (resolvedTitles.length > 0) return resolvedTitles.join(", ");
  return asCleanString(raw.summary) || "Cita en In&Out Belleza";
}

async function rollbackReminderClaim(
  db: Db,
  bookingRawId: RawBookingDocument["_id"],
  bookingId: string,
  logger?: JobLogger,
): Promise<void> {
  await db
    .collection<Record<string, unknown>>("bookings")
    .updateOne(
      { _id: bookingRawId, reminderSent: "sending" },
      {
        $set: { reminderSent: "none" },
        $unset: { reminderClaimedAt: "" },
      },
    )
    .catch((rollbackErr: unknown) => {
      logger?.warn(
        { bookingId, err: rollbackErr },
        "Failed to roll back reminderSent sending lock",
      );
    });
}

function composeReminderEmailMessage(
  candidate: EligibleBookingCandidate,
  context: BookingReminderContext,
  targetDate: string,
  webOrigin?: string,
) {
  const { raw, bookingId, startMs, endMs, worker, clientName, email } = candidate;
  const summary = resolveBookingSummary(raw, context.treatmentTitleById);
  const center = resolveBookingCenter({
    centers: context.centers,
    calendars: context.calendars,
    worker,
    bookingLabel: asCleanString(raw.label),
    dateStr: targetDate,
  });

  return buildBookingReminderEmailMessage({
    bookingId,
    email,
    clientName,
    summary,
    centerLabel: center?.label || asCleanString(raw.label) || "In&Out Belleza",
    centerAddress: center?.address || "Málaga",
    centerPhone: center?.phone || center?.mobile,
    startMs,
    endMs,
    timeLabel: getMadridDateParts(startMs).timeLabel,
    endTimeLabel: getMadridDateParts(endMs).timeLabel,
    webOrigin,
  });
}

async function deliverBookingReminder(params: DeliverReminderParams): Promise<void> {
  const { db, mailer, candidate, context, targetDate, webOrigin, logger, result } = params;
  const { raw, bookingId, email } = candidate;
  const message = composeReminderEmailMessage(candidate, context, targetDate, webOrigin);

  try {
    await mailer.sendEmail(message);
    await db.collection<Record<string, unknown>>("bookings").updateOne(
      { _id: raw._id },
      {
        $set: { reminderSent: "email", reminderSentAt: Date.now() },
        $unset: { reminderClaimedAt: "" },
      },
    );
    result.sent += 1;
    logger?.info({ bookingId, email, targetDate }, "Sent appointment reminder email");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    result.failed += 1;
    result.errors.push({ bookingId, email, reason });
    logger?.error({ bookingId, email, err: error }, "Failed to send appointment reminder email");
    await rollbackReminderClaim(db, raw._id, bookingId, logger);
  }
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
  const staleBeforeMs = nowMs - (options.staleLockMs ?? DEFAULT_STALE_LOCK_MS);

  const todayMadrid = getMadridDateParts(nowMs).dateStr;
  const targetDate = options.targetDateStr ?? addCalendarDays(todayMadrid, 1);
  const { dayStartMs, dayEndMs } = getMadridDayRange(targetDate);
  const allowlist = new Set(
    (options.devAllowlistEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean),
  );

  const context = await loadBookingReminderContext(db, dayStartMs, dayEndMs);
  const result: BookingRemindersResult = {
    targetDate,
    scanned: context.rawBookings.length,
    eligible: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    dryRun,
    errors: [],
  };

  for (const raw of context.rawBookings) {
    const candidate = evaluateReminderCandidate({ raw, context, allowlist, nowMs, staleBeforeMs });
    if (!candidate) {
      result.skipped += 1;
      continue;
    }
    if (dryRun) {
      result.eligible += 1;
      continue;
    }
    const claimed = await claimBookingReminder(db, raw._id, nowMs, staleBeforeMs);
    if (!claimed) {
      result.skipped += 1;
      continue;
    }

    result.eligible += 1;
    await deliverBookingReminder({
      db,
      mailer,
      candidate,
      context,
      targetDate,
      webOrigin,
      logger,
      result,
    });
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return result;
}
