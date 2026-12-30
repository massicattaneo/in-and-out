import {
  adminDashboardOverviewResponseSchema,
  type AdminDashboardOverviewResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { summarizeClosuresAndAbsences } from "./adminDashboard/closuresAndAbsences.js";
import { computeDashboardLiabilities } from "./adminDashboard/liabilities.js";
import {
  loadDashboardSnapshot,
  type DashboardSnapshot,
} from "./adminDashboard/overviewCollections.js";
import {
  buildDashboardTimeframe,
  HIGH_CASH_THRESHOLD_EUR,
  type DashboardTimeframe,
} from "./adminDashboard/periodBounds.js";
import { computePeriodComparisons } from "./adminDashboard/periodComparisons.js";
import { computeQuarterlyVatSummary } from "./adminDashboard/quarterlyVat.js";
import {
  buildCashDrawersSummary,
  buildTodayOverview,
  isRealCashSale,
} from "./adminDashboard/todayOperations.js";

function buildDashboardAlerts(
  snapshot: DashboardSnapshot,
  pendingHolidaysCount: number,
  highCashCentersCount: number,
) {
  return {
    bookingOnlineEnabled: snapshot.bookingOnlineEnabled,
    pendingHolidaysCount,
    pendingProductOrdersCount: snapshot.pendingProductOrdersCount,
    highCashThresholdEur: HIGH_CASH_THRESHOLD_EUR,
    highCashCentersCount,
  };
}

function buildDashboardComparisons(
  realSales: ReturnType<DashboardSnapshot["cashDocs"]["filter"]>,
  snapshot: DashboardSnapshot,
  timeframe: DashboardTimeframe,
) {
  return computePeriodComparisons({
    realSales,
    centerById: snapshot.centerById,
    rawWorktimes: snapshot.rawWorktimes,
    closures: snapshot.closures,
    calendars: snapshot.calendars,
    workerByIndex: snapshot.workerByIndex,
    timeframe,
  });
}

function assembleDashboardOverview(
  snapshot: DashboardSnapshot,
  timeframe: DashboardTimeframe,
): AdminDashboardOverviewResponse {
  const realSales = snapshot.cashDocs.filter(isRealCashSale);
  const closuresSummary = summarizeClosuresAndAbsences({
    closures: snapshot.closures,
    activePhysicalCenters: snapshot.activePhysicalCenters,
    centerByIndex: snapshot.centerByIndex,
    workerByIndex: snapshot.workerByIndex,
    timeframe,
  });
  const today = buildTodayOverview({
    realSales,
    activePhysicalCenters: snapshot.activePhysicalCenters,
    calendars: snapshot.calendars,
    todayBookings: snapshot.todayBookings,
    workerById: snapshot.workerById,
    workerByIndex: snapshot.workerByIndex,
    closedCenterIndexesToday: closuresSummary.closedCenterIndexesToday,
    closedWorkerIndexesToday: closuresSummary.closedWorkerIndexesToday,
    timeframe,
  });
  const cashDrawers = buildCashDrawersSummary(
    snapshot.activePhysicalCenters,
    snapshot.rawDrawerAgg,
    snapshot.cashAdjustments,
  );

  return adminDashboardOverviewResponseSchema.parse({
    generatedAt: timeframe.nowMs,
    todayDate: timeframe.todayDate,
    currentYear: timeframe.currentYear,
    currentQuarter: timeframe.currentQuarter,
    alerts: buildDashboardAlerts(
      snapshot,
      closuresSummary.pendingHolidays.length,
      cashDrawers.highCashCentersCount,
    ),
    pendingHolidays: closuresSummary.pendingHolidays,
    today,
    upcomingAbsences: closuresSummary.upcomingAbsences,
    cashDrawers: {
      totalDrawerCashEur: cashDrawers.totalDrawerCashEur,
      centers: cashDrawers.centers,
    },
    quarterlyVat: computeQuarterlyVatSummary({
      timeframe,
      centers: snapshot.centers,
      rawBbvaYear: snapshot.rawBbvaYear,
      cashDocs: snapshot.cashDocs,
    }),
    liabilities: computeDashboardLiabilities({
      rawGiftOrders: snapshot.rawGiftOrders,
      rawOpenBonuses: snapshot.rawOpenBonuses,
      priceById: snapshot.priceById,
      nowMs: timeframe.nowMs,
    }),
    comparisons: buildDashboardComparisons(realSales, snapshot, timeframe),
  });
}

export async function getAdminDashboardOverview(
  db: Db,
  nowMs = Date.now(),
): Promise<AdminDashboardOverviewResponse> {
  const timeframe = buildDashboardTimeframe(nowMs);
  const snapshot = await loadDashboardSnapshot(db, timeframe);
  return assembleDashboardOverview(snapshot, timeframe);
}
