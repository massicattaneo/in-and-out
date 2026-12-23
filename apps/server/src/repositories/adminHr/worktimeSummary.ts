import {
  addDaysToDateStr,
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  workerDocSchema,
  type AdminWorktimeCenterOption,
  type AdminWorktimeSummaryInput,
  type AdminWorktimeSummaryOutput,
  type CenterDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { createCalendarCenterResolver, parseValidDocs, round2 } from "./calendarSchedule.js";
import {
  aggregateBookings,
  aggregateCashRevenue,
  aggregateWorktimes,
} from "./worktimeActivityAggregation.js";
import {
  collectRangeClosures,
  computePlannedHoursByWorker,
  computeWorkerOvertime,
} from "./worktimeClosuresAndPlan.js";
import {
  buildCenterPerformanceRows,
  buildWorkerContributionRows,
  buildWorktimeKpis,
  computeCenterOpenHours,
} from "./worktimeReportRows.js";

function sumMapValues(map: ReadonlyMap<number, number>): number {
  let total = 0;
  for (const value of map.values()) total += value;
  return total;
}

function indexWorkers(rawWorkers: readonly unknown[]): {
  workers: WorkerDoc[];
  workerByIndex: Map<number, WorkerDoc>;
  workerIndexById: Map<string, number>;
} {
  const workers = parseValidDocs(rawWorkers, workerDocSchema);
  const workerByIndex = new Map<number, WorkerDoc>();
  const workerIndexById = new Map<string, number>();
  for (const worker of workers) {
    workerByIndex.set(worker.index, worker);
    workerIndexById.set(worker.id, worker.index);
    workerIndexById.set(String(worker.index), worker.index);
  }
  return { workers, workerByIndex, workerIndexById };
}

function indexCenters(rawCenters: readonly unknown[]): {
  centers: CenterDoc[];
  centerIndexById: Map<string, number>;
} {
  const centers = parseValidDocs(rawCenters, centerDocSchema);
  const centerIndexById = new Map<string, number>();
  for (const center of centers) {
    centerIndexById.set(center.id, center.index);
  }
  return { centers, centerIndexById };
}

async function fetchWorktimeCollections(db: Db, prevStartMs: number, rangeEndMs: number) {
  const [rawWorkers, rawCenters, rawWorktimes, rawBookings, rawCash, rawClosures, rawCalendars] =
    await Promise.all([
      db.collection("workers").find({}).sort({ index: 1 }).toArray(),
      db.collection("centers").find({}).sort({ index: 1 }).toArray(),
      db
        .collection("worktime")
        .find({ from: { $gte: prevStartMs, $lte: rangeEndMs } })
        .toArray(),
      db
        .collection("bookings")
        .find({ start: { $gte: prevStartMs, $lte: rangeEndMs } })
        .toArray(),
      db
        .collection("cash")
        .find({ date: { $gte: prevStartMs, $lte: rangeEndMs } })
        .toArray(),
      db.collection("closures").find({}).toArray(),
      db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    ]);

  return { rawWorkers, rawCenters, rawWorktimes, rawBookings, rawCash, rawClosures, rawCalendars };
}

type WorktimeRawCollections = Awaited<ReturnType<typeof fetchWorktimeCollections>>;

function resolveWorktimeDateBounds(input: AdminWorktimeSummaryInput, nowMs: number) {
  const todayStr = getAdminMadridParts(nowMs).dateStr;
  const spanDays = Math.max(1, diffCalendarDays(input.fromDate, input.toDate) + 1);
  const previousToDate = addDaysToDateStr(input.fromDate, -1);
  const previousFromDate = addDaysToDateStr(previousToDate, -(spanDays - 1));
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;

  return {
    previousFromDate,
    previousToDate,
    prevStartMs: getMadridDateStartEndMs(previousFromDate).startMs,
    rangeStartMs: getMadridDateStartEndMs(input.fromDate).startMs,
    rangeEndMs,
    // Cap realized bookings & planned hours at "now / today" so mid-month/mid-year views don't count future days.
    effectiveBookingEndMs: Math.min(rangeEndMs, nowMs),
    effectivePlannedToDate: input.toDate > todayStr ? todayStr : input.toDate,
  };
}

type WorktimeDateBounds = ReturnType<typeof resolveWorktimeDateBounds>;

function computeWorktimeAggregates(
  collections: WorktimeRawCollections,
  input: AdminWorktimeSummaryInput,
  bounds: WorktimeDateBounds,
) {
  const { workers, workerByIndex, workerIndexById } = indexWorkers(collections.rawWorkers);
  const { centers, centerIndexById } = indexCenters(collections.rawCenters);
  const calendars = parseValidDocs(collections.rawCalendars, calendarDocSchema);
  const closures = collectRangeClosures(
    parseValidDocs(collections.rawClosures, closureDocSchema),
    input.fromDate,
    input.toDate,
  );
  const plannedHoursByWorker = computePlannedHoursByWorker({
    calendars,
    workerByIndex,
    closures,
    fromDate: input.fromDate,
    effectivePlannedToDate: bounds.effectivePlannedToDate,
    centerIndex: input.centerIndex,
  });
  const worktimes = aggregateWorktimes({
    rawWorktimes: collections.rawWorktimes,
    prevStartMs: bounds.prevStartMs,
    rangeStartMs: bounds.rangeStartMs,
    rangeEndMs: bounds.rangeEndMs,
    centerIndex: input.centerIndex,
  });
  const bookings = aggregateBookings({
    rawBookings: collections.rawBookings,
    prevStartMs: bounds.prevStartMs,
    rangeStartMs: bounds.rangeStartMs,
    effectiveBookingEndMs: bounds.effectiveBookingEndMs,
    centerIndex: input.centerIndex,
    workerByIndex,
    workerIndexById,
    worktimeCenterByWorkerDate: worktimes.worktimeCenterByWorkerDate,
    resolveCenter: createCalendarCenterResolver(calendars),
  });
  const cash = aggregateCashRevenue({
    rawCash: collections.rawCash,
    prevStartMs: bounds.prevStartMs,
    rangeStartMs: bounds.rangeStartMs,
    rangeEndMs: bounds.rangeEndMs,
    centerIndex: input.centerIndex,
    centerIndexById,
  });

  return {
    workers,
    centers,
    closures,
    plannedHoursByWorker,
    worktimes,
    bookings,
    cash,
    overtime: computeWorkerOvertime(worktimes.workerDayWorkedHours),
  };
}

export async function getAdminWorktimeSummary(
  db: Db,
  input: AdminWorktimeSummaryInput,
  nowMs = Date.now(),
): Promise<AdminWorktimeSummaryOutput> {
  const bounds = resolveWorktimeDateBounds(input, nowMs);
  const collections = await fetchWorktimeCollections(db, bounds.prevStartMs, bounds.rangeEndMs);
  const agg = computeWorktimeAggregates(collections, input, bounds);
  const totalWorkedHours = sumMapValues(agg.worktimes.workerWorkedHours);
  const centersList: AdminWorktimeCenterOption[] = agg.centers
    .filter((c) => c.physical)
    .map((c) => ({ id: c.id, index: c.index, label: c.label }));

  return {
    fromDate: input.fromDate,
    toDate: input.toDate,
    previousFromDate: bounds.previousFromDate,
    previousToDate: bounds.previousToDate,
    totalWorkerHours: round2(totalWorkedHours),
    kpis: buildWorktimeKpis({
      worktimes: agg.worktimes,
      bookings: agg.bookings,
      cash: agg.cash,
      totalWorkedHours,
      totalPendingHours: sumMapValues(agg.worktimes.workerPendingHours),
      totalPlannedHours: sumMapValues(agg.plannedHoursByWorker),
      totalOvertimeDays: agg.overtime.totalOvertimeDays,
    }),
    centersList,
    workers: buildWorkerContributionRows({
      workers: agg.workers,
      worktimes: agg.worktimes,
      bookings: agg.bookings,
      plannedHoursByWorker: agg.plannedHoursByWorker,
      closures: agg.closures,
      overtime: agg.overtime,
      totalWorkedHours,
    }),
    centers: buildCenterPerformanceRows({
      centers: agg.centers,
      centerIndex: input.centerIndex,
      worktimes: agg.worktimes,
      bookings: agg.bookings,
      cash: agg.cash,
      centerOpenHours: computeCenterOpenHours(agg.worktimes.centerDaySpan),
    }),
  };
}
