import {
  getAdminMadridParts,
  worktimeDocSchema,
  type CalendarDoc,
  type CenterDoc,
  type WorkerDoc,
  type WorktimeDoc,
} from "@in-and-out/domain";
import {
  collectClosuresForRange,
  computeWorktimeEffectiveHours,
  enumerateIsoDates,
  resolveDayCalendarFallbackEntries,
  type RangeClosureSets,
  type ResolvedShiftEntry,
} from "../sharedShiftHours.js";
import type { StatisticsTimeframe } from "./periodMetrics.js";

export interface ShiftHoursAggregationParams {
  rawWorktimes: readonly unknown[];
  rawClosures: readonly unknown[];
  calendars: readonly CalendarDoc[];
  timeframe: StatisticsTimeframe;
  workerIdFilter: string | undefined;
  targetCenterIndex: number | undefined;
  isNonPhysicalCenterFilter: boolean;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  centerByIndex: ReadonlyMap<number, CenterDoc>;
}

export interface ShiftHoursAggregationResult {
  teamShiftHours: number;
  previousTeamShiftHours: number;
  workerShiftHoursById: Map<string, number>;
  centerShiftHoursById: Map<string, number>;
  worktimeCenterByWorkerDate: Map<string, number>;
}

interface WorktimePassAccumulator {
  teamShiftHours: number;
  previousTeamShiftHours: number;
  workerShiftHoursById: Map<string, number>;
  centerShiftHoursById: Map<string, number>;
  worktimeCenterByWorkerDate: Map<string, number>;
  worktimeDaysWithRecords: Set<string>;
}

function addHours(map: Map<string, number>, key: string, delta: number): void {
  if (delta <= 0) return;
  map.set(key, (map.get(key) ?? 0) + delta);
}

function matchesWorkerFilter(
  workerIdFilter: string | undefined,
  worker: WorkerDoc | undefined,
): boolean {
  if (!worker || worker.isWaitingList) return false;
  if (!workerIdFilter) return true;
  return worker.id === workerIdFilter || String(worker.index) === workerIdFilter;
}

function recordValidWorktimeEntry(
  wt: WorktimeDoc,
  worker: WorkerDoc,
  params: ShiftHoursAggregationParams,
  acc: WorktimePassAccumulator,
): void {
  const dateStr = getAdminMadridParts(wt.from).dateStr;
  const workerDayKey = `${wt.workerIndex}:${dateStr}`;
  // Any worktime doc (including `not-worked`) supersedes calendar fallback for that worker-day.
  acc.worktimeDaysWithRecords.add(workerDayKey);

  if (wt.status !== "worked" && wt.status !== "pending") return;
  acc.worktimeCenterByWorkerDate.set(workerDayKey, wt.centerIndex);

  if (params.targetCenterIndex !== undefined && wt.centerIndex !== params.targetCenterIndex) {
    return;
  }

  const hours = computeWorktimeEffectiveHours(wt, params.timeframe.effectiveEndMs);
  if (hours <= 0) return;

  if (wt.from < params.timeframe.rangeStartMs) {
    acc.previousTeamShiftHours += hours;
    return;
  }

  acc.teamShiftHours += hours;
  addHours(acc.workerShiftHoursById, worker.id, hours);
  const center = params.centerByIndex.get(wt.centerIndex);
  if (center) addHours(acc.centerShiftHoursById, center.id, hours);
}

function processWorktimes(params: ShiftHoursAggregationParams): WorktimePassAccumulator {
  const acc: WorktimePassAccumulator = {
    teamShiftHours: 0,
    previousTeamShiftHours: 0,
    workerShiftHoursById: new Map(),
    centerShiftHoursById: new Map(),
    worktimeCenterByWorkerDate: new Map(),
    worktimeDaysWithRecords: new Set(),
  };
  const { prevStartMs, effectiveEndMs } = params.timeframe;

  for (const raw of params.rawWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const wt = parsed.data;
    if (wt.from < prevStartMs || wt.from > effectiveEndMs) continue;

    const worker = params.workerByIndex.get(wt.workerIndex);
    if (!matchesWorkerFilter(params.workerIdFilter, worker) || !worker) continue;
    recordValidWorktimeEntry(wt, worker, params, acc);
  }

  return acc;
}

function applyFallbackForPeriod(params: {
  dates: readonly string[];
  todayStr: string;
  agg: ShiftHoursAggregationParams;
  closures: RangeClosureSets;
  worktimeDaysWithRecords: ReadonlySet<string>;
  onEntry: (entry: ResolvedShiftEntry) => void;
}): void {
  const matchesWorker = (worker: WorkerDoc | undefined) =>
    matchesWorkerFilter(params.agg.workerIdFilter, worker);

  for (const dateStr of params.dates) {
    const entries = resolveDayCalendarFallbackEntries({
      dateStr,
      todayStr: params.todayStr,
      effectiveEndMs: params.agg.timeframe.effectiveEndMs,
      calendars: params.agg.calendars,
      workerByIndex: params.agg.workerByIndex,
      closures: params.closures,
      worktimeDaysWithRecords: params.worktimeDaysWithRecords,
      matchesWorker,
      targetCenterIndex: params.agg.targetCenterIndex,
    });
    for (const entry of entries) params.onEntry(entry);
  }
}

function toShiftHoursResult(acc: WorktimePassAccumulator): ShiftHoursAggregationResult {
  return {
    teamShiftHours: acc.teamShiftHours,
    previousTeamShiftHours: acc.previousTeamShiftHours,
    workerShiftHoursById: acc.workerShiftHoursById,
    centerShiftHoursById: acc.centerShiftHoursById,
    worktimeCenterByWorkerDate: acc.worktimeCenterByWorkerDate,
  };
}

export function aggregateShiftHours(
  params: ShiftHoursAggregationParams,
): ShiftHoursAggregationResult {
  if (params.isNonPhysicalCenterFilter) {
    return {
      teamShiftHours: 0,
      previousTeamShiftHours: 0,
      workerShiftHoursById: new Map(),
      centerShiftHoursById: new Map(),
      worktimeCenterByWorkerDate: new Map(),
    };
  }

  const acc = processWorktimes(params);
  if (params.calendars.length === 0) return toShiftHoursResult(acc);

  const todayStr = getAdminMadridParts(params.timeframe.nowMs).dateStr;
  const currentEndDate = params.timeframe.toDate > todayStr ? todayStr : params.timeframe.toDate;
  const previousEndDate =
    params.timeframe.previousToDate > todayStr ? todayStr : params.timeframe.previousToDate;
  const closures = collectClosuresForRange(
    params.rawClosures,
    params.timeframe.previousFromDate,
    currentEndDate > previousEndDate ? currentEndDate : previousEndDate,
  );

  applyFallbackForPeriod({
    dates: enumerateIsoDates(params.timeframe.previousFromDate, previousEndDate),
    todayStr,
    agg: params,
    closures,
    worktimeDaysWithRecords: acc.worktimeDaysWithRecords,
    onEntry: ({ netHours }) => {
      acc.previousTeamShiftHours += netHours;
    },
  });

  applyFallbackForPeriod({
    dates: enumerateIsoDates(params.timeframe.fromDate, currentEndDate),
    todayStr,
    agg: params,
    closures,
    worktimeDaysWithRecords: acc.worktimeDaysWithRecords,
    onEntry: ({ worker, centerIndex, netHours }) => {
      acc.teamShiftHours += netHours;
      addHours(acc.workerShiftHoursById, worker.id, netHours);
      const center = params.centerByIndex.get(centerIndex);
      if (center) addHours(acc.centerShiftHoursById, center.id, netHours);
    },
  });

  return toShiftHoursResult(acc);
}
