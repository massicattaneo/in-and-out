import { adminMadridHourToUtcMs, getAdminMadridParts } from "./adminAvailability.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface HolidayBankClosure {
  centerIndex?: number;
  from: number;
  to: number;
  type?: string;
}

export interface HolidayRequestSpan {
  id?: string;
  workerIndex?: number;
  type?: string;
  status?: "accepted" | "pending" | "rejected";
  from: number;
  to: number;
}

export type ResolveWorkerCenterForDate = (
  dateStr: string,
  dayOfWeek: number,
  dayMiddayMs: number,
  workerIndex: number,
) => number | undefined;

interface EvaluatedHolidayDay {
  dateStr: string;
  dayOfWeek: number;
  isBankHoliday: boolean;
}

interface HolidayDurationState {
  count: number;
  pendingBankHolidayDeductions: number;
  hasPassedMonday: boolean;
  hasPassedFriday: boolean;
}

/** Parses a `YYYY-MM-DD` date into UTC midnight timestamp (for pure calendar-day arithmetic). */
function parseDateStrToUtcMs(dateStr: string): number {
  const [yStr, mStr, dStr] = dateStr.split("-");
  return Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr), 0, 0, 0, 0);
}

/** Formats a UTC midnight timestamp into `YYYY-MM-DD`. */
function formatUtcMsToDateStr(utcMs: number): string {
  const date = new Date(utcMs);
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Adds `deltaDays` calendar days to a `YYYY-MM-DD` string. */
export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  return formatUtcMsToDateStr(parseDateStrToUtcMs(dateStr) + deltaDays * DAY_MS);
}

/** Returns day of week (0 = Sun .. 6 = Sat) for a `YYYY-MM-DD` date string. */
export function getDayOfWeekFromDateStr(dateStr: string): number {
  return new Date(parseDateStrToUtcMs(dateStr)).getUTCDay();
}

/** Difference in calendar days (`b - a`) between two `YYYY-MM-DD` strings. */
export function diffCalendarDays(fromDateStr: string, toDateStr: string): number {
  return Math.round((parseDateStrToUtcMs(toDateStr) - parseDateStrToUtcMs(fromDateStr)) / DAY_MS);
}

/** Converts a `YYYY-MM-DD` Spain calendar date into inclusive `[startMs, endMs]` epoch ms. */
export function getMadridDateStartEndMs(dateStr: string): { startMs: number; endMs: number } {
  const startMs = adminMadridHourToUtcMs(dateStr, 0);
  const nextDayStartMs = adminMadridHourToUtcMs(addDaysToDateStr(dateStr, 1), 0);
  return { startMs, endMs: nextDayStartMs - 1 };
}

/** Converts a closure `[from, to]` timestamp span into inclusive `Europe/Madrid` `YYYY-MM-DD` dates. */
export function toMadridClosureDateSpan(
  fromMs: number,
  toMs: number,
): { fromDate: string; toDate: string } {
  const fromDate = getAdminMadridParts(fromMs).dateStr;
  const toParts = getAdminMadridParts(toMs);
  // Legacy closures sometimes store `to` as next day 00:00:00.000; treat exact midnight after `from` as previous day end.
  const effectiveToMs =
    toMs > fromMs && toParts.hours === 0 && toParts.minutes === 0 && toParts.seconds === 0
      ? toMs - 1
      : toMs;
  const toDate = getAdminMadridParts(effectiveToMs).dateStr;
  return {
    fromDate,
    toDate: toDate >= fromDate ? toDate : fromDate,
  };
}

function evaluateHolidayDays(params: {
  from: number;
  to: number;
  workerIndex: number;
  bankHolidays?: readonly HolidayBankClosure[];
  resolveWorkerCenterForDate?: ResolveWorkerCenterForDate;
}): EvaluatedHolidayDay[] {
  const { from, to, workerIndex, bankHolidays = [], resolveWorkerCenterForDate } = params;
  if (to < from) return [];

  const { fromDate, toDate } = toMadridClosureDateSpan(from, to);
  const bankHolidayItems = bankHolidays.filter((c) => !c.type || c.type === "bankHoliday");

  const days: EvaluatedHolidayDay[] = [];
  let cursor = fromDate;
  let guard = 0;

  while (cursor <= toDate && guard < 400) {
    guard += 1;
    const dayOfWeek = getDayOfWeekFromDateStr(cursor);
    const { startMs, endMs } = getMadridDateStartEndMs(cursor);
    const middayMs = Math.floor((startMs + endMs) / 2);

    const centerIndex = resolveWorkerCenterForDate
      ? resolveWorkerCenterForDate(cursor, dayOfWeek, middayMs, workerIndex)
      : undefined;

    const isBankHoliday =
      centerIndex !== undefined &&
      bankHolidayItems.some(
        (bh) => bh.centerIndex === centerIndex && bh.from <= endMs && bh.to >= startMs,
      );

    days.push({ dateStr: cursor, dayOfWeek, isBankHoliday });
    cursor = addDaysToDateStr(cursor, 1);
  }

  return days;
}

function isShortSpanEndingOnFriday(days: readonly EvaluatedHolidayDay[]): boolean {
  const lastDay = days[days.length - 1];
  return days.length > 1 && days.length < 5 && lastDay?.dayOfWeek === 5;
}

function isWeekendDay(dayOfWeek: number): boolean {
  return dayOfWeek === 0 || dayOfWeek === 6;
}

function recordWeekdayInDuration(state: HolidayDurationState, item: EvaluatedHolidayDay): void {
  if (item.dayOfWeek === 1) {
    state.hasPassedMonday = true;
  } else if (item.dayOfWeek === 5) {
    state.hasPassedFriday = true;
  }

  if (item.isBankHoliday) {
    state.pendingBankHolidayDeductions += 1;
  }
  state.count += 1;

  if (state.hasPassedFriday && state.hasPassedMonday) {
    state.hasPassedFriday = false;
    state.hasPassedMonday = false;
    state.count += 2;
    state.pendingBankHolidayDeductions = 0;
  }
}

/**
 * Calculates the holiday duration in days following the Spanish studio business rule:
 * - Excludes `bankHoliday` dates for the worker's assigned center on that day (unless part of a full Mon–Fri week).
 * - Multi-day spans shorter than 5 days ending on a Friday add +2 (weekend).
 * - Full Mon–Fri spans inside the range add +2 (weekend) and do not deduct bank holidays within that full week.
 * - Saturday and Sunday inside the range are not double-counted directly.
 */
export function calculateHolidayDuration(params: {
  from: number;
  to: number;
  workerIndex: number;
  bankHolidays?: readonly HolidayBankClosure[];
  resolveWorkerCenterForDate?: ResolveWorkerCenterForDate;
}): number {
  const days = evaluateHolidayDays(params);
  if (days.length === 0) return 0;
  if (isShortSpanEndingOnFriday(days)) return days.length + 2;

  const state: HolidayDurationState = {
    count: 0,
    pendingBankHolidayDeductions: 0,
    hasPassedMonday: false,
    hasPassedFriday: false,
  };

  for (const item of days) {
    if (!isWeekendDay(item.dayOfWeek)) {
      recordWeekdayInDuration(state, item);
    }
  }

  return state.count - state.pendingBankHolidayDeductions;
}

/**
 * Computes total holiday days for a worker in a given calendar year (`Europe/Madrid`) and status.
 */
export function getTotalHolidays(params: {
  closures: readonly HolidayRequestSpan[];
  workerIndex: number;
  year: number;
  status?: "accepted" | "pending" | "rejected";
  bankHolidays?: readonly HolidayBankClosure[];
  resolveWorkerCenterForDate?: ResolveWorkerCenterForDate;
}): number {
  const {
    closures,
    workerIndex,
    year,
    status = "accepted",
    bankHolidays,
    resolveWorkerCenterForDate,
  } = params;

  const derivedBankHolidays =
    bankHolidays ??
    closures.filter(
      (c): c is HolidayRequestSpan & { type: "bankHoliday" } => c.type === "bankHoliday",
    );

  const matching = closures.filter((c) => {
    if (c.workerIndex !== workerIndex) return false;
    if (c.type && c.type !== "holiday") return false;
    if (c.status !== status) return false;
    return getAdminMadridParts(c.from).year === year;
  });

  return matching.reduce(
    (sum, item) =>
      sum +
      calculateHolidayDuration({
        from: item.from,
        to: item.to,
        workerIndex,
        bankHolidays: derivedBankHolidays,
        resolveWorkerCenterForDate,
      }),
    0,
  );
}
