import {
  addDaysToDateStr,
  apiError,
  bookingDocSchema,
  calculateHolidayDuration,
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  computeWorkerHolidayBalance,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  settingsDocSchema,
  toMadridClosureDateSpan,
  trimChars,
  workerAgendaOutputSchema,
  workerDocSchema,
  workerHolidayClosureItemSchema,
  workerHolidayDocSchema,
  workerHolidayPreviewOutputSchema,
  workerHolidaysOutputSchema,
  workerHomeOutputSchema,
  workerWorktimeItemSchema,
  worktimeDocSchema,
  type ApiError,
  type BookingDoc,
  type CalendarDoc,
  type CenterDoc,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerAgendaAppointment,
  type WorkerAgendaOutput,
  type WorkerCenterBadge,
  type WorkerDayStatus,
  type WorkerDoc,
  type WorkerHolidayClosureItem,
  type WorkerHolidayLedgerEntry,
  type WorkerHolidayPreviewInput,
  type WorkerHolidayPreviewOutput,
  type WorkerHolidaysOutput,
  type WorkerHomeOutput,
  type WorkerProfile,
  type WorkerRequestHolidayInput,
  type WorkerShiftSlot,
  type WorkerWorktimeItem,
  type WorkerWorktimeListInput,
  type WorktimeDoc,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Filter } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { buildWorkerHolidayRequestEmailMessage, type AuthMailer } from "../auth/mailer.js";
import { syncCompletedWorkerHours } from "../jobs/workerHours.js";
import { ensureWorkerHolidaysIndexes } from "./adminWorkerHolidays.js";
import { resolveDayCalendarSlots } from "./booking.js";

const DEFAULT_MIN_DAYS_HOLIDAY_REQUEST = 15;
const DEFAULT_HOLIDAY_ADMIN_EMAIL = "info@inandoutbelleza.com";

function buildIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const trimmed = id.trim();
  const candidates: Array<string | ObjectId> = [trimmed];
  if (ObjectId.isValid(trimmed)) {
    candidates.push(new ObjectId(trimmed));
  }
  return candidates.length === 1 ? { _id: trimmed } : { _id: { $in: candidates } };
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function formatDecimalHour(decimalHour: number): string {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatMadridTime(timestampMs: number): string {
  const parts = getAdminMadridParts(timestampMs);
  return `${String(parts.hours).padStart(2, "0")}:${String(parts.minutes).padStart(2, "0")}`;
}

function formatSpanishDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isEmailLocalChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "." ||
    ch === "_" ||
    ch === "%" ||
    ch === "+" ||
    ch === "-"
  );
}

function isEmailDomainChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "." ||
    ch === "-"
  );
}

function isAsciiLetter(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function stripEmailAddresses(input: string): string {
  let result = "";
  let cursor = 0;
  while (cursor < input.length) {
    const at = input.indexOf("@", cursor);
    if (at === -1) {
      result += input.slice(cursor);
      break;
    }
    let left = at;
    while (left > cursor && isEmailLocalChar(input[left - 1]!)) {
      left -= 1;
    }
    let right = at + 1;
    while (right < input.length && isEmailDomainChar(input[right]!)) {
      right += 1;
    }
    let matchEnd = -1;
    if (left < at && right > at + 1) {
      const domain = input.slice(at + 1, right);
      let searchFrom = domain.length;
      while (searchFrom > 1) {
        const dot = domain.lastIndexOf(".", searchFrom - 1);
        if (dot <= 0) break;
        let tldEnd = dot + 1;
        while (tldEnd < domain.length && isAsciiLetter(domain[tldEnd]!)) {
          tldEnd += 1;
        }
        if (tldEnd - (dot + 1) >= 2) {
          matchEnd = at + 1 + tldEnd;
          break;
        }
        searchFrom = dot;
      }
    }
    if (matchEnd !== -1) {
      result += input.slice(cursor, left) + " ";
      cursor = matchEnd;
    } else {
      result += input.slice(cursor, at + 1);
      cursor = at + 1;
    }
  }
  return result;
}

const URL_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b(?:instagram\.com|facebook\.com|wa\.me|tiktok\.com)\/\S*/gi;
const SOCIAL_HANDLE_PATTERN = /(^|\s)@[a-zA-Z0-9._]{2,}/g;
const PHONE_CANDIDATE_PATTERN = /(?:\+|00)?\d[\d\s().-]{5,}\d/g;
const CONTACT_PREFIX_PATTERN =
  /\b(?:tel(?:éfono|efono)?|tlf|tfno|m[óo]vil|whatsapp|e-?mail|correo|ig|insta(?:gram)?)\s*[:.]?\s*(?=$|[,;|\-–—\s])/gi;

/**
 * Strips email addresses, phone numbers, URLs, and social handles from free-text booking fields
 * (`summary`, `label`) so worker-facing responses never expose client contact details.
 */
export function stripClientContactInfo(raw: string): string {
  if (!raw) return "";
  let cleaned = stripEmailAddresses(raw)
    .replace(URL_PATTERN, " ")
    .replace(SOCIAL_HANDLE_PATTERN, "$1");
  cleaned = cleaned.replace(PHONE_CANDIDATE_PATTERN, (match) => {
    const digitCount = (match.match(/\d/g) ?? []).length;
    return digitCount >= 7 && digitCount <= 15 ? " " : match;
  });
  cleaned = cleaned.replace(CONTACT_PREFIX_PATTERN, " ");
  cleaned = trimChars(cleaned.replace(/\s+/g, " "), " -–—,:;|/").trim();
  return cleaned;
}

/**
 * Abbreviates a client name to first name + surname initial (e.g. "Ana López García" -> "Ana L.")
 * to reduce client identification/contact risk in the worker app.
 */
function abbreviateClientName(firstName: string, surname?: string): string {
  const cleanFirst = stripClientContactInfo(firstName);
  const cleanSurname = surname ? stripClientContactInfo(surname) : "";

  if (cleanFirst && cleanSurname) {
    const firstWord = cleanFirst.split(/\s+/)[0] ?? cleanFirst;
    const surnameInitial = cleanSurname.split(/\s+/)[0]?.[0]?.toUpperCase();
    return surnameInitial ? `${firstWord} ${surnameInitial}.` : firstWord;
  }

  const combined = cleanFirst || cleanSurname;
  if (!combined) return "";
  const words = combined.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words[0] ?? "";
  const initial = words[1]?.[0]?.toUpperCase();
  return initial ? `${words[0]} ${initial}.` : words[0]!;
}

function createCalendarCenterResolver(
  calendars: readonly CalendarDoc[],
): ResolveWorkerCenterForDate {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr, _dayOfWeek, _dayMiddayMs, workerIndex) => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

function toWorkerProfile(worker: WorkerDoc): WorkerProfile {
  return {
    _id: worker._id,
    id: worker.id,
    index: worker.index,
    label: worker.label,
    fullName: worker.fullName,
    email: worker.email ?? "",
    photo: worker.photo ?? "",
    autoAcceptHours: Boolean(worker.autoAcceptHours),
  };
}

function toCenterBadge(center: CenterDoc): WorkerCenterBadge {
  return {
    index: center.index,
    id: center.id,
    label: center.label,
    color: center.color,
    address: center.address,
  };
}

function isClientAppointment(b: BookingDoc): boolean {
  if (b.treatments.length > 0) return true;
  if (b.clientId && b.clientId.trim().length > 0) return true;
  if (b.email && b.email.trim().length > 0) return true;
  return false;
}

function parseCalendars(rawDocs: readonly unknown[]): CalendarDoc[] {
  const out: CalendarDoc[] = [];
  for (const raw of rawDocs) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function parseClosures(rawDocs: readonly unknown[]): ClosureDoc[] {
  const out: ClosureDoc[] = [];
  for (const raw of rawDocs) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function parseCentersByIndex(rawDocs: readonly unknown[]): Map<number, CenterDoc> {
  const map = new Map<number, CenterDoc>();
  for (const raw of rawDocs) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) {
      map.set(parsed.data.index, parsed.data);
    }
  }
  return map;
}

function parseLedgerEntries(rawDocs: readonly unknown[]): WorkerHolidayLedgerEntry[] {
  const out: WorkerHolidayLedgerEntry[] = [];
  for (const raw of rawDocs) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    out.push({
      id: parsed.data._id,
      workerIndex: parsed.data.workerIndex,
      year: parsed.data.year,
      days: parsed.data.days,
      category: parsed.data.category,
      description: parsed.data.description,
      expiresAt: parsed.data.expiresAt ?? null,
      created: parsed.data.created,
    });
  }
  return out;
}

function resolveWorkerDayStatus(params: {
  calendars: readonly CalendarDoc[];
  closures: readonly ClosureDoc[];
  centersByIndex: Map<number, CenterDoc>;
  workerIndex: number;
  dateStr: string;
}): {
  dayStatus: WorkerDayStatus;
  center: WorkerCenterBadge | null;
  slots: WorkerShiftSlot[];
  closureDescription: string | null;
} {
  const { calendars, closures, centersByIndex, workerIndex, dateStr } = params;
  const { startMs, endMs } = getMadridDateStartEndMs(dateStr);

  const daySlots = resolveDayCalendarSlots(calendars, dateStr).filter(
    (slot) => slot.workerIndex === workerIndex && slot.to > slot.from,
  );
  const sortedSlots = [...daySlots].sort((a, b) => a.from - b.from);
  const firstSlot = sortedSlots[0];
  const assignedCenter =
    firstSlot !== undefined ? (centersByIndex.get(firstSlot.centerIndex) ?? null) : null;

  const formattedSlots: WorkerShiftSlot[] = sortedSlots.map((slot) => ({
    from: slot.from,
    to: slot.to,
    fromLabel: formatDecimalHour(slot.from),
    toLabel: formatDecimalHour(slot.to),
  }));

  // 1. Check worker's own accepted holiday or medical exception.
  const overlappingWorkerClosure = closures.find((c) => {
    if (c.workerIndex !== workerIndex) return false;
    if (c.from > endMs || c.to < startMs) return false;
    if (c.type === "exception") return true;
    if (c.type === "holiday" && c.status === "accepted") return true;
    return false;
  });

  if (overlappingWorkerClosure) {
    return {
      dayStatus: overlappingWorkerClosure.type === "exception" ? "exception" : "holiday",
      center: assignedCenter ? toCenterBadge(assignedCenter) : null,
      slots: [],
      closureDescription: overlappingWorkerClosure.description || null,
    };
  }

  // 2. Check center closure / bank holiday for the worker's assigned center.
  if (assignedCenter) {
    const overlappingCenterClosure = closures.find(
      (c) =>
        (c.type === "bankHoliday" || c.type === "closure") &&
        c.centerIndex === assignedCenter.index &&
        c.from <= endMs &&
        c.to >= startMs,
    );
    if (overlappingCenterClosure) {
      return {
        dayStatus: "center_closure",
        center: toCenterBadge(assignedCenter),
        slots: [],
        closureDescription: overlappingCenterClosure.description || null,
      };
    }
  }

  // 3. Working day vs day off.
  if (formattedSlots.length > 0) {
    return {
      dayStatus: "working",
      center: assignedCenter ? toCenterBadge(assignedCenter) : null,
      slots: formattedSlots,
      closureDescription: null,
    };
  }

  return {
    dayStatus: "day_off",
    center: null,
    slots: [],
    closureDescription: null,
  };
}

function mapWorktimeToItem(
  wt: WorktimeDoc,
  centersByIndex: Map<number, CenterDoc>,
): WorkerWorktimeItem {
  const center = centersByIndex.get(wt.centerIndex);
  const date = getAdminMadridParts(wt.from).dateStr;
  const durationHours = wt.to > wt.from ? round2((wt.to - wt.from) / 3_600_000) : 0;

  return workerWorktimeItemSchema.parse({
    id: wt._id,
    date,
    from: wt.from,
    to: wt.to,
    fromLabel: formatMadridTime(wt.from),
    toLabel: formatMadridTime(wt.to),
    durationHours,
    status: wt.status,
    centerIndex: wt.centerIndex,
    centerLabel: center?.label ?? `Centro #${wt.centerIndex}`,
    centerColor: center?.color ?? "#56ab29",
  });
}

async function getMinDaysHolidayRequest(db: Db): Promise<number> {
  const raw = await db.collection("settings").findOne({});
  if (!raw) return DEFAULT_MIN_DAYS_HOLIDAY_REQUEST;
  const parsed = settingsDocSchema.safeParse(raw);
  if (parsed.success && Number.isFinite(parsed.data.minDaysHolidayRequest)) {
    return Math.max(0, Math.round(parsed.data.minDaysHolidayRequest));
  }
  const fallback = (raw as Record<string, unknown>).minDaysHolidayRequest;
  if (typeof fallback === "number" && Number.isFinite(fallback)) {
    return Math.max(0, Math.round(fallback));
  }
  return DEFAULT_MIN_DAYS_HOLIDAY_REQUEST;
}

/** Resolves the authenticated worker document strictly from `desktopUser.id` (`workers._id`). */
export function resolveWorkerByDesktopUserId(
  db: Db,
  desktopUserId: string,
): ResultAsync<WorkerDoc, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workers").findOne(buildIdFilter(desktopUserId)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load worker profile",
        service: "worker-app",
        originalError: error,
      }),
  ).andThen((raw) => {
    if (!raw) {
      return errAsync(
        apiError({
          code: "UNAUTHORIZED",
          message: "Worker account not found",
          service: "worker-app",
        }),
      );
    }
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) {
      return errAsync(
        apiError({
          code: "UNAUTHORIZED",
          message: "Worker account is inactive",
          service: "worker-app",
        }),
      );
    }
    return okAsync(parsed.data);
  });
}

/** Returns the worker's Home dashboard snapshot: profile, today's shift, FEFO holiday summary, and pending worktime count. */
export async function getWorkerHomeSummary(
  db: Db,
  worker: WorkerDoc,
  nowMs = Date.now(),
): Promise<WorkerHomeOutput> {
  await ensureWorkerHolidaysIndexes(db);
  // Instant sync so workers immediately see shifts that just ended when opening the app.
  await syncCompletedWorkerHours({ db, workerIndex: worker.index, nowMs }).catch(() => {});
  const todayParts = getAdminMadridParts(nowMs);
  const todayStr = todayParts.dateStr;
  const currentYear = todayParts.year;
  const { startMs: todayStartMs, endMs: todayEndMs } = getMadridDateStartEndMs(todayStr);
  const workerBookingIds = Array.from(new Set([worker.id, worker._id]));

  const [
    rawCalendars,
    rawClosures,
    rawCenters,
    rawLedgerEntries,
    rawPendingWorktimes,
    rawBookings,
  ] = await Promise.all([
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("workerHolidays")
      .find({ workerIndex: worker.index, year: currentYear })
      .toArray(),
    db.collection("worktime").find({ workerIndex: worker.index, status: "pending" }).toArray(),
    db
      .collection("bookings")
      .find({
        workerId: { $in: workerBookingIds },
        start: { $lte: todayEndMs },
        end: { $gte: todayStartMs },
      })
      .toArray(),
  ]);

  const calendars = parseCalendars(rawCalendars);
  const closures = parseClosures(rawClosures);
  const centersByIndex = parseCentersByIndex(rawCenters);
  const ledgerEntries = parseLedgerEntries(rawLedgerEntries);
  const resolveCenter = createCalendarCenterResolver(calendars);

  const daySchedule = resolveWorkerDayStatus({
    calendars,
    closures,
    centersByIndex,
    workerIndex: worker.index,
    dateStr: todayStr,
  });

  let appointmentsCount = 0;
  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (parsed.success && isClientAppointment(parsed.data)) {
      appointmentsCount += 1;
    }
  }

  let pendingWorktimeCount = 0;
  for (const raw of rawPendingWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (parsed.success && parsed.data.status === "pending") {
      pendingWorktimeCount += 1;
    }
  }

  const bankHolidays = closures.filter((c) => c.type === "bankHoliday");
  const holidayClosures = closures.filter((c) => c.type === "holiday");
  const balance = computeWorkerHolidayBalance({
    entries: ledgerEntries,
    holidays: holidayClosures,
    bankHolidays,
    workerIndex: worker.index,
    year: currentYear,
    asOfDate: todayStr,
    resolveWorkerCenterForDate: resolveCenter,
  });

  return workerHomeOutputSchema.parse({
    profile: toWorkerProfile(worker),
    todayShift: {
      date: todayStr,
      dayStatus: daySchedule.dayStatus,
      center: daySchedule.center,
      slots: daySchedule.slots,
      appointmentsCount,
      closureDescription: daySchedule.closureDescription,
    },
    holidaySummary: {
      year: currentYear,
      allocatedDays: balance.allocatedDays,
      usedDays: balance.usedDays,
      pendingDays: balance.pendingDays,
      expiredDays: balance.expiredDays,
      availableDays: balance.availableDays,
      expiringSoonDays: balance.expiringSoonDays,
      nextExpiryDate: balance.nextExpiryDate,
    },
    pendingWorktimeCount,
  });
}

/** Lists pending or recent confirmed worktime records strictly for the authenticated worker. */
export async function listWorkerWorktime(
  db: Db,
  worker: WorkerDoc,
  input?: WorkerWorktimeListInput,
  nowMs = Date.now(),
): Promise<{ items: WorkerWorktimeItem[] }> {
  await syncCompletedWorkerHours({ db, workerIndex: worker.index, nowMs }).catch(() => {});
  const mode = input?.status ?? "pending";
  const limit = input?.limit ?? (mode === "recent" ? 30 : 100);

  const filter: Record<string, unknown> =
    mode === "pending"
      ? { workerIndex: worker.index, status: "pending" }
      : { workerIndex: worker.index, status: { $in: ["worked", "not-worked"] } };

  const [rawWorktimes, rawCenters] = await Promise.all([
    db.collection("worktime").find(filter).sort({ from: -1 }).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
  ]);

  const centersByIndex = parseCentersByIndex(rawCenters);
  const parsed: WorktimeDoc[] = [];
  for (const raw of rawWorktimes) {
    const res = worktimeDocSchema.safeParse(raw);
    if (!res.success) continue;
    if (mode === "pending" && res.data.status !== "pending") continue;
    if (mode === "recent" && res.data.status === "pending") continue;
    parsed.push(res.data);
  }

  parsed.sort((a, b) => b.from - a.from);
  const items = parsed.slice(0, limit).map((wt) => mapWorktimeToItem(wt, centersByIndex));

  return { items };
}

/** Confirms a pending worktime entry (`worked` or `not-worked`) belonging strictly to the authenticated worker. */
export function confirmWorkerWorktime(
  db: Db,
  worker: WorkerDoc,
  input: { id: string; status: "worked" | "not-worked" },
): ResultAsync<{ item: WorkerWorktimeItem }, ApiError> {
  return ResultAsync.fromPromise(
    Promise.all([
      db.collection<{ _id: string | ObjectId }>("worktime").findOne(buildIdFilter(input.id)),
      db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    ]),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load worktime entry",
        service: "worker-worktime",
        originalError: error,
      }),
  ).andThen(([rawWorktime, rawCenters]) => {
    if (!rawWorktime) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Registro horario no encontrado",
          service: "worker-worktime",
        }),
      );
    }

    const parsed = worktimeDocSchema.safeParse(rawWorktime);
    if (!parsed.success || parsed.data.workerIndex !== worker.index) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Registro horario no encontrado",
          service: "worker-worktime",
        }),
      );
    }

    if (parsed.data.status !== "pending") {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Este turno ya ha sido confirmado",
          service: "worker-worktime",
        }),
      );
    }

    const centersByIndex = parseCentersByIndex(rawCenters);
    return ResultAsync.fromPromise(
      db
        .collection<{ _id: string | ObjectId }>("worktime")
        .updateOne(buildIdFilter(input.id), { $set: { status: input.status } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to confirm worktime entry",
          service: "worker-worktime",
          originalError: error,
        }),
    ).map(() => ({
      item: mapWorktimeToItem({ ...parsed.data, status: input.status }, centersByIndex),
    }));
  });
}

function mapClosureToWorkerItem(params: {
  closure: ClosureDoc;
  workerIndex: number;
  bankHolidays: readonly ClosureDoc[];
  resolveCenter: ResolveWorkerCenterForDate;
}): WorkerHolidayClosureItem {
  const { closure, workerIndex, bankHolidays, resolveCenter } = params;
  const { fromDate, toDate } = toMadridClosureDateSpan(closure.from, closure.to);
  const workingDays =
    closure.type === "holiday"
      ? calculateHolidayDuration({
          from: closure.from,
          to: closure.to,
          workerIndex,
          bankHolidays,
          resolveWorkerCenterForDate: resolveCenter,
        })
      : Math.max(1, diffCalendarDays(fromDate, toDate) + 1);

  return workerHolidayClosureItemSchema.parse({
    id: closure._id,
    type: closure.type === "exception" ? "exception" : "holiday",
    status: closure.type === "holiday" ? (closure.status ?? "pending") : null,
    fromDate,
    toDate,
    from: closure.from,
    to: closure.to,
    workingDays,
    description: closure.description,
    created: closure.created,
    canCancel: closure.type === "holiday" && closure.status === "pending",
  });
}

/** Returns the worker's FEFO holiday balance, ledger movements, and holiday/baja list for a calendar year. */
export async function getWorkerHolidays(
  db: Db,
  worker: WorkerDoc,
  year: number,
  nowMs = Date.now(),
): Promise<WorkerHolidaysOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = getAdminMadridParts(nowMs).dateStr;

  const [rawLedgerEntries, rawClosures, rawCalendars, minDaysHolidayRequest] = await Promise.all([
    db.collection("workerHolidays").find({ workerIndex: worker.index, year }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    getMinDaysHolidayRequest(db),
  ]);

  const ledgerEntries = parseLedgerEntries(rawLedgerEntries);
  const closures = parseClosures(rawClosures);
  const calendars = parseCalendars(rawCalendars);
  const resolveCenter = createCalendarCenterResolver(calendars);

  const bankHolidays = closures.filter((c) => c.type === "bankHoliday");
  const holidayClosures = closures.filter((c) => c.type === "holiday");

  const balance = computeWorkerHolidayBalance({
    entries: ledgerEntries,
    holidays: holidayClosures,
    bankHolidays,
    workerIndex: worker.index,
    year,
    asOfDate,
    resolveWorkerCenterForDate: resolveCenter,
  });

  const workerYearClosures = closures
    .filter((c) => {
      if (c.workerIndex !== worker.index) return false;
      if (c.type !== "holiday" && c.type !== "exception") return false;
      return getAdminMadridParts(c.from).year === year;
    })
    .sort((a, b) => b.from - a.from)
    .map((closure) =>
      mapClosureToWorkerItem({
        closure,
        workerIndex: worker.index,
        bankHolidays,
        resolveCenter,
      }),
    );

  const earliestAllowedDate = addDaysToDateStr(asOfDate, minDaysHolidayRequest);

  return workerHolidaysOutputSchema.parse({
    year,
    asOfDate,
    minDaysHolidayRequest,
    earliestAllowedDate,
    balance: {
      year,
      allocatedDays: balance.allocatedDays,
      usedDays: balance.usedDays,
      pendingDays: balance.pendingDays,
      expiredDays: balance.expiredDays,
      availableDays: balance.availableDays,
      expiringSoonDays: balance.expiringSoonDays,
      nextExpiryDate: balance.nextExpiryDate,
    },
    ledgerEntries: balance.entries,
    closures: workerYearClosures,
  });
}

/** Evaluates a candidate holiday date range against studio rules and the worker's FEFO balance. */
export async function previewWorkerHolidayRequest(
  db: Db,
  worker: WorkerDoc,
  input: WorkerHolidayPreviewInput,
  nowMs = Date.now(),
): Promise<WorkerHolidayPreviewOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = getAdminMadridParts(nowMs).dateStr;
  const fromYear = Number(input.fromDate.slice(0, 4));
  const toYear = Number(input.toDate.slice(0, 4));

  const [rawLedgerEntries, rawClosures, rawCalendars, minDaysHolidayRequest] = await Promise.all([
    db.collection("workerHolidays").find({ workerIndex: worker.index, year: fromYear }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    getMinDaysHolidayRequest(db),
  ]);

  const earliestAllowedDate = addDaysToDateStr(asOfDate, minDaysHolidayRequest);
  const ledgerEntries = parseLedgerEntries(rawLedgerEntries);
  const closures = parseClosures(rawClosures);
  const calendars = parseCalendars(rawCalendars);
  const resolveCenter = createCalendarCenterResolver(calendars);

  const bankHolidays = closures.filter((c) => c.type === "bankHoliday");
  const holidayClosures = closures.filter((c) => c.type === "holiday");

  const balanceBefore = computeWorkerHolidayBalance({
    entries: ledgerEntries,
    holidays: holidayClosures,
    bankHolidays,
    workerIndex: worker.index,
    year: fromYear,
    asOfDate,
    resolveWorkerCenterForDate: resolveCenter,
  });

  if (input.toDate < input.fromDate) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays: 0,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: "La fecha de fin debe ser igual o posterior a la fecha de inicio.",
    });
  }

  if (fromYear !== toYear) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays: 0,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: "Las solicitudes de vacaciones deben pertenecer al mismo año natural.",
    });
  }

  const { startMs: fromMs } = getMadridDateStartEndMs(input.fromDate);
  const { endMs: toMs } = getMadridDateStartEndMs(input.toDate);
  const workingDays = calculateHolidayDuration({
    from: fromMs,
    to: toMs,
    workerIndex: worker.index,
    bankHolidays,
    resolveWorkerCenterForDate: resolveCenter,
  });

  const balanceAfter = computeWorkerHolidayBalance({
    entries: ledgerEntries,
    holidays: [
      ...holidayClosures,
      {
        workerIndex: worker.index,
        type: "holiday",
        status: "pending",
        from: fromMs,
        to: toMs,
      },
    ],
    bankHolidays,
    workerIndex: worker.index,
    year: fromYear,
    asOfDate,
    resolveWorkerCenterForDate: resolveCenter,
  });

  if (input.fromDate < earliestAllowedDate) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceAfter.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: `Debes solicitar las vacaciones con al menos ${minDaysHolidayRequest} días de antelación (a partir del ${formatSpanishDate(earliestAllowedDate)}).`,
    });
  }

  if (workingDays <= 0) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays: 0,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: "El rango seleccionado no incluye días laborables.",
    });
  }

  const hasOverlap = holidayClosures.some(
    (c) =>
      c.workerIndex === worker.index &&
      (c.status === "pending" || c.status === "accepted") &&
      c.from <= toMs &&
      c.to >= fromMs,
  );
  if (hasOverlap) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: "Ya tienes una solicitud o periodo de vacaciones que coincide con estas fechas.",
    });
  }

  if (balanceAfter.availableDays < 0 || workingDays > balanceBefore.availableDays) {
    return workerHolidayPreviewOutputSchema.parse({
      year: fromYear,
      workingDays,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceAfter.availableDays,
      earliestAllowedDate,
      canSubmit: false,
      reason: `No tienes suficientes días disponibles (${balanceBefore.availableDays} disponibles, solicitas ${workingDays}).`,
    });
  }

  return workerHolidayPreviewOutputSchema.parse({
    year: fromYear,
    workingDays,
    availableBefore: balanceBefore.availableDays,
    remainingAfter: balanceAfter.availableDays,
    earliestAllowedDate,
    canSubmit: true,
    reason: null,
  });
}

/** Validates and creates a `pending` holiday request in `closures`, emailing studio management. */
export function requestWorkerHoliday(
  db: Db,
  worker: WorkerDoc,
  input: WorkerRequestHolidayInput,
  options?: { mailer?: AuthMailer; adminEmail?: string; nowMs?: number },
): ResultAsync<{ closure: WorkerHolidayClosureItem }, ApiError> {
  const nowMs = options?.nowMs ?? Date.now();

  return ResultAsync.fromPromise(previewWorkerHolidayRequest(db, worker, input, nowMs), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to validate holiday request",
      service: "worker-holidays",
      originalError: error,
    }),
  ).andThen((preview) => {
    if (!preview.canSubmit) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: preview.reason ?? "Solicitud de vacaciones no válida",
          service: "worker-holidays",
        }),
      );
    }

    const { startMs: fromMs } = getMadridDateStartEndMs(input.fromDate);
    const { endMs: toMs } = getMadridDateStartEndMs(input.toDate);
    const workerName = worker.fullName.trim() || worker.label.trim();
    const _id = new ObjectId();

    const doc = {
      _id,
      type: "holiday" as const,
      description: `Vacaciones ${workerName}`,
      status: "pending" as const,
      workerIndex: worker.index,
      from: fromMs,
      to: toMs,
      created: nowMs,
    };

    return ResultAsync.fromPromise(
      (async () => {
        await db.collection("closures").insertOne(doc);

        if (options?.mailer) {
          const emailPayload = buildWorkerHolidayRequestEmailMessage({
            to: options.adminEmail?.trim() || DEFAULT_HOLIDAY_ADMIN_EMAIL,
            workerName,
            fromDate: input.fromDate,
            toDate: input.toDate,
            workingDays: preview.workingDays,
          });
          try {
            await options.mailer.sendEmail(emailPayload);
          } catch {
            // Non-fatal: holiday request is already persisted.
          }
        }

        return {
          closure: workerHolidayClosureItemSchema.parse({
            id: _id.toHexString(),
            type: "holiday",
            status: "pending",
            fromDate: input.fromDate,
            toDate: input.toDate,
            from: fromMs,
            to: toMs,
            workingDays: preview.workingDays,
            description: doc.description,
            created: nowMs,
            canCancel: true,
          }),
        };
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create holiday request",
          service: "worker-holidays",
          originalError: error,
        }),
    );
  });
}

/** Deletes a `pending` holiday request owned by the authenticated worker. */
export function cancelWorkerHolidayRequest(
  db: Db,
  worker: WorkerDoc,
  id: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("closures").findOne(buildIdFilter(id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load holiday request",
        service: "worker-holidays",
        originalError: error,
      }),
  ).andThen((raw) => {
    if (!raw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Solicitud de vacaciones no encontrada",
          service: "worker-holidays",
        }),
      );
    }

    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.workerIndex !== worker.index) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Solicitud de vacaciones no encontrada",
          service: "worker-holidays",
        }),
      );
    }

    if (parsed.data.type !== "holiday" || parsed.data.status !== "pending") {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Solo puedes cancelar solicitudes de vacaciones pendientes",
          service: "worker-holidays",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection<{ _id: string | ObjectId }>("closures").deleteOne(buildIdFilter(id)),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to cancel holiday request",
          service: "worker-holidays",
          originalError: error,
        }),
    ).map(() => ({ id, deleted: true as const }));
  });
}

/** Returns the read-only daily agenda for the authenticated worker on a given `Europe/Madrid` date (`YYYY-MM-DD`). */
export async function getWorkerAgenda(
  db: Db,
  worker: WorkerDoc,
  dateStr: string,
): Promise<WorkerAgendaOutput> {
  const { startMs, endMs } = getMadridDateStartEndMs(dateStr);
  const workerBookingIds = Array.from(new Set([worker.id, worker._id]));

  const [rawCalendars, rawClosures, rawCenters, rawTreatments, rawBookings] = await Promise.all([
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({}, { projection: { id: 1, title: 1 } })
      .toArray(),
    db
      .collection("bookings")
      .find({
        workerId: { $in: workerBookingIds },
        start: { $lte: endMs },
        end: { $gte: startMs },
      })
      .sort({ start: 1 })
      .toArray(),
  ]);

  const calendars = parseCalendars(rawCalendars);
  const closures = parseClosures(rawClosures);
  const centersByIndex = parseCentersByIndex(rawCenters);

  const daySchedule = resolveWorkerDayStatus({
    calendars,
    closures,
    centersByIndex,
    workerIndex: worker.index,
    dateStr,
  });

  const treatmentTitleById = new Map<string, string>();
  for (const raw of rawTreatments) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    if (typeof rec.id === "string" && rec.id) {
      treatmentTitleById.set(
        rec.id,
        typeof rec.title === "string" && rec.title ? rec.title : rec.id,
      );
    }
  }

  const bookings: BookingDoc[] = [];
  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (parsed.success) bookings.push(parsed.data);
  }
  bookings.sort((a, b) => a.start - b.start);

  // Resolve client names from `users` collection for matched clientIds / emails.
  const clientObjectIds: ObjectId[] = [];
  const clientStringIds = new Set<string>();
  const clientEmails = new Set<string>();
  for (const booking of bookings) {
    const cid = booking.clientId.trim();
    if (cid) {
      clientStringIds.add(cid);
      if (ObjectId.isValid(cid)) clientObjectIds.push(new ObjectId(cid));
    }
    const email = booking.email.trim().toLowerCase();
    if (email) clientEmails.add(email);
  }

  const clientNameById = new Map<string, string>();
  const clientNameByEmail = new Map<string, string>();
  const orFilters: Array<Record<string, unknown>> = [];
  if (clientObjectIds.length > 0) orFilters.push({ _id: { $in: clientObjectIds } });
  if (clientStringIds.size > 0) orFilters.push({ _id: { $in: Array.from(clientStringIds) } });
  if (clientEmails.size > 0) orFilters.push({ email: { $in: Array.from(clientEmails) } });

  if (orFilters.length > 0) {
    const clientRows = await db
      .collection("users")
      .find(
        { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
        { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
      )
      .toArray();

    for (const raw of clientRows) {
      const row = raw as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      const surname = typeof row.surname === "string" ? row.surname.trim() : "";
      const displayName = abbreviateClientName(name, surname);
      if (!displayName) continue;
      const id = asIdString(row._id);
      if (id) clientNameById.set(id, displayName);
      const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
      if (email) clientNameByEmail.set(email, displayName);
    }
  }

  const appointments: WorkerAgendaAppointment[] = bookings.map((b) => {
    const cid = b.clientId.trim();
    const email = b.email.trim().toLowerCase();
    const matchedClientName =
      (cid ? clientNameById.get(cid) : undefined) ??
      (email ? clientNameByEmail.get(email) : undefined) ??
      "";
    const clientAppointment = isClientAppointment(b);
    const durationMinutes =
      b.end > b.start
        ? Math.max(0, Math.round((b.end - b.start) / 60_000))
        : Math.max(0, Math.round(b.duration * 60));

    const treatmentLabels = b.treatments.map((tid) => treatmentTitleById.get(tid) ?? tid);
    const sanitizedLabel = stripClientContactInfo(b.label);
    const fallbackName = clientAppointment
      ? abbreviateClientName(b.summary)
      : stripClientContactInfo(b.summary);
    const clientDisplayName =
      matchedClientName || fallbackName || (clientAppointment ? "Clienta" : "Bloqueo");

    return {
      id: b._id,
      start: b.start,
      end: b.end,
      startLabel: formatMadridTime(b.start),
      endLabel: formatMadridTime(b.end),
      durationMinutes,
      clientDisplayName,
      label: sanitizedLabel,
      treatments: treatmentLabels,
      isBlock: !clientAppointment,
      source: b.source === "admin" ? "admin" : "client",
    };
  });

  return workerAgendaOutputSchema.parse({
    date: dateStr,
    dayStatus: daySchedule.dayStatus,
    center: daySchedule.center,
    slots: daySchedule.slots,
    closureDescription: daySchedule.closureDescription,
    appointments,
  });
}
