import {
  diffCalendarDays,
  getMadridDateStartEndMs,
  type AdminDashboardPeriodComparison,
  type CashDoc,
} from "@in-and-out/domain";
import {
  clampDateInYear,
  computeDeltaPct,
  daysInMonth,
  formatDateStr,
  getQuarterDateBounds,
  MONTH_NAMES_ES,
  round2,
  type DashboardTimeframe,
} from "./periodBounds.js";

export interface DashboardPeriodComparisons {
  month: AdminDashboardPeriodComparison;
  quarter: AdminDashboardPeriodComparison;
  year: AdminDashboardPeriodComparison;
}

function sumSalesInRange(realSales: CashDoc[], startDate: string, endDate: string): number {
  const startMs = getMadridDateStartEndMs(startDate).startMs;
  const endMs = getMadridDateStartEndMs(endDate).endMs;
  let total = 0;
  for (const sale of realSales) {
    if (sale.date >= startMs && sale.date <= endMs) {
      total += sale.amount;
    }
  }
  return round2(total);
}

function computeMonthComparison(
  realSales: CashDoc[],
  timeframe: DashboardTimeframe,
  prevYearSameDate: string,
): AdminDashboardPeriodComparison {
  const { currentYear, currentMonth, currentDay, todayDate } = timeframe;
  const monthStart = formatDateStr(currentYear, currentMonth, 1);
  const prevMonthStart = formatDateStr(currentYear - 1, currentMonth, 1);
  const totalDays = daysInMonth(currentYear, currentMonth);
  const elapsedDays = currentDay;
  const currentEur = sumSalesInRange(realSales, monthStart, todayDate);
  const previousEur = sumSalesInRange(realSales, prevMonthStart, prevYearSameDate);
  const projectedEur =
    elapsedDays > 0 && elapsedDays < totalDays
      ? round2((currentEur / elapsedDays) * totalDays)
      : currentEur;

  return {
    label: `${MONTH_NAMES_ES[currentMonth - 1] ?? "Mes"} ${currentYear}`,
    currentEur,
    previousEur,
    deltaPct: computeDeltaPct(currentEur, previousEur),
    projectedEur,
    elapsedDays,
    totalDays,
  };
}

function computeQuarterComparison(
  realSales: CashDoc[],
  timeframe: DashboardTimeframe,
  prevYearSameDate: string,
): AdminDashboardPeriodComparison {
  const { currentYear, currentQuarter, todayDate } = timeframe;
  const { startDate: qStart, endDate: qEnd } = getQuarterDateBounds(currentYear, currentQuarter);
  const { startDate: prevQStart } = getQuarterDateBounds(currentYear - 1, currentQuarter);
  const currentEur = sumSalesInRange(realSales, qStart, todayDate);
  const previousEur = sumSalesInRange(realSales, prevQStart, prevYearSameDate);

  return {
    label: `Q${currentQuarter} ${currentYear}`,
    currentEur,
    previousEur,
    deltaPct: computeDeltaPct(currentEur, previousEur),
    projectedEur: null,
    elapsedDays: Math.max(1, diffCalendarDays(qStart, todayDate) + 1),
    totalDays: Math.max(1, diffCalendarDays(qStart, qEnd) + 1),
  };
}

function computeYearComparison(
  realSales: CashDoc[],
  timeframe: DashboardTimeframe,
  prevYearSameDate: string,
): AdminDashboardPeriodComparison {
  const { currentYear, todayDate } = timeframe;
  const yStart = `${currentYear}-01-01`;
  const yEnd = `${currentYear}-12-31`;
  const prevYStart = `${currentYear - 1}-01-01`;
  const currentEur = sumSalesInRange(realSales, yStart, todayDate);
  const previousEur = sumSalesInRange(realSales, prevYStart, prevYearSameDate);

  return {
    label: `Año ${currentYear}`,
    currentEur,
    previousEur,
    deltaPct: computeDeltaPct(currentEur, previousEur),
    projectedEur: null,
    elapsedDays: Math.max(1, diffCalendarDays(yStart, todayDate) + 1),
    totalDays: Math.max(1, diffCalendarDays(yStart, yEnd) + 1),
  };
}

export function computePeriodComparisons(
  realSales: CashDoc[],
  timeframe: DashboardTimeframe,
): DashboardPeriodComparisons {
  const prevYearSameDate = clampDateInYear(
    timeframe.currentYear - 1,
    timeframe.currentMonth,
    timeframe.currentDay,
  );

  return {
    month: computeMonthComparison(realSales, timeframe, prevYearSameDate),
    quarter: computeQuarterComparison(realSales, timeframe, prevYearSameDate),
    year: computeYearComparison(realSales, timeframe, prevYearSameDate),
  };
}
