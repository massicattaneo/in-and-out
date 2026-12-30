import {
  diffCalendarDays,
  getMadridDateStartEndMs,
  type AdminDashboardPeriodComparison,
  type CalendarDoc,
  type CashDoc,
  type CenterDoc,
  type ClosureDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import { computeDailyTeamShiftHours } from "../sharedShiftHours.js";
import {
  clampDateInYear,
  computeDeltaPct,
  daysInMonth,
  formatDateStr,
  getQuarterDateBounds,
  MONTH_NAMES_ES,
  round1,
  round2,
  type DashboardTimeframe,
} from "./periodBounds.js";

export interface DashboardPeriodComparisons {
  month: AdminDashboardPeriodComparison;
  quarter: AdminDashboardPeriodComparison;
  year: AdminDashboardPeriodComparison;
}

export interface ComputePeriodComparisonsParams {
  realSales: CashDoc[];
  centerById: ReadonlyMap<string, CenterDoc>;
  rawWorktimes: readonly unknown[];
  closures: readonly ClosureDoc[];
  calendars: readonly CalendarDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  timeframe: DashboardTimeframe;
}

interface SalesRangeTotals {
  totalEur: number;
  physicalEur: number;
}

interface ComparisonWindowContext {
  realSales: CashDoc[];
  centerById: ReadonlyMap<string, CenterDoc>;
  dailyShiftHours: ReadonlyMap<string, number>;
}

function isPhysicalCenterSale(sale: CashDoc, centerById: ReadonlyMap<string, CenterDoc>): boolean {
  const center = centerById.get(sale.user);
  return center ? center.physical : sale.user !== "online";
}

function sumSalesInRange(
  realSales: CashDoc[],
  centerById: ReadonlyMap<string, CenterDoc>,
  startDate: string,
  endDate: string,
): SalesRangeTotals {
  const startMs = getMadridDateStartEndMs(startDate).startMs;
  const endMs = getMadridDateStartEndMs(endDate).endMs;
  let total = 0;
  let physical = 0;
  for (const sale of realSales) {
    if (sale.date < startMs || sale.date > endMs) continue;
    total += sale.amount;
    if (isPhysicalCenterSale(sale, centerById)) physical += sale.amount;
  }
  return { totalEur: round2(total), physicalEur: round2(physical) };
}

function sumShiftHoursInRange(
  dailyShiftHours: ReadonlyMap<string, number>,
  startDate: string,
  endDate: string,
): number {
  let total = 0;
  for (const [dateStr, hours] of dailyShiftHours.entries()) {
    if (dateStr >= startDate && dateStr <= endDate) total += hours;
  }
  return total;
}

function computeProjectedMonthEur(
  currentEur: number,
  elapsedDays: number,
  totalDays: number,
): number {
  if (elapsedDays <= 0 || elapsedDays >= totalDays) return currentEur;
  return round2((currentEur / elapsedDays) * totalDays);
}

function buildComparisonMetrics(params: {
  ctx: ComparisonWindowContext;
  label: string;
  currentStart: string;
  currentEnd: string;
  prevStart: string;
  prevEnd: string;
  elapsedDays: number;
  totalDays: number;
}): AdminDashboardPeriodComparison {
  const { ctx, currentStart, currentEnd, prevStart, prevEnd, elapsedDays, totalDays } = params;
  const currentSales = sumSalesInRange(ctx.realSales, ctx.centerById, currentStart, currentEnd);
  const previousSales = sumSalesInRange(ctx.realSales, ctx.centerById, prevStart, prevEnd);
  const currentShiftRaw = sumShiftHoursInRange(ctx.dailyShiftHours, currentStart, currentEnd);
  const previousShiftRaw = sumShiftHoursInRange(ctx.dailyShiftHours, prevStart, prevEnd);

  const currentEurPerHour =
    currentShiftRaw > 0 ? round2(currentSales.physicalEur / currentShiftRaw) : null;
  const previousEurPerHour =
    previousShiftRaw > 0 ? round2(previousSales.physicalEur / previousShiftRaw) : null;
  const previousNormalizedEur =
    currentShiftRaw > 0 && previousShiftRaw > 0
      ? round2(previousSales.physicalEur * (currentShiftRaw / previousShiftRaw))
      : null;
  const normalizedDiffEur =
    previousNormalizedEur !== null
      ? round2(currentSales.physicalEur - previousNormalizedEur)
      : null;
  const eurPerHourDeltaPct =
    previousNormalizedEur !== null
      ? computeDeltaPct(currentSales.physicalEur, previousNormalizedEur)
      : null;

  return {
    label: params.label,
    currentEur: currentSales.totalEur,
    previousEur: previousSales.totalEur,
    deltaPct: computeDeltaPct(currentSales.totalEur, previousSales.totalEur),
    currentPhysicalEur: currentSales.physicalEur,
    previousNormalizedEur,
    normalizedDiffEur,
    currentShiftHours: round1(currentShiftRaw),
    previousShiftHours: round1(previousShiftRaw),
    shiftHoursDeltaPct: computeDeltaPct(currentShiftRaw, previousShiftRaw),
    currentEurPerHour,
    previousEurPerHour,
    eurPerHourDeltaPct,
    projectedEur: null,
    elapsedDays,
    totalDays,
  };
}

function buildMonthComparison(
  ctx: ComparisonWindowContext,
  timeframe: DashboardTimeframe,
  prevYearSameDate: string,
): AdminDashboardPeriodComparison {
  const { currentYear, currentMonth, currentDay, todayDate } = timeframe;
  const totalDays = daysInMonth(currentYear, currentMonth);
  const month = buildComparisonMetrics({
    ctx,
    label: `${MONTH_NAMES_ES[currentMonth - 1] ?? "Mes"} ${currentYear}`,
    currentStart: formatDateStr(currentYear, currentMonth, 1),
    currentEnd: todayDate,
    prevStart: formatDateStr(currentYear - 1, currentMonth, 1),
    prevEnd: prevYearSameDate,
    elapsedDays: currentDay,
    totalDays,
  });
  month.projectedEur = computeProjectedMonthEur(month.currentEur, currentDay, totalDays);
  return month;
}

export function computePeriodComparisons(
  params: ComputePeriodComparisonsParams,
): DashboardPeriodComparisons {
  const { timeframe } = params;
  const { currentYear, currentMonth, currentDay, currentQuarter, todayDate } = timeframe;
  const prevYearSameDate = clampDateInYear(currentYear - 1, currentMonth, currentDay);
  const yStart = `${currentYear}-01-01`;
  const prevYStart = `${currentYear - 1}-01-01`;

  const dailyShiftHours = computeDailyTeamShiftHours({
    rawWorktimes: params.rawWorktimes,
    closures: params.closures,
    calendars: params.calendars,
    workerByIndex: params.workerByIndex,
    spans: [
      { fromDate: prevYStart, toDate: prevYearSameDate },
      { fromDate: yStart, toDate: todayDate },
    ],
    todayStr: todayDate,
    nowMs: timeframe.nowMs,
  });

  const ctx: ComparisonWindowContext = {
    realSales: params.realSales,
    centerById: params.centerById,
    dailyShiftHours,
  };
  const { startDate: qStart, endDate: qEnd } = getQuarterDateBounds(currentYear, currentQuarter);
  const { startDate: prevQStart } = getQuarterDateBounds(currentYear - 1, currentQuarter);

  return {
    month: buildMonthComparison(ctx, timeframe, prevYearSameDate),
    quarter: buildComparisonMetrics({
      ctx,
      label: `Q${currentQuarter} ${currentYear}`,
      currentStart: qStart,
      currentEnd: todayDate,
      prevStart: prevQStart,
      prevEnd: prevYearSameDate,
      elapsedDays: Math.max(1, diffCalendarDays(qStart, todayDate) + 1),
      totalDays: Math.max(1, diffCalendarDays(qStart, qEnd) + 1),
    }),
    year: buildComparisonMetrics({
      ctx,
      label: `Año ${currentYear}`,
      currentStart: yStart,
      currentEnd: todayDate,
      prevStart: prevYStart,
      prevEnd: prevYearSameDate,
      elapsedDays: Math.max(1, diffCalendarDays(yStart, todayDate) + 1),
      totalDays: Math.max(1, diffCalendarDays(yStart, `${currentYear}-12-31`) + 1),
    }),
  };
}
