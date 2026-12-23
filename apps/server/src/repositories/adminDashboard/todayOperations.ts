import {
  BANK_DEPOSIT_DESCRIPTION,
  MAX_DRAWER_CASH_EUR,
  type AdminDashboardCashDrawerCenter,
  type AdminDashboardToday,
  type AdminDashboardTodayCenter,
  type BookingDoc,
  type CalendarDoc,
  type CashDoc,
  type CenterDoc,
  type LegacyCenterId,
  type WorkerDoc,
} from "@in-and-out/domain";
import { resolveDayCalendarSlots } from "../booking.js";
import type { RawDrawerAggregateRow } from "./overviewCollections.js";
import {
  computeDeltaPct,
  HIGH_CASH_THRESHOLD_EUR,
  round1,
  round2,
  type DashboardTimeframe,
} from "./periodBounds.js";

const CARD_PAYMENT_TYPES = new Set(["tarjeta", "stripe", "sabadell"]);
const ONLINE_PAYMENT_TYPES = new Set(["stripe", "sabadell"]);

interface CenterRevenueBucket {
  total: number;
  card: number;
  cash: number;
}

interface TodayRevenueTotals {
  total: number;
  card: number;
  cash: number;
  online: number;
  lastWeekTotal: number;
  byCenter: Map<LegacyCenterId, CenterRevenueBucket>;
}

export interface CashDrawersSummary {
  totalDrawerCashEur: number;
  highCashCentersCount: number;
  centers: AdminDashboardCashDrawerCenter[];
}

export function isRealCashSale(cashDoc: CashDoc): boolean {
  if (cashDoc.amount <= 0) return false;
  if (cashDoc.isDeposit) return false;
  if (cashDoc.description.trim() === BANK_DEPOSIT_DESCRIPTION) return false;
  return true;
}

function isClientAppointment(booking: BookingDoc): boolean {
  if (booking.treatments.length > 0) return true;
  if (booking.clientId && booking.clientId.trim().length > 0) return true;
  if (booking.email && booking.email.trim().length > 0) return true;
  return false;
}

function getBookingDurationHours(booking: BookingDoc): number {
  if (booking.end > booking.start) return (booking.end - booking.start) / 3_600_000;
  if (booking.duration > 0) return booking.duration / 60;
  return 0;
}

function accumulateTodaySale(sale: CashDoc, totals: TodayRevenueTotals): void {
  totals.total += sale.amount;
  if (sale.user === "online" || ONLINE_PAYMENT_TYPES.has(sale.type)) {
    totals.online += sale.amount;
  } else if (sale.type === "efectivo") {
    totals.cash += sale.amount;
  } else if (sale.type === "tarjeta") {
    totals.card += sale.amount;
  }

  const bucket = totals.byCenter.get(sale.user);
  if (!bucket) return;

  bucket.total += sale.amount;
  if (sale.type === "efectivo") {
    bucket.cash += sale.amount;
  } else if (CARD_PAYMENT_TYPES.has(sale.type)) {
    bucket.card += sale.amount;
  }
}

function summarizeTodayRevenue(
  realSales: CashDoc[],
  activePhysicalCenters: CenterDoc[],
  timeframe: DashboardTimeframe,
): TodayRevenueTotals {
  const byCenter = new Map<LegacyCenterId, CenterRevenueBucket>();
  for (const center of activePhysicalCenters) {
    byCenter.set(center.id, { total: 0, card: 0, cash: 0 });
  }

  const totals: TodayRevenueTotals = {
    total: 0,
    card: 0,
    cash: 0,
    online: 0,
    lastWeekTotal: 0,
    byCenter,
  };

  for (const sale of realSales) {
    const isToday =
      sale.date >= timeframe.todayRange.startMs && sale.date <= timeframe.todayRange.endMs;
    if (isToday) {
      accumulateTodaySale(sale, totals);
      continue;
    }
    const isLastWeek =
      sale.date >= timeframe.lastWeekRange.startMs && sale.date <= timeframe.lastWeekRange.endMs;
    if (isLastWeek) {
      totals.lastWeekTotal += sale.amount;
    }
  }

  return totals;
}

function computeScheduledHoursToday(params: {
  calendars: CalendarDoc[];
  todayDate: string;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  closedCenterIndexesToday: ReadonlySet<number>;
  closedWorkerIndexesToday: ReadonlySet<number>;
}): {
  scheduledHoursByCenterIndex: Map<number, number>;
  workerCenterIndexToday: Map<number, number>;
} {
  const {
    calendars,
    todayDate,
    workerByIndex,
    closedCenterIndexesToday,
    closedWorkerIndexesToday,
  } = params;
  const daySlots = resolveDayCalendarSlots(calendars, todayDate);
  const scheduledHoursByCenterIndex = new Map<number, number>();
  const workerCenterIndexToday = new Map<number, number>();

  for (const slot of daySlots) {
    const worker = workerByIndex.get(slot.workerIndex);
    if (!worker || worker.deleted || worker.isWaitingList) continue;
    if (!workerCenterIndexToday.has(slot.workerIndex)) {
      workerCenterIndexToday.set(slot.workerIndex, slot.centerIndex);
    }
    if (closedCenterIndexesToday.has(slot.centerIndex)) continue;
    if (closedWorkerIndexesToday.has(slot.workerIndex)) continue;

    const hours = Math.max(0, slot.to - slot.from);
    scheduledHoursByCenterIndex.set(
      slot.centerIndex,
      (scheduledHoursByCenterIndex.get(slot.centerIndex) ?? 0) + hours,
    );
  }

  return { scheduledHoursByCenterIndex, workerCenterIndexToday };
}

function summarizeTodayAppointments(
  todayBookings: BookingDoc[],
  workerById: ReadonlyMap<string, WorkerDoc>,
  workerCenterIndexToday: ReadonlyMap<number, number>,
): {
  appointmentsByCenterIndex: Map<number, { count: number; hours: number }>;
  totalAppointments: number;
  totalBookedHours: number;
} {
  const appointmentsByCenterIndex = new Map<number, { count: number; hours: number }>();
  let totalAppointments = 0;
  let totalBookedHours = 0;

  for (const booking of todayBookings) {
    if (!isClientAppointment(booking)) continue;
    const worker = workerById.get(booking.workerId);
    if (worker?.isWaitingList) continue;

    const durationHours = getBookingDurationHours(booking);
    totalAppointments += 1;
    totalBookedHours += durationHours;

    const centerIndex = worker ? workerCenterIndexToday.get(worker.index) : undefined;
    if (centerIndex === undefined) continue;

    const prev = appointmentsByCenterIndex.get(centerIndex) ?? { count: 0, hours: 0 };
    prev.count += 1;
    prev.hours += durationHours;
    appointmentsByCenterIndex.set(centerIndex, prev);
  }

  return { appointmentsByCenterIndex, totalAppointments, totalBookedHours };
}

function buildTodayCentersBreakdown(params: {
  activePhysicalCenters: CenterDoc[];
  revenueByCenter: ReadonlyMap<LegacyCenterId, CenterRevenueBucket>;
  appointmentsByCenterIndex: ReadonlyMap<number, { count: number; hours: number }>;
  scheduledHoursByCenterIndex: ReadonlyMap<number, number>;
}): { centers: AdminDashboardTodayCenter[]; totalScheduledHours: number } {
  let totalScheduledHours = 0;
  const centers: AdminDashboardTodayCenter[] = params.activePhysicalCenters.map((center) => {
    const rev = params.revenueByCenter.get(center.id) ?? { total: 0, card: 0, cash: 0 };
    const appt = params.appointmentsByCenterIndex.get(center.index) ?? { count: 0, hours: 0 };
    const scheduled = params.scheduledHoursByCenterIndex.get(center.index) ?? 0;
    totalScheduledHours += scheduled;

    return {
      centerId: center.id,
      centerIndex: center.index,
      label: center.label,
      color: center.color,
      revenueEur: round2(rev.total),
      cardEur: round2(rev.card),
      cashEur: round2(rev.cash),
      appointmentsCount: appt.count,
      bookedHours: round1(appt.hours),
      scheduledHours: round1(scheduled),
      occupancyPct: scheduled > 0 ? Math.min(100, round1((appt.hours / scheduled) * 100)) : null,
    };
  });

  return { centers, totalScheduledHours };
}

export function buildTodayOverview(params: {
  realSales: CashDoc[];
  activePhysicalCenters: CenterDoc[];
  calendars: CalendarDoc[];
  todayBookings: BookingDoc[];
  workerById: ReadonlyMap<string, WorkerDoc>;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  closedCenterIndexesToday: ReadonlySet<number>;
  closedWorkerIndexesToday: ReadonlySet<number>;
  timeframe: DashboardTimeframe;
}): AdminDashboardToday {
  const revenue = summarizeTodayRevenue(
    params.realSales,
    params.activePhysicalCenters,
    params.timeframe,
  );
  const { scheduledHoursByCenterIndex, workerCenterIndexToday } = computeScheduledHoursToday({
    calendars: params.calendars,
    todayDate: params.timeframe.todayDate,
    workerByIndex: params.workerByIndex,
    closedCenterIndexesToday: params.closedCenterIndexesToday,
    closedWorkerIndexesToday: params.closedWorkerIndexesToday,
  });
  const appointments = summarizeTodayAppointments(
    params.todayBookings,
    params.workerById,
    workerCenterIndexToday,
  );
  const { centers, totalScheduledHours } = buildTodayCentersBreakdown({
    activePhysicalCenters: params.activePhysicalCenters,
    revenueByCenter: revenue.byCenter,
    appointmentsByCenterIndex: appointments.appointmentsByCenterIndex,
    scheduledHoursByCenterIndex,
  });

  return {
    date: params.timeframe.todayDate,
    revenueTotalEur: round2(revenue.total),
    revenueCardEur: round2(revenue.card),
    revenueCashEur: round2(revenue.cash),
    revenueOnlineEur: round2(revenue.online),
    revenueLastWeekSameDayEur: round2(revenue.lastWeekTotal),
    revenueDeltaPct: computeDeltaPct(revenue.total, revenue.lastWeekTotal),
    appointmentsCount: appointments.totalAppointments,
    bookedHours: round1(appointments.totalBookedHours),
    scheduledHours: round1(totalScheduledHours),
    occupancyPct:
      totalScheduledHours > 0
        ? Math.min(100, round1((appointments.totalBookedHours / totalScheduledHours) * 100))
        : null,
    centers,
  };
}

export function buildCashDrawersSummary(
  activePhysicalCenters: CenterDoc[],
  rawDrawerAgg: RawDrawerAggregateRow[],
  cashAdjustments: Record<string, number>,
): CashDrawersSummary {
  const drawerRawByCenter = new Map<string, number>();
  for (const row of rawDrawerAgg) {
    if (
      typeof row._id === "string" &&
      typeof row.total === "number" &&
      Number.isFinite(row.total)
    ) {
      drawerRawByCenter.set(row._id, row.total);
    }
  }

  let totalDrawerCashEur = 0;
  let highCashCentersCount = 0;
  const centers: AdminDashboardCashDrawerCenter[] = activePhysicalCenters.map((center) => {
    const rawAdj = cashAdjustments[center.id];
    const adjustmentEur = typeof rawAdj === "number" && Number.isFinite(rawAdj) ? rawAdj : 0;
    const rawTotal = drawerRawByCenter.get(center.id) ?? 0;
    const drawerCashEur = Math.min(MAX_DRAWER_CASH_EUR, round2(rawTotal + adjustmentEur));
    const isHighCash = drawerCashEur >= HIGH_CASH_THRESHOLD_EUR;
    if (isHighCash) highCashCentersCount += 1;
    totalDrawerCashEur += drawerCashEur;

    return {
      centerId: center.id,
      label: center.label,
      color: center.color,
      drawerCashEur,
      adjustmentEur: round2(adjustmentEur),
      isHighCash,
    };
  });

  return {
    totalDrawerCashEur: round2(totalDrawerCashEur),
    highCashCentersCount,
    centers,
  };
}
