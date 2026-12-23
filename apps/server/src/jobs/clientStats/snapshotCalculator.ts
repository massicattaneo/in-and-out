import { roundCurrency, type ClientStats } from "@in-and-out/domain";
import {
  DAY_MS,
  RECENT_CENTER_WINDOW_DAYS,
  YEAR_MS,
  type ClientBookingEvent,
  type ClientCashEvent,
  type ClientVisitEvent,
  type ComputedClientSnapshot,
} from "./types.js";

interface RecencyCount {
  count: number;
  latestTs: number;
}

interface VisitHistorySummary {
  firstVisited?: number;
  lastVisited?: number;
  lastVisitedCenterIndex?: number;
  visitDayLatestTs: Map<string, number>;
  centerDays: Map<number, Map<string, number>>;
}

interface BookingPreferencesSummary {
  lastWorkerId?: string;
  favoriteWorkerId?: string;
  favoriteTreatmentId?: string;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function dateStrToUtcDayMs(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Picks the key with highest count, breaking ties by most recent timestamp. */
function pickTopWithRecency<K>(counts: ReadonlyMap<K, RecencyCount>): K | undefined {
  let bestKey: K | undefined;
  let bestCount = -1;
  let bestLatestTs = -1;
  for (const [key, entry] of counts.entries()) {
    const isHigherCount = entry.count > bestCount;
    const isMoreRecentTie = entry.count === bestCount && entry.latestTs > bestLatestTs;
    if (isHigherCount || isMoreRecentTie) {
      bestKey = key;
      bestCount = entry.count;
      bestLatestTs = entry.latestTs;
    }
  }
  return bestKey;
}

function incrementCountWithRecency<K>(
  counts: Map<K, RecencyCount>,
  key: K,
  timestamp: number,
): void {
  const prev = counts.get(key);
  counts.set(key, {
    count: (prev?.count ?? 0) + 1,
    latestTs: Math.max(prev?.latestTs ?? 0, timestamp),
  });
}

function recordLatestDayTimestamp(
  dayMap: Map<string, number>,
  dateStr: string,
  timestamp: number,
): void {
  const prevTs = dayMap.get(dateStr);
  if (prevTs === undefined || timestamp > prevTs) {
    dayMap.set(dateStr, timestamp);
  }
}

function recordCenterVisitDay(
  centerDays: Map<number, Map<string, number>>,
  centerIndex: number,
  dateStr: string,
  timestamp: number,
): void {
  let dayMap = centerDays.get(centerIndex);
  if (!dayMap) {
    dayMap = new Map<string, number>();
    centerDays.set(centerIndex, dayMap);
  }
  recordLatestDayTimestamp(dayMap, dateStr, timestamp);
}

function shouldReplaceLastVisit(
  visit: ClientVisitEvent,
  lastVisited: number | undefined,
  lastVisitedCenterIndex: number | undefined,
): boolean {
  if (lastVisited === undefined || visit.timestamp > lastVisited) return true;
  return (
    visit.timestamp === lastVisited &&
    lastVisitedCenterIndex === undefined &&
    visit.centerIndex !== undefined
  );
}

function summarizeVisitHistory(visits: readonly ClientVisitEvent[]): VisitHistorySummary {
  let firstVisited: number | undefined;
  let lastVisited: number | undefined;
  let lastVisitedCenterIndex: number | undefined;
  const visitDayLatestTs = new Map<string, number>();
  const centerDays = new Map<number, Map<string, number>>();

  for (const visit of visits) {
    if (!Number.isFinite(visit.timestamp) || visit.timestamp <= 0) continue;

    if (firstVisited === undefined || visit.timestamp < firstVisited) {
      firstVisited = visit.timestamp;
    }
    if (shouldReplaceLastVisit(visit, lastVisited, lastVisitedCenterIndex)) {
      lastVisited = visit.timestamp;
      lastVisitedCenterIndex = visit.centerIndex;
    }

    recordLatestDayTimestamp(visitDayLatestTs, visit.dateStr, visit.timestamp);
    if (visit.centerIndex !== undefined) {
      recordCenterVisitDay(centerDays, visit.centerIndex, visit.dateStr, visit.timestamp);
    }
  }

  return { firstVisited, lastVisited, lastVisitedCenterIndex, visitDayLatestTs, centerDays };
}

/** Preserves monotonic existing `lastVisited` if legacy records have a more recent timestamp. */
function applyMonotonicLastVisited(params: {
  lastVisited?: number;
  lastVisitedCenterIndex?: number;
  existingLastVisited?: number;
  existingLastVisitedCenterIndex?: number;
}): { lastVisited?: number; lastVisitedCenterIndex?: number } {
  const { existingLastVisited, existingLastVisitedCenterIndex } = params;
  const hasValidExisting =
    typeof existingLastVisited === "number" &&
    Number.isFinite(existingLastVisited) &&
    existingLastVisited > 0;
  if (!hasValidExisting) {
    return {
      lastVisited: params.lastVisited,
      lastVisitedCenterIndex: params.lastVisitedCenterIndex,
    };
  }
  if (params.lastVisited !== undefined && existingLastVisited <= params.lastVisited) {
    return {
      lastVisited: params.lastVisited,
      lastVisitedCenterIndex: params.lastVisitedCenterIndex,
    };
  }

  const hasValidCenter =
    typeof existingLastVisitedCenterIndex === "number" &&
    Number.isFinite(existingLastVisitedCenterIndex);
  return {
    lastVisited: existingLastVisited,
    lastVisitedCenterIndex: hasValidCenter
      ? existingLastVisitedCenterIndex
      : params.lastVisitedCenterIndex,
  };
}

function countVisitsWithinCutoff(
  visitDayLatestTs: ReadonlyMap<string, number>,
  cutoffMs: number,
): number {
  let count = 0;
  for (const latestTs of visitDayLatestTs.values()) {
    if (latestTs >= cutoffMs) count += 1;
  }
  return count;
}

function computeAverageDaysBetweenVisits(distinctDays: readonly string[]): number | undefined {
  if (distinctDays.length < 2) return undefined;
  const firstDayMs = dateStrToUtcDayMs(distinctDays[0]!);
  const lastDayMs = dateStrToUtcDayMs(distinctDays[distinctDays.length - 1]!);
  const spanDays = Math.max(0, (lastDayMs - firstDayMs) / DAY_MS);
  return roundOneDecimal(spanDays / (distinctDays.length - 1));
}

function computeCenterRecencyScore(
  dayMap: ReadonlyMap<string, number>,
  recent90CutoffMs: number,
  yearCutoffMs: number,
): RecencyCount {
  let latestTs = 0;
  let weightedScore = 0;
  for (const ts of dayMap.values()) {
    if (ts > latestTs) latestTs = ts;
    if (ts >= recent90CutoffMs) {
      weightedScore += 4;
    } else if (ts >= yearCutoffMs) {
      weightedScore += 3;
    } else {
      weightedScore += 1;
    }
  }
  return { count: weightedScore, latestTs };
}

/**
 * Recency-weighted score per center so recent visits (last 90d = 4x, last 365d = 3x)
 * outweigh older historical visits (1x) when a client switches their usual center.
 */
function computeFavoriteCenterIndex(
  centerDays: ReadonlyMap<number, Map<string, number>>,
  nowMs: number,
  yearCutoffMs: number,
): number | undefined {
  const recent90CutoffMs = nowMs - RECENT_CENTER_WINDOW_DAYS * DAY_MS;
  const centerScores = new Map<number, RecencyCount>();
  for (const [centerIndex, dayMap] of centerDays.entries()) {
    centerScores.set(
      centerIndex,
      computeCenterRecencyScore(dayMap, recent90CutoffMs, yearCutoffMs),
    );
  }
  return pickTopWithRecency(centerScores);
}

function recordBookingTreatments(
  treatmentCounts: Map<string, RecencyCount>,
  treatments: readonly string[],
  timestamp: number,
): void {
  for (const treatmentId of treatments) {
    const clean = treatmentId.trim();
    if (!clean) continue;
    incrementCountWithRecency(treatmentCounts, clean, timestamp);
  }
}

function summarizeBookingPreferences(
  bookings: readonly ClientBookingEvent[],
): BookingPreferencesSummary {
  let lastWorkerId: string | undefined;
  let lastWorkerTs = -1;
  const workerCounts = new Map<string, RecencyCount>();
  const treatmentCounts = new Map<string, RecencyCount>();

  for (const booking of bookings) {
    if (booking.workerId) {
      if (booking.timestamp >= lastWorkerTs) {
        lastWorkerTs = booking.timestamp;
        lastWorkerId = booking.workerId;
      }
      incrementCountWithRecency(workerCounts, booking.workerId, booking.timestamp);
    }
    recordBookingTreatments(treatmentCounts, booking.treatments, booking.timestamp);
  }

  return {
    lastWorkerId,
    favoriteWorkerId: pickTopWithRecency(workerCounts),
    favoriteTreatmentId: pickTopWithRecency(treatmentCounts),
  };
}

function summarizeCashSpend(
  cash: readonly ClientCashEvent[],
  yearCutoffMs: number,
): { totalSpent: number; totalSpentYear: number } {
  let totalSpentRaw = 0;
  let totalSpentYearRaw = 0;
  for (const entry of cash) {
    if (!Number.isFinite(entry.amount)) continue;
    totalSpentRaw += entry.amount;
    if (entry.timestamp >= yearCutoffMs) {
      totalSpentYearRaw += entry.amount;
    }
  }
  return {
    totalSpent: roundCurrency(totalSpentRaw),
    totalSpentYear: roundCurrency(totalSpentYearRaw),
  };
}

function buildClientStats(params: {
  firstVisited?: number;
  visitsCount: number;
  visitsCountYear: number;
  avgDaysBetweenVisits?: number;
  totalSpent: number;
  totalSpentYear: number;
  favoriteCenterIndex?: number;
  bookingPreferences: BookingPreferencesSummary;
  nowMs: number;
}): ClientStats {
  const { bookingPreferences } = params;
  return {
    ...(params.firstVisited !== undefined ? { firstVisited: params.firstVisited } : {}),
    visitsCount: params.visitsCount,
    visitsCountYear: params.visitsCountYear,
    ...(params.avgDaysBetweenVisits !== undefined
      ? { avgDaysBetweenVisits: params.avgDaysBetweenVisits }
      : {}),
    totalSpent: params.totalSpent,
    totalSpentYear: params.totalSpentYear,
    ...(params.favoriteCenterIndex !== undefined
      ? { favoriteCenterIndex: params.favoriteCenterIndex }
      : {}),
    ...(bookingPreferences.lastWorkerId !== undefined
      ? { lastWorkerId: bookingPreferences.lastWorkerId }
      : {}),
    ...(bookingPreferences.favoriteWorkerId !== undefined
      ? { favoriteWorkerId: bookingPreferences.favoriteWorkerId }
      : {}),
    ...(bookingPreferences.favoriteTreatmentId !== undefined
      ? { favoriteTreatmentId: bookingPreferences.favoriteTreatmentId }
      : {}),
    updatedAt: params.nowMs,
  };
}

/** Pure computation of `lastVisited`, `lastVisitedCenterIndex`, and `stats` for one client. */
export function computeClientSnapshot(params: {
  visits: readonly ClientVisitEvent[];
  bookings: readonly ClientBookingEvent[];
  cash: readonly ClientCashEvent[];
  nowMs: number;
  existingLastVisited?: number;
  existingLastVisitedCenterIndex?: number;
}): ComputedClientSnapshot {
  const { visits, bookings, cash, nowMs, existingLastVisited, existingLastVisitedCenterIndex } =
    params;
  const yearCutoffMs = nowMs - YEAR_MS;

  const visitSummary = summarizeVisitHistory(visits);
  const { lastVisited, lastVisitedCenterIndex } = applyMonotonicLastVisited({
    lastVisited: visitSummary.lastVisited,
    lastVisitedCenterIndex: visitSummary.lastVisitedCenterIndex,
    existingLastVisited,
    existingLastVisitedCenterIndex,
  });

  const distinctDays = Array.from(visitSummary.visitDayLatestTs.keys()).sort((a, b) =>
    a.localeCompare(b),
  );
  const visitsCountYear = countVisitsWithinCutoff(visitSummary.visitDayLatestTs, yearCutoffMs);
  const avgDaysBetweenVisits = computeAverageDaysBetweenVisits(distinctDays);
  const favoriteCenterIndex = computeFavoriteCenterIndex(
    visitSummary.centerDays,
    nowMs,
    yearCutoffMs,
  );
  const bookingPreferences = summarizeBookingPreferences(bookings);
  const { totalSpent, totalSpentYear } = summarizeCashSpend(cash, yearCutoffMs);

  const stats = buildClientStats({
    firstVisited: visitSummary.firstVisited,
    visitsCount: distinctDays.length,
    visitsCountYear,
    avgDaysBetweenVisits,
    totalSpent,
    totalSpentYear,
    favoriteCenterIndex,
    bookingPreferences,
    nowMs,
  });

  return {
    ...(lastVisited !== undefined ? { lastVisited } : {}),
    ...(lastVisitedCenterIndex !== undefined ? { lastVisitedCenterIndex } : {}),
    stats,
  };
}
