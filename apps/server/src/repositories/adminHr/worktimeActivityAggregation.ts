import {
  bookingDocSchema,
  cashDocSchema,
  getAdminMadridParts,
  worktimeDocSchema,
  type BookingDoc,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorktimeDoc,
} from "@in-and-out/domain";
import {
  getBookingDurationHours,
  getWorktimeDurationHours,
  isClientAppointment,
  parseValidDocs,
  sumMergedIntervalHours,
} from "./calendarSchedule.js";

export interface CenterDaySpan {
  min: number;
  max: number;
}

export interface WorktimeAggregation {
  workerWorkedHours: Map<number, number>;
  workerPendingHours: Map<number, number>;
  workerDayWorkedHours: Map<string, number>;
  workerPendingDates: Map<number, Set<string>>;
  worktimeCenterByWorkerDate: Map<string, number>;
  centerWorkerHours: Map<number, number>;
  centerPendingHours: Map<number, number>;
  centerDaySpan: Map<string, CenterDaySpan>;
  prevWorkedHours: number;
  prevPendingHours: number;
}

interface AggregateWorktimesParams {
  rawWorktimes: readonly unknown[];
  prevStartMs: number;
  rangeStartMs: number;
  rangeEndMs: number;
  centerIndex: number | undefined;
}

function updateCenterDaySpan(
  centerDaySpan: Map<string, CenterDaySpan>,
  centerDayKey: string,
  fromMs: number,
  toMs: number,
): void {
  const existing = centerDaySpan.get(centerDayKey);
  if (!existing) {
    centerDaySpan.set(centerDayKey, { min: fromMs, max: toMs });
    return;
  }
  if (fromMs < existing.min) existing.min = fromMs;
  if (toMs > existing.max) existing.max = toMs;
}

function addMapNumber(map: Map<number, number>, key: number, delta: number): void {
  map.set(key, (map.get(key) ?? 0) + delta);
}

function addWorkerPendingDate(
  workerPendingDates: Map<number, Set<string>>,
  workerIndex: number,
  dateStr: string,
): void {
  let dates = workerPendingDates.get(workerIndex);
  if (!dates) {
    dates = new Set<string>();
    workerPendingDates.set(workerIndex, dates);
  }
  dates.add(dateStr);
}

function recordCurrentWorktime(
  agg: WorktimeAggregation,
  worktime: WorktimeDoc,
  dateStr: string,
  hours: number,
): void {
  const centerDayKey = `${worktime.centerIndex}:${dateStr}`;
  if (worktime.status === "pending") {
    addWorkerPendingDate(agg.workerPendingDates, worktime.workerIndex, dateStr);
    addMapNumber(agg.workerPendingHours, worktime.workerIndex, hours);
    addMapNumber(agg.centerPendingHours, worktime.centerIndex, hours);
    updateCenterDaySpan(agg.centerDaySpan, centerDayKey, worktime.from, worktime.to);
    return;
  }
  if (worktime.status !== "worked") return;

  addMapNumber(agg.workerWorkedHours, worktime.workerIndex, hours);
  const dayKey = `${worktime.workerIndex}:${dateStr}`;
  agg.workerDayWorkedHours.set(dayKey, (agg.workerDayWorkedHours.get(dayKey) ?? 0) + hours);
  addMapNumber(agg.centerWorkerHours, worktime.centerIndex, hours);
  updateCenterDaySpan(agg.centerDaySpan, centerDayKey, worktime.from, worktime.to);
}

export function aggregateWorktimes(params: AggregateWorktimesParams): WorktimeAggregation {
  const agg: WorktimeAggregation = {
    workerWorkedHours: new Map<number, number>(),
    workerPendingHours: new Map<number, number>(),
    workerDayWorkedHours: new Map<string, number>(),
    workerPendingDates: new Map<number, Set<string>>(),
    worktimeCenterByWorkerDate: new Map<string, number>(),
    centerWorkerHours: new Map<number, number>(),
    centerPendingHours: new Map<number, number>(),
    centerDaySpan: new Map<string, CenterDaySpan>(),
    prevWorkedHours: 0,
    prevPendingHours: 0,
  };

  for (const wt of parseValidDocs(params.rawWorktimes, worktimeDocSchema)) {
    if (wt.from < params.prevStartMs || wt.from > params.rangeEndMs) continue;
    if (params.centerIndex !== undefined && wt.centerIndex !== params.centerIndex) continue;

    const hours = getWorktimeDurationHours(wt);
    const dateStr = getAdminMadridParts(wt.from).dateStr;
    if (wt.status === "worked" || wt.status === "pending") {
      agg.worktimeCenterByWorkerDate.set(`${wt.workerIndex}:${dateStr}`, wt.centerIndex);
    }

    if (wt.from < params.rangeStartMs) {
      if (wt.status === "worked") agg.prevWorkedHours += hours;
      else if (wt.status === "pending") agg.prevPendingHours += hours;
      continue;
    }

    recordCurrentWorktime(agg, wt, dateStr, hours);
  }

  return agg;
}

export interface BookingAggregation {
  workerBookedHours: Map<number, number>;
  workerRawBookedHours: Map<number, number>;
  workerAppointments: Map<number, number>;
  workerClients: Map<number, Set<string>>;
  allUniqueClients: Set<string>;
  centerBookedHours: Map<number, number>;
  centerAppointments: Map<number, number>;
  totalBookedHours: number;
  totalRawBookedHours: number;
  totalAppointments: number;
  prevBookedHours: number;
  prevAppointmentsCount: number;
}

interface AggregateBookingsParams {
  rawBookings: readonly unknown[];
  prevStartMs: number;
  rangeStartMs: number;
  effectiveBookingEndMs: number;
  centerIndex: number | undefined;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  workerIndexById: ReadonlyMap<string, number>;
  worktimeCenterByWorkerDate: ReadonlyMap<string, number>;
  resolveCenter: ResolveWorkerCenterForDate;
}

interface BookingIntervalAccumulator {
  workerBookingIntervals: Map<number, Array<[number, number]>>;
  prevWorkerBookingIntervals: Map<number, Array<[number, number]>>;
  centerWorkerBookingIntervals: Map<string, Array<[number, number]>>;
  workerRawBookedHours: Map<number, number>;
  workerAppointments: Map<number, number>;
  workerClients: Map<number, Set<string>>;
  allUniqueClients: Set<string>;
  centerAppointments: Map<number, number>;
  totalAppointments: number;
  totalRawBookedHours: number;
  prevAppointmentsCount: number;
}

function pushInterval<K>(
  map: Map<K, Array<[number, number]>>,
  key: K,
  interval: [number, number],
): void {
  const list = map.get(key) ?? [];
  list.push(interval);
  map.set(key, list);
}

function recordBookingClient(
  acc: BookingIntervalAccumulator,
  workerIndex: number,
  booking: BookingDoc,
): void {
  const clientKey = booking.clientId || booking.email || booking._id;
  if (!clientKey) return;
  acc.allUniqueClients.add(clientKey);
  let clients = acc.workerClients.get(workerIndex);
  if (!clients) {
    clients = new Set<string>();
    acc.workerClients.set(workerIndex, clients);
  }
  clients.add(clientKey);
}

function recordCurrentBooking(params: {
  acc: BookingIntervalAccumulator;
  booking: BookingDoc;
  workerIndex: number;
  resolvedCenterIdx: number | undefined;
  hours: number;
  endMs: number;
}): void {
  const { acc, booking, workerIndex, resolvedCenterIdx, hours, endMs } = params;
  acc.totalAppointments += 1;
  acc.totalRawBookedHours += hours;
  addMapNumber(acc.workerRawBookedHours, workerIndex, hours);
  pushInterval(acc.workerBookingIntervals, workerIndex, [booking.start, endMs]);
  addMapNumber(acc.workerAppointments, workerIndex, 1);
  recordBookingClient(acc, workerIndex, booking);

  if (resolvedCenterIdx !== undefined) {
    pushInterval(acc.centerWorkerBookingIntervals, `${resolvedCenterIdx}:${workerIndex}`, [
      booking.start,
      endMs,
    ]);
    addMapNumber(acc.centerAppointments, resolvedCenterIdx, 1);
  }
}

function resolveEligibleBooking(
  booking: BookingDoc,
  params: AggregateBookingsParams,
): {
  workerIndex: number;
  resolvedCenterIdx: number | undefined;
  hours: number;
  endMs: number;
} | null {
  if (booking.start < params.prevStartMs || booking.start > params.effectiveBookingEndMs)
    return null;
  if (!isClientAppointment(booking)) return null;

  const workerIndex = params.workerIndexById.get(booking.workerId);
  if (workerIndex === undefined || params.workerByIndex.get(workerIndex)?.isWaitingList)
    return null;

  const hours = getBookingDurationHours(booking);
  if (hours <= 0) return null;

  const parts = getAdminMadridParts(booking.start);
  const resolvedCenterIdx =
    params.worktimeCenterByWorkerDate.get(`${workerIndex}:${parts.dateStr}`) ??
    params.resolveCenter(parts.dateStr, parts.dayOfWeek, booking.start, workerIndex);
  if (params.centerIndex !== undefined && resolvedCenterIdx !== params.centerIndex) return null;

  const endMs = booking.end > booking.start ? booking.end : booking.start + hours * 3_600_000;
  return { workerIndex, resolvedCenterIdx, hours, endMs };
}

function finalizeMergedBookingHours(acc: BookingIntervalAccumulator): BookingAggregation {
  const workerBookedHours = new Map<number, number>();
  let totalBookedHours = 0;
  for (const [wIdx, intervals] of acc.workerBookingIntervals.entries()) {
    const merged = sumMergedIntervalHours(intervals);
    workerBookedHours.set(wIdx, merged);
    totalBookedHours += merged;
  }

  let prevBookedHours = 0;
  for (const intervals of acc.prevWorkerBookingIntervals.values()) {
    prevBookedHours += sumMergedIntervalHours(intervals);
  }

  const centerBookedHours = new Map<number, number>();
  for (const [cwKey, intervals] of acc.centerWorkerBookingIntervals.entries()) {
    const cIdx = Number(cwKey.split(":")[0]);
    addMapNumber(centerBookedHours, cIdx, sumMergedIntervalHours(intervals));
  }

  return {
    workerBookedHours,
    workerRawBookedHours: acc.workerRawBookedHours,
    workerAppointments: acc.workerAppointments,
    workerClients: acc.workerClients,
    allUniqueClients: acc.allUniqueClients,
    centerBookedHours,
    centerAppointments: acc.centerAppointments,
    totalBookedHours,
    totalRawBookedHours: acc.totalRawBookedHours,
    totalAppointments: acc.totalAppointments,
    prevBookedHours,
    prevAppointmentsCount: acc.prevAppointmentsCount,
  };
}

export function aggregateBookings(params: AggregateBookingsParams): BookingAggregation {
  const acc: BookingIntervalAccumulator = {
    workerBookingIntervals: new Map<number, Array<[number, number]>>(),
    prevWorkerBookingIntervals: new Map<number, Array<[number, number]>>(),
    centerWorkerBookingIntervals: new Map<string, Array<[number, number]>>(),
    workerRawBookedHours: new Map<number, number>(),
    workerAppointments: new Map<number, number>(),
    workerClients: new Map<number, Set<string>>(),
    allUniqueClients: new Set<string>(),
    centerAppointments: new Map<number, number>(),
    totalAppointments: 0,
    totalRawBookedHours: 0,
    prevAppointmentsCount: 0,
  };

  for (const booking of parseValidDocs(params.rawBookings, bookingDocSchema)) {
    const eligible = resolveEligibleBooking(booking, params);
    if (!eligible) continue;

    if (booking.start < params.rangeStartMs) {
      pushInterval(acc.prevWorkerBookingIntervals, eligible.workerIndex, [
        booking.start,
        eligible.endMs,
      ]);
      acc.prevAppointmentsCount += 1;
      continue;
    }

    recordCurrentBooking({ acc, booking, ...eligible });
  }

  return finalizeMergedBookingHours(acc);
}

export interface CashRevenueAggregation {
  centerRevenue: Map<number, number>;
  totalRevenueEur: number;
  prevRevenueEur: number;
}

interface AggregateCashRevenueParams {
  rawCash: readonly unknown[];
  prevStartMs: number;
  rangeStartMs: number;
  rangeEndMs: number;
  centerIndex: number | undefined;
  centerIndexById: ReadonlyMap<string, number>;
}

export function aggregateCashRevenue(params: AggregateCashRevenueParams): CashRevenueAggregation {
  const centerRevenue = new Map<number, number>();
  let totalRevenueEur = 0;
  let prevRevenueEur = 0;

  for (const doc of parseValidDocs(params.rawCash, cashDocSchema)) {
    if (doc.date < params.prevStartMs || doc.date > params.rangeEndMs) continue;
    if (doc.amount <= 0) continue;

    const cIdx = params.centerIndexById.get(doc.user);
    if (cIdx === undefined) continue;
    if (params.centerIndex !== undefined && cIdx !== params.centerIndex) continue;

    if (doc.date < params.rangeStartMs) {
      prevRevenueEur += doc.amount;
      continue;
    }

    totalRevenueEur += doc.amount;
    addMapNumber(centerRevenue, cIdx, doc.amount);
  }

  return { centerRevenue, totalRevenueEur, prevRevenueEur };
}
