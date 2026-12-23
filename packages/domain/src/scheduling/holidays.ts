import type { WorkerHolidayCategory } from "../schemas/scheduling.js";
import { getAdminMadridParts } from "./adminAvailability.js";
import type {
  HolidayBankClosure,
  HolidayRequestSpan,
  ResolveWorkerCenterForDate,
} from "./holidayDuration.js";
import {
  calculateHolidayDuration,
  diffCalendarDays,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
} from "./holidayDuration.js";

export * from "./holidayDuration.js";

const EXPIRING_SOON_DAYS = 30;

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

interface MutableHolidayPool {
  entry: WorkerHolidayLedgerEntry;
  expiresAt: string | null;
  consumedDays: number;
  remainingDays: number;
  expiredDays: number;
}

interface PartitionedHolidayPools {
  yearEntries: MutableHolidayPool[];
  expiringPools: MutableHolidayPool[];
  nonExpiringPools: MutableHolidayPool[];
}

interface HolidayDurationContext {
  workerIndex: number;
  bankHolidays: readonly HolidayBankClosure[];
  resolveWorkerCenterForDate?: ResolveWorkerCenterForDate;
}

interface ExpirySummary {
  expiredDays: number;
  expiringSoonDays: number;
  nextExpiryDate: string | null;
}

function roundHalfDay(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildHolidayPools(
  entries: readonly WorkerHolidayLedgerEntry[],
  workerIndex: number,
  year: number,
): PartitionedHolidayPools {
  const yearEntries: MutableHolidayPool[] = entries
    .filter((entry) => entry.workerIndex === workerIndex && entry.year === year)
    .map((entry) => ({
      entry,
      expiresAt: entry.expiresAt ?? null,
      consumedDays: 0,
      remainingDays: entry.days > 0 ? entry.days : 0,
      expiredDays: 0,
    }));

  // Separate positive pools: expiring (earliest expiresAt first) vs non-expiring (oldest created first).
  const expiringPools = yearEntries
    .filter((item) => item.entry.days > 0 && item.expiresAt !== null)
    .sort((a, b) => {
      const cmp = (a.expiresAt ?? "").localeCompare(b.expiresAt ?? "");
      return cmp !== 0 ? cmp : a.entry.created - b.entry.created;
    });

  const nonExpiringPools = yearEntries
    .filter((item) => item.entry.days > 0 && item.expiresAt === null)
    .sort((a, b) => a.entry.created - b.entry.created);

  return { yearEntries, expiringPools, nonExpiringPools };
}

function selectWorkerYearHolidays(
  holidays: readonly HolidayRequestSpan[],
  workerIndex: number,
  year: number,
): HolidayRequestSpan[] {
  return holidays
    .filter((h) => {
      if (h.workerIndex !== undefined && h.workerIndex !== workerIndex) return false;
      if (h.type && h.type !== "holiday") return false;
      if (h.status !== "accepted" && h.status !== "pending") return false;
      return getAdminMadridParts(h.from).year === year;
    })
    .sort((a, b) => a.from - b.from);
}

function deductFromPool(pool: MutableHolidayPool, maxTake: number): number {
  const take = Math.min(pool.remainingDays, maxTake);
  if (take <= 0) return 0;
  pool.consumedDays = roundHalfDay(pool.consumedDays + take);
  pool.remainingDays = roundHalfDay(pool.remainingDays - take);
  return take;
}

function computeExpiringPoolCap(params: {
  expiresAt: string;
  span: HolidayRequestSpan;
  toDate: string;
  remainingToConsume: number;
  context: HolidayDurationContext;
}): number {
  const { expiresAt, span, toDate, remainingToConsume, context } = params;
  if (toDate <= expiresAt) return remainingToConsume;

  // Holiday spans past expiresAt: only the portion on or before expiresAt can consume this pool.
  const { endMs: expiryEndMs } = getMadridDateStartEndMs(expiresAt);
  const eligibleDuration = calculateHolidayDuration({
    from: span.from,
    to: Math.min(span.to, expiryEndMs),
    workerIndex: context.workerIndex,
    bankHolidays: context.bankHolidays,
    resolveWorkerCenterForDate: context.resolveWorkerCenterForDate,
  });
  return Math.min(remainingToConsume, eligibleDuration);
}

function consumeFromExpiringPools(params: {
  expiringPools: readonly MutableHolidayPool[];
  span: HolidayRequestSpan;
  totalDuration: number;
  context: HolidayDurationContext;
}): number {
  const { expiringPools, span, totalDuration, context } = params;
  const { fromDate, toDate } = toMadridClosureDateSpan(span.from, span.to);
  let remainingToConsume = totalDuration;

  for (const pool of expiringPools) {
    if (remainingToConsume <= 0) break;
    if (pool.remainingDays <= 0 || !pool.expiresAt || fromDate > pool.expiresAt) continue;

    const maxEligibleForPool = computeExpiringPoolCap({
      expiresAt: pool.expiresAt,
      span,
      toDate,
      remainingToConsume,
      context,
    });
    const taken = deductFromPool(pool, maxEligibleForPool);
    remainingToConsume = roundHalfDay(remainingToConsume - taken);
  }

  return remainingToConsume;
}

function consumeFromNonExpiringPools(
  nonExpiringPools: readonly MutableHolidayPool[],
  initialRemaining: number,
): void {
  let remainingToConsume = initialRemaining;
  for (const pool of nonExpiringPools) {
    if (remainingToConsume <= 0) break;
    if (pool.remainingDays <= 0) continue;

    const taken = deductFromPool(pool, remainingToConsume);
    remainingToConsume = roundHalfDay(remainingToConsume - taken);
  }
}

function applyHolidaySpans(params: {
  spans: readonly HolidayRequestSpan[];
  expiringPools: readonly MutableHolidayPool[];
  nonExpiringPools: readonly MutableHolidayPool[];
  context: HolidayDurationContext;
}): number {
  const { spans, expiringPools, nonExpiringPools, context } = params;
  let totalDays = 0;

  for (const span of spans) {
    const duration = calculateHolidayDuration({
      from: span.from,
      to: span.to,
      workerIndex: context.workerIndex,
      bankHolidays: context.bankHolidays,
      resolveWorkerCenterForDate: context.resolveWorkerCenterForDate,
    });
    totalDays = roundHalfDay(totalDays + duration);
    if (duration <= 0) continue;

    const remainingAfterExpiring = consumeFromExpiringPools({
      expiringPools,
      span,
      totalDuration: duration,
      context,
    });
    consumeFromNonExpiringPools(nonExpiringPools, remainingAfterExpiring);
  }

  return totalDays;
}

interface EntryBalanceOverrides {
  consumedDays?: number;
  remainingDays?: number;
  expiredDays?: number;
  status?: WorkerHolidayEntryStatus;
}

function buildEntryBalanceRecord(
  item: MutableHolidayPool,
  overrides: EntryBalanceOverrides = {},
): WorkerHolidayEntryBalance {
  const { entry, expiresAt } = item;
  return {
    id: entry.id,
    year: entry.year,
    days: entry.days,
    category: entry.category,
    description: entry.description,
    expiresAt,
    consumedDays: overrides.consumedDays ?? item.consumedDays,
    remainingDays: overrides.remainingDays ?? item.remainingDays,
    expiredDays: overrides.expiredDays ?? 0,
    status: overrides.status ?? "active",
    created: entry.created,
  };
}

function isWithinExpiringSoonWindow(asOfDate: string, expiresAt: string): boolean {
  const daysUntilExpiry = diffCalendarDays(asOfDate, expiresAt);
  return daysUntilExpiry >= 0 && daysUntilExpiry <= EXPIRING_SOON_DAYS;
}

function evaluateEntryBalance(
  item: MutableHolidayPool,
  asOfDate: string,
  expirySummary: ExpirySummary,
): WorkerHolidayEntryBalance {
  if (item.entry.days < 0) {
    return buildEntryBalanceRecord(item, { consumedDays: 0, remainingDays: item.entry.days });
  }
  if (item.remainingDays <= 0) {
    return buildEntryBalanceRecord(item, { status: "consumed" });
  }

  const { expiresAt } = item;
  if (expiresAt !== null && expiresAt < asOfDate) {
    expirySummary.expiredDays = roundHalfDay(expirySummary.expiredDays + item.remainingDays);
    return buildEntryBalanceRecord(item, {
      remainingDays: 0,
      expiredDays: item.remainingDays,
      status: "expired",
    });
  }

  if (expiresAt !== null && isWithinExpiringSoonWindow(asOfDate, expiresAt)) {
    expirySummary.expiringSoonDays = roundHalfDay(
      expirySummary.expiringSoonDays + item.remainingDays,
    );
    if (expirySummary.nextExpiryDate === null || expiresAt < expirySummary.nextExpiryDate) {
      expirySummary.nextExpiryDate = expiresAt;
    }
    return buildEntryBalanceRecord(item, { status: "expiring_soon" });
  }

  return buildEntryBalanceRecord(item);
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

  const { yearEntries, expiringPools, nonExpiringPools } = buildHolidayPools(
    entries,
    workerIndex,
    year,
  );
  const allocatedDays = roundHalfDay(yearEntries.reduce((sum, item) => sum + item.entry.days, 0));

  const workerHolidays = selectWorkerYearHolidays(holidays, workerIndex, year);
  const context: HolidayDurationContext = { workerIndex, bankHolidays, resolveWorkerCenterForDate };

  // Apply accepted holidays first (chronologically), then pending holidays (chronologically).
  const usedDays = applyHolidaySpans({
    spans: workerHolidays.filter((h) => h.status === "accepted"),
    expiringPools,
    nonExpiringPools,
    context,
  });
  const pendingDays = applyHolidaySpans({
    spans: workerHolidays.filter((h) => h.status === "pending"),
    expiringPools,
    nonExpiringPools,
    context,
  });

  const expirySummary: ExpirySummary = {
    expiredDays: 0,
    expiringSoonDays: 0,
    nextExpiryDate: null,
  };
  const entryBalances = yearEntries
    .sort((a, b) => a.entry.created - b.entry.created)
    .map((item) => evaluateEntryBalance(item, asOfDate, expirySummary));

  const availableDays = roundHalfDay(
    allocatedDays - expirySummary.expiredDays - usedDays - pendingDays,
  );

  return {
    allocatedDays,
    usedDays,
    pendingDays,
    expiredDays: expirySummary.expiredDays,
    availableDays,
    expiringSoonDays: expirySummary.expiringSoonDays,
    nextExpiryDate: expirySummary.nextExpiryDate,
    entries: entryBalances,
  };
}
