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
  buildCategoryAndTreatmentRankings,
  buildCentersBreakdown,
  buildFilterOptions,
  buildOverviewKpis,
  buildPaymentMix,
  buildTimelinePoints,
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

export { getAdminDemandHeatmap } from "./adminStatistics/demandHeatmap.js";

function assembleOverviewResponse(params: {
  timeframe: StatisticsTimeframe;
  snapshot: OverviewSnapshot;
  buckets: readonly TimelineBucket[];
  centerStats: Map<string, CenterStatAccumulator>;
  cash: CashAggregationResult;
  bookings: BookingsAggregationResult;
}): AdminStatisticsOverviewResponse {
  const { timeframe, snapshot, buckets, centerStats, cash, bookings } = params;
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
    period: {
      fromDate: timeframe.fromDate,
      toDate: timeframe.toDate,
      previousFromDate: timeframe.previousFromDate,
      previousToDate: timeframe.previousToDate,
      granularity: timeframe.granularity,
    },
    filters: buildFilterOptions(snapshot),
    kpis: buildOverviewKpis({
      cash,
      bookings,
      newClientsCount: snapshot.newClientsCount,
      returningRatePct: clients.returningRatePct,
    }),
    timeline: buildTimelinePoints(buckets),
    paymentMix: buildPaymentMix(cash.paymentTotals, cash.revenueEur),
    centersBreakdown: buildCentersBreakdown(centerStats, snapshot.centerById, cash.revenueEur),
    workersRanking: buildWorkersRanking(bookings.workerStats),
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
  const targetCenterIndex = input.centerId
    ? snapshot.centerById.get(input.centerId)?.index
    : undefined;

  const buckets = buildEmptyBuckets(timeframe.fromDate, timeframe.toDate, timeframe.granularity);
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  const centerStats = initializeCenterStats(snapshot.centers);

  const cash = aggregateCashSales({
    rawCash: snapshot.rawCash,
    timeframe,
    centerIdFilter: input.centerId,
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
    workerById: snapshot.workerById,
    centerByIndex: snapshot.centerByIndex,
    treatmentById: snapshot.treatmentById,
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
  });
}
