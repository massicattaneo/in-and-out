import {
  adminStatisticsOverviewResponseSchema,
  diffCalendarDays,
  type AdminStatisticsOverviewInput,
  type AdminStatisticsOverviewResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  aggregateBookings,
  type BookingsAggregationResult,
} from "./adminStatistics/bookingsAggregation.js";
import {
  aggregateCashSales,
  initializeCenterStats,
  type CashAggregationResult,
} from "./adminStatistics/cashAggregation.js";
import { buildClientsSummary } from "./adminStatistics/clientRetention.js";
import {
  loadOverviewSnapshot,
  type OverviewSnapshot,
} from "./adminStatistics/overviewCollections.js";
import {
  buildFilterOptions,
  buildOverviewKpis,
  buildTimelinePoints,
} from "./adminStatistics/overviewKpis.js";
import {
  buildCategoryAndTreatmentRankings,
  buildCentersBreakdown,
  buildPaymentMix,
  buildTopBonuses,
  buildTopProducts,
  buildWorkersRanking,
} from "./adminStatistics/overviewRankings.js";
import {
  buildEmptyBuckets,
  buildStatisticsTimeframe,
  type CenterStatAccumulator,
  type StatisticsTimeframe,
  type TimelineBucket,
} from "./adminStatistics/periodMetrics.js";
import {
  aggregateShiftHours,
  type ShiftHoursAggregationResult,
} from "./adminStatistics/shiftHoursAggregation.js";

export { getAdminDemandHeatmap } from "./adminStatistics/demandHeatmap.js";

function buildPeriodSummary(timeframe: StatisticsTimeframe) {
  return {
    fromDate: timeframe.fromDate,
    toDate: timeframe.toDate,
    previousFromDate: timeframe.previousFromDate,
    previousToDate: timeframe.previousToDate,
    granularity: timeframe.granularity,
  };
}

function assembleOverviewResponse(params: {
  timeframe: StatisticsTimeframe;
  snapshot: OverviewSnapshot;
  buckets: readonly TimelineBucket[];
  centerStats: Map<string, CenterStatAccumulator>;
  cash: CashAggregationResult;
  bookings: BookingsAggregationResult;
  shiftHours: ShiftHoursAggregationResult;
}): AdminStatisticsOverviewResponse {
  const { timeframe, snapshot, buckets, centerStats, cash, bookings, shiftHours } = params;
  const clients = buildClientsSummary({
    activeClientCount: bookings.currentClientsSet.size,
    newClientsCount: snapshot.newClientsCount,
    appointmentsCount: bookings.appointmentsCount,
    clientPeriodVisits: bookings.clientPeriodVisits,
    clientHistoricalVisits: bookings.clientHistoricalVisits,
    priorHistoryClients: bookings.priorHistoryClients,
    clientSpendInPeriod: cash.clientSpendInPeriod,
    userById: snapshot.userById,
    clientsWithUpcomingBookings: snapshot.clientsWithUpcomingBookings,
    periodDays: Math.max(1, diffCalendarDays(timeframe.fromDate, timeframe.toDate) + 1),
    nowMs: timeframe.nowMs,
  });
  const { categories, topTreatments } = buildCategoryAndTreatmentRankings(
    bookings.categoryStats,
    bookings.treatmentStats,
    snapshot.treatmentById,
  );

  return adminStatisticsOverviewResponseSchema.parse({
    period: buildPeriodSummary(timeframe),
    filters: buildFilterOptions(snapshot),
    kpis: buildOverviewKpis({
      cash,
      bookings,
      shiftHours,
      newClientsCount: snapshot.newClientsCount,
      returningRatePct: clients.returningRatePct,
    }),
    timeline: buildTimelinePoints(buckets),
    paymentMix: buildPaymentMix(cash.paymentTotals, cash.revenueEur),
    centersBreakdown: buildCentersBreakdown({
      centerStats,
      centerById: snapshot.centerById,
      revenueEur: cash.revenueEur,
      centerShiftHoursById: shiftHours.centerShiftHoursById,
      centerMergedBookedHours: bookings.centerMergedBookedHours,
    }),
    workersRanking: buildWorkersRanking({
      workerStats: bookings.workerStats,
      workerShiftHoursById: shiftHours.workerShiftHoursById,
      workerMergedBookedHours: bookings.workerMergedBookedHours,
      workerById: snapshot.workerById,
    }),
    categories,
    topTreatments,
    topProducts: buildTopProducts(cash.productSales, snapshot.productById),
    topBonuses: buildTopBonuses(cash.bonusSales, snapshot.bonusById),
    clients,
  });
}

export async function getAdminStatisticsOverview(
  db: Db,
  input: AdminStatisticsOverviewInput,
  nowMs = Date.now(),
): Promise<AdminStatisticsOverviewResponse> {
  const timeframe = buildStatisticsTimeframe(input, nowMs);
  const snapshot = await loadOverviewSnapshot(db, timeframe);
  const selectedCenter = input.centerId ? snapshot.centerById.get(input.centerId) : undefined;
  const targetCenterIndex = selectedCenter?.index;
  const isNonPhysicalCenterFilter =
    input.centerId !== undefined &&
    (input.centerId === "online" || (selectedCenter !== undefined && !selectedCenter.physical));

  const buckets = buildEmptyBuckets(timeframe.fromDate, timeframe.toDate, timeframe.granularity);
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  const centerStats = initializeCenterStats(snapshot.centers);

  const shiftHours = aggregateShiftHours({
    rawWorktimes: snapshot.rawWorktimes,
    rawClosures: snapshot.rawClosures,
    calendars: snapshot.calendars,
    timeframe,
    workerIdFilter: input.workerId,
    targetCenterIndex,
    isNonPhysicalCenterFilter,
    workerByIndex: snapshot.workerByIndex,
    centerByIndex: snapshot.centerByIndex,
  });

  const cash = aggregateCashSales({
    rawCash: snapshot.rawCash,
    timeframe,
    centerIdFilter: input.centerId,
    centerById: snapshot.centerById,
    centerStats,
    bucketByKey,
    productById: snapshot.productById,
    bonusById: snapshot.bonusById,
  });

  const bookings = aggregateBookings({
    rawBookings: snapshot.rawBookings,
    timeframe,
    workerIdFilter: input.workerId,
    targetCenterIndex,
    isNonPhysicalCenterFilter,
    workerById: snapshot.workerById,
    centerByIndex: snapshot.centerByIndex,
    treatmentById: snapshot.treatmentById,
    worktimeCenterByWorkerDate: shiftHours.worktimeCenterByWorkerDate,
    resolveCenterIndex: snapshot.resolveCenterIndex,
    centerStats,
    bucketByKey,
  });

  return assembleOverviewResponse({
    timeframe,
    snapshot,
    buckets,
    centerStats,
    cash,
    bookings,
    shiftHours,
  });
}
