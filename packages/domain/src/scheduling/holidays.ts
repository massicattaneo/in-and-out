import type { WorkerHolidayCategory } from "../schemas/scheduling.js";
import { adminMadridHourToUtcMs, getAdminMadridParts } from "./adminAvailability.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRING_SOON_DAYS = 30;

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

export interface WorkerHolidayLedgerEntry {
  id: string;
  workerIndex: number;
  year: number;
  days: number;
  category: WorkerHolidayCategory;
  description: string;
  expiresAt?: string | null;
  created: number;
}

export type WorkerHolidayEntryStatus = "active" | "expiring_soon" | "expired" | "consumed";

export interface WorkerHolidayEntryBalance {
  id: string;
  year: number;
  days: number;
  category: WorkerHolidayCategory;
  description: string;
  expiresAt: string | null;
  consumedDays: number;
  remainingDays: number;
  expiredDays: number;
  status: WorkerHolidayEntryStatus;
  created: number;
}

export interface WorkerHolidayBalance {
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  expiredDays: number;
  availableDays: number;
  expiringSoonDays: number;
  nextExpiryDate: string | null;
  entries: WorkerHolidayEntryBalance[];
}

export type ResolveWorkerCenterForDate = (
  dateStr: string,
  dayOfWeek: number,
  dayMiddayMs: number,
  workerIndex: number,
) => number | undefined;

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

function roundHalfDay(value: number): number {
  return Math.round(value * 100) / 100;
}

interface EvaluatedHolidayDay {
  dateStr: string;
  dayOfWeek: number;
  isBankHoliday: boolean;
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

  const lastDay = days[days.length - 1];
  if (days.length > 1 && days.length < 5 && lastDay && lastDay.dayOfWeek === 5) {
    return days.length + 2;
  }

  let count = 0;
  let toRemove = 0;
  let hasPassedMonday = false;
  let hasPassedFriday = false;

  for (const item of days) {
    if (item.dayOfWeek === 0 || item.dayOfWeek === 6) {
      continue;
    }

    if (item.dayOfWeek === 1) {
      hasPassedMonday = true;
    } else if (item.dayOfWeek === 5) {
      hasPassedFriday = true;
    }

    if (item.isBankHoliday) {
      toRemove += 1;
    }
    count += 1;

    if (hasPassedFriday && hasPassedMonday) {
      hasPassedFriday = false;
      hasPassedMonday = false;
      count += 2;
      toRemove = 0;
    }
  }

  return count - toRemove;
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

/**
 * Computes a worker's full holiday balance for a given year from `workerHolidays` ledger entries
 * and `closures` (holidays + bankHolidays), applying FEFO (First-Expiring, First-Out) rules for
 * entries with `expiresAt`.
 */
export function computeWorkerHolidayBalance(params: {
  entries: readonly WorkerHolidayLedgerEntry[];
  holidays: readonly HolidayRequestSpan[];
  bankHolidays?: readonly HolidayBankClosure[];
  workerIndex: number;
  year: number;
  asOfDate: string;
  resolveWorkerCenterForDate?: ResolveWorkerCenterForDate;
}): WorkerHolidayBalance {
  const {
    entries,
    holidays,
    bankHolidays = [],
    workerIndex,
    year,
    asOfDate,
    resolveWorkerCenterForDate,
  } = params;

  const yearEntries = entries
    .filter((entry) => entry.workerIndex === workerIndex && entry.year === year)
    .map((entry) => ({
      entry,
      expiresAt: entry.expiresAt ?? null,
      consumedDays: 0,
      remainingDays: entry.days > 0 ? entry.days : 0,
      expiredDays: 0,
    }));

  const allocatedDays = roundHalfDay(yearEntries.reduce((sum, item) => sum + item.entry.days, 0));

  // Separate positive pools: expiring (sorted by earliest expiresAt first) vs non-expiring (sorted by created).
  const expiringPools = yearEntries
    .filter((item) => item.entry.days > 0 && item.expiresAt !== null)
    .sort((a, b) => {
      const cmp = (a.expiresAt ?? "").localeCompare(b.expiresAt ?? "");
      return cmp !== 0 ? cmp : a.entry.created - b.entry.created;
    });

  const nonExpiringPools = yearEntries
    .filter((item) => item.entry.days > 0 && item.expiresAt === null)
    .sort((a, b) => a.entry.created - b.entry.created);

  const workerHolidays = holidays
    .filter((h) => {
      if (h.workerIndex !== undefined && h.workerIndex !== workerIndex) return false;
      if (h.type && h.type !== "holiday") return false;
      if (h.status !== "accepted" && h.status !== "pending") return false;
      return getAdminMadridParts(h.from).year === year;
    })
    .sort((a, b) => a.from - b.from);

  const consumeFromPools = (
    span: HolidayRequestSpan,
    totalDuration: number,
  ): void => {
    if (totalDuration <= 0) return;

    const { fromDate, toDate } = toMadridClosureDateSpan(span.from, span.to);
    let remainingToConsume = totalDuration;

    // 1. Try expiring pools first (FEFO), respecting each pool's expiresAt date.
    for (const pool of expiringPools) {
      if (remainingToConsume <= 0) break;
      if (pool.remainingDays <= 0 || !pool.expiresAt) continue;
      if (fromDate > pool.expiresAt) continue;

      let maxEligibleForPool = remainingToConsume;
      if (toDate > pool.expiresAt) {
        // Holiday spans past expiresAt: only the portion on or before expiresAt can consume this pool.
        const { endMs: expiryEndMs } = getMadridDateStartEndMs(pool.expiresAt);
        const eligibleDuration = calculateHolidayDuration({
          from: span.from,
          to: Math.min(span.to, expiryEndMs),
          workerIndex,
          bankHolidays,
          resolveWorkerCenterForDate,
        });
        maxEligibleForPool = Math.min(remainingToConsume, eligibleDuration);
      }

      const take = Math.min(pool.remainingDays, maxEligibleForPool);
      if (take > 0) {
        pool.consumedDays = roundHalfDay(pool.consumedDays + take);
        pool.remainingDays = roundHalfDay(pool.remainingDays - take);
        remainingToConsume = roundHalfDay(remainingToConsume - take);
      }
    }

    // 2. Consume any remaining duration from non-expiring positive pools.
    for (const pool of nonExpiringPools) {
      if (remainingToConsume <= 0) break;
      if (pool.remainingDays <= 0) continue;

      const take = Math.min(pool.remainingDays, remainingToConsume);
      if (take > 0) {
        pool.consumedDays = roundHalfDay(pool.consumedDays + take);
        pool.remainingDays = roundHalfDay(pool.remainingDays - take);
        remainingToConsume = roundHalfDay(remainingToConsume - take);
      }
    }
  };

  let usedDays = 0;
  let pendingDays = 0;

  // Apply accepted holidays first (chronologically), then pending holidays (chronologically).
  const acceptedHolidays = workerHolidays.filter((h) => h.status === "accepted");
  const pendingHolidays = workerHolidays.filter((h) => h.status === "pending");

  for (const h of acceptedHolidays) {
    const duration = calculateHolidayDuration({
      from: h.from,
      to: h.to,
      workerIndex,
      bankHolidays,
      resolveWorkerCenterForDate,
    });
    usedDays = roundHalfDay(usedDays + duration);
    consumeFromPools(h, duration);
  }

  for (const h of pendingHolidays) {
    const duration = calculateHolidayDuration({
      from: h.from,
      to: h.to,
      workerIndex,
      bankHolidays,
      resolveWorkerCenterForDate,
    });
    pendingDays = roundHalfDay(pendingDays + duration);
    consumeFromPools(h, duration);
  }

  // Evaluate expired and expiring-soon remainders at `asOfDate`.
  let expiredDays = 0;
  let expiringSoonDays = 0;
  let nextExpiryDate: string | null = null;

  const entryBalances: WorkerHolidayEntryBalance[] = yearEntries
    .sort((a, b) => a.entry.created - b.entry.created)
    .map((item) => {
      const { entry, expiresAt } = item;

      if (entry.days < 0) {
        return {
          id: entry.id,
          year: entry.year,
          days: entry.days,
          category: entry.category,
          description: entry.description,
          expiresAt,
          consumedDays: 0,
          remainingDays: entry.days,
          expiredDays: 0,
          status: "active",
          created: entry.created,
        };
      }

      let itemExpiredDays = 0;
      let status: WorkerHolidayEntryStatus = "active";

      if (item.remainingDays <= 0) {
        status = "consumed";
      } else if (expiresAt !== null && expiresAt < asOfDate) {
        itemExpiredDays = item.remainingDays;
        expiredDays = roundHalfDay(expiredDays + itemExpiredDays);
        status = "expired";
      } else if (expiresAt !== null) {
        const daysUntilExpiry = diffCalendarDays(asOfDate, expiresAt);
        if (daysUntilExpiry >= 0 && daysUntilExpiry <= EXPIRING_SOON_DAYS) {
          expiringSoonDays = roundHalfDay(expiringSoonDays + item.remainingDays);
          if (nextExpiryDate === null || expiresAt < nextExpiryDate) {
            nextExpiryDate = expiresAt;
          }
          status = "expiring_soon";
        }
      }

      return {
        id: entry.id,
        year: entry.year,
        days: entry.days,
        category: entry.category,
        description: entry.description,
        expiresAt,
        consumedDays: item.consumedDays,
        remainingDays: status === "expired" ? 0 : item.remainingDays,
        expiredDays: itemExpiredDays,
        status,
        created: entry.created,
      };
    });

  const availableDays = roundHalfDay(allocatedDays - expiredDays - usedDays - pendingDays);

  return {
    allocatedDays,
    usedDays,
    pendingDays,
    expiredDays,
    availableDays,
    expiringSoonDays,
    nextExpiryDate,
    entries: entryBalances,
  };
}
