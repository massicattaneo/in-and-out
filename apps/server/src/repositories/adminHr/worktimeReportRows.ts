import type {
  AdminWorktimeCenterPerformance,
  AdminWorktimeSummaryOutput,
  AdminWorktimeWorkerContribution,
  CenterDoc,
  WorkerDoc,
} from "@in-and-out/domain";
import { computeDeltaPct, round1, round2 } from "./calendarSchedule.js";
import type {
  BookingAggregation,
  CashRevenueAggregation,
  CenterDaySpan,
  WorktimeAggregation,
} from "./worktimeActivityAggregation.js";
import type { OvertimeMetrics, RangeClosureMaps } from "./worktimeClosuresAndPlan.js";

function readNumber(map: ReadonlyMap<number, number>, key: number): number {
  return map.get(key) ?? 0;
}

function readSetSize(map: ReadonlyMap<number, ReadonlySet<string>>, key: number): number {
  return map.get(key)?.size ?? 0;
}

function computeOccupancyRate(bookedHours: number, shiftHours: number): number {
  if (shiftHours <= 0) return 0;
  return Math.min(100, round1((bookedHours / shiftHours) * 100));
}

function computeHourlyRevenue(revenueEur: number, hours: number): number {
  return hours > 0 ? round2(revenueEur / hours) : 0;
}

function computePercentageShare(part: number, total: number): number {
  return total > 0 ? round1((part / total) * 100) : 0;
}

function computeAverageMinutes(rawHours: number, appointmentsCount: number): number {
  return appointmentsCount > 0 ? Math.round((rawHours * 60) / appointmentsCount) : 0;
}

export function computeCenterOpenHours(
  centerDaySpan: ReadonlyMap<string, CenterDaySpan>,
): Map<number, number> {
  const centerOpenHours = new Map<number, number>();
  for (const [key, span] of centerDaySpan.entries()) {
    const cIdx = Number(key.split(":")[0]);
    const hours = Math.max(0, (span.max - span.min) / 3_600_000);
    centerOpenHours.set(cIdx, (centerOpenHours.get(cIdx) ?? 0) + hours);
  }
  return centerOpenHours;
}

export interface BuildWorkerRowsParams {
  workers: readonly WorkerDoc[];
  worktimes: WorktimeAggregation;
  bookings: BookingAggregation;
  plannedHoursByWorker: ReadonlyMap<number, number>;
  closures: RangeClosureMaps;
  overtime: OvertimeMetrics;
  totalWorkedHours: number;
}

function isInactiveDeletedWorker(
  worker: WorkerDoc,
  activity: { worked: number; pendingH: number; appts: number; pending: number },
): boolean {
  return (
    Boolean(worker.deleted) &&
    activity.worked <= 0 &&
    activity.pendingH <= 0 &&
    activity.appts <= 0 &&
    activity.pending <= 0
  );
}

function buildSingleWorkerRow(
  worker: WorkerDoc,
  params: BuildWorkerRowsParams,
): AdminWorktimeWorkerContribution | null {
  if (worker.isWaitingList) return null;
  const idx = worker.index;
  const worked = readNumber(params.worktimes.workerWorkedHours, idx);
  const pendingH = readNumber(params.worktimes.workerPendingHours, idx);
  const planned = readNumber(params.plannedHoursByWorker, idx);
  const booked = readNumber(params.bookings.workerBookedHours, idx);
  const rawBooked = readNumber(params.bookings.workerRawBookedHours, idx);
  const appts = readNumber(params.bookings.workerAppointments, idx);
  const pending = readSetSize(params.worktimes.workerPendingDates, idx);

  if (isInactiveDeletedWorker(worker, { worked, pendingH, appts, pending })) return null;

  // Occupancy denominator uses actual shift hours (worked + pending), falling back to planned hours.
  const shiftHours = worked + pendingH > 0 ? worked + pendingH : planned;
  const pendingDateList = Array.from(params.worktimes.workerPendingDates.get(idx) ?? []).sort();
  return {
    workerId: worker.id,
    workerIndex: idx,
    workerLabel: worker.label,
    workerFullName: worker.fullName,
    workerEmail: worker.email?.trim() || null,
    deleted: Boolean(worker.deleted),
    hours: round2(worked),
    plannedHours: round2(planned),
    hoursDelta: round2(worked - planned),
    percentage: computePercentageShare(worked, params.totalWorkedHours),
    bookedHours: round2(booked),
    occupancyRate: computeOccupancyRate(booked, shiftHours),
    appointmentsCount: appts,
    uniqueClientsCount: readSetSize(params.bookings.workerClients, idx),
    avgAppointmentMinutes: computeAverageMinutes(rawBooked, appts),
    overtimeDays: readNumber(params.overtime.workerOvertimeDays, idx),
    overtimeHours: round2(readNumber(params.overtime.workerOvertimeHours, idx)),
    pendingDays: pending,
    pendingDateList,
    sickLeaveDays: readSetSize(params.closures.workerSickDays, idx),
  };
}

export function buildWorkerContributionRows(
  params: BuildWorkerRowsParams,
): AdminWorktimeWorkerContribution[] {
  const rows: AdminWorktimeWorkerContribution[] = [];
  for (const worker of params.workers) {
    const row = buildSingleWorkerRow(worker, params);
    if (row) rows.push(row);
  }
  rows.sort((a, b) => (b.hours !== a.hours ? b.hours - a.hours : a.workerIndex - b.workerIndex));
  return rows;
}

export interface BuildCenterRowsParams {
  centers: readonly CenterDoc[];
  centerIndex: number | undefined;
  worktimes: WorktimeAggregation;
  bookings: BookingAggregation;
  cash: CashRevenueAggregation;
  centerOpenHours: ReadonlyMap<number, number>;
}

function isInactiveClosedCenter(
  center: CenterDoc,
  activity: { rev: number; workerH: number; pendingH: number },
): boolean {
  return (
    Boolean(center.closed) && activity.rev <= 0 && activity.workerH <= 0 && activity.pendingH <= 0
  );
}

function buildSingleCenterRow(
  center: CenterDoc,
  params: BuildCenterRowsParams,
): AdminWorktimeCenterPerformance | null {
  if (!center.physical) return null;
  if (params.centerIndex !== undefined && center.index !== params.centerIndex) return null;

  const idx = center.index;
  const rev = readNumber(params.cash.centerRevenue, idx);
  const openH = readNumber(params.centerOpenHours, idx);
  const workerH = readNumber(params.worktimes.centerWorkerHours, idx);
  const pendingH = readNumber(params.worktimes.centerPendingHours, idx);
  if (isInactiveClosedCenter(center, { rev, workerH, pendingH })) return null;

  const bookedH = readNumber(params.bookings.centerBookedHours, idx);
  const centerShiftHours = workerH + pendingH;
  return {
    centerId: center.id,
    centerIndex: idx,
    centerLabel: center.label,
    revenueEur: round2(rev),
    openHours: round2(openH),
    workerHours: round2(centerShiftHours),
    bookedHours: round2(bookedH),
    occupancyRate: computeOccupancyRate(bookedH, centerShiftHours),
    eurPerOpenHour: computeHourlyRevenue(rev, openH),
    eurPerWorkerHour: computeHourlyRevenue(rev, centerShiftHours),
    appointmentsCount: readNumber(params.bookings.centerAppointments, idx),
  };
}

export function buildCenterPerformanceRows(
  params: BuildCenterRowsParams,
): AdminWorktimeCenterPerformance[] {
  const rows: AdminWorktimeCenterPerformance[] = [];
  for (const center of params.centers) {
    const row = buildSingleCenterRow(center, params);
    if (row) rows.push(row);
  }
  return rows;
}

export interface BuildWorktimeKpisParams {
  worktimes: WorktimeAggregation;
  bookings: BookingAggregation;
  cash: CashRevenueAggregation;
  totalWorkedHours: number;
  totalPendingHours: number;
  totalPlannedHours: number;
  totalOvertimeDays: number;
}

function countTotalPendingDays(
  workerPendingDates: ReadonlyMap<number, ReadonlySet<string>>,
): number {
  let total = 0;
  for (const dates of workerPendingDates.values()) total += dates.size;
  return total;
}

export function buildWorktimeKpis(
  params: BuildWorktimeKpisParams,
): AdminWorktimeSummaryOutput["kpis"] {
  const { worktimes, bookings, cash, totalWorkedHours, totalPendingHours, totalPlannedHours } =
    params;
  const totalShiftHours =
    totalWorkedHours + totalPendingHours > 0
      ? totalWorkedHours + totalPendingHours
      : totalPlannedHours;
  const occupancyRate = computeOccupancyRate(bookings.totalBookedHours, totalShiftHours);

  const prevShiftHours = worktimes.prevWorkedHours + worktimes.prevPendingHours;
  const prevOccupancyRate =
    prevShiftHours > 0 ? computeOccupancyRate(bookings.prevBookedHours, prevShiftHours) : null;

  const eurPerWorkerHour = computeHourlyRevenue(cash.totalRevenueEur, totalShiftHours);
  const prevEurPerWorkerHour = computeHourlyRevenue(cash.prevRevenueEur, prevShiftHours);

  return {
    occupancyRate,
    occupancyDeltaPts:
      prevOccupancyRate !== null ? round1(occupancyRate - prevOccupancyRate) : null,
    revenueEur: round2(cash.totalRevenueEur),
    eurPerWorkerHour,
    eurPerWorkerHourDeltaPct: computeDeltaPct(eurPerWorkerHour, prevEurPerWorkerHour),
    totalWorkedHours: round2(totalWorkedHours),
    totalPlannedHours: round2(totalPlannedHours),
    pendingDays: countTotalPendingDays(worktimes.workerPendingDates),
    overtimeDays: params.totalOvertimeDays,
    totalAppointments: bookings.totalAppointments,
    uniqueClients: bookings.allUniqueClients.size,
    avgAppointmentMinutes: computeAverageMinutes(
      bookings.totalRawBookedHours,
      bookings.totalAppointments,
    ),
    appointmentsDeltaPct: computeDeltaPct(
      bookings.totalAppointments,
      bookings.prevAppointmentsCount,
    ),
  };
}
