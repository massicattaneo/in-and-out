import {
  addDaysToDateStr,
  bookingDocSchema,
  calendarDocSchema,
  cashDocSchema,
  centerDocSchema,
  closureDocSchema,
  computeWorkerHolidayBalance,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
  workerDocSchema,
  workerHolidayDocSchema,
  worktimeDocSchema,
  type AdminHolidaySummaryInput,
  type AdminHolidaySummaryOutput,
  type AdminHourBookEntry,
  type AdminHourBookInput,
  type AdminHourBookOutput,
  type AdminHourBookWorker,
  type AdminWorkerHolidaySummaryItem,
  type AdminWorktimeCenterOption,
  type AdminWorktimeCenterPerformance,
  type AdminWorktimeSummaryInput,
  type AdminWorktimeSummaryOutput,
  type AdminWorktimeWorkerContribution,
  type BookingDoc,
  type CalendarDoc,
  type CenterDoc,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorkerHolidayLedgerEntry,
  type WorktimeDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ensureWorkerHolidaysIndexes } from "./adminWorkerHolidays.js";
import { resolveDayCalendarSlots } from "./booking.js";

function createCalendarCenterResolver(
  calendars: readonly CalendarDoc[],
): ResolveWorkerCenterForDate {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr, _dayOfWeek, _dayMiddayMs, workerIndex) => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

export async function getAdminHolidaySummary(
  db: Db,
  input: AdminHolidaySummaryInput,
  nowMs = Date.now(),
): Promise<AdminHolidaySummaryOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = input.asOfDate ?? getAdminMadridParts(nowMs).dateStr;

  const [rawWorkers, rawEntries, rawClosures, rawCalendars] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workerHolidays").find({ year: input.year }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);

  const ledgerEntries: WorkerHolidayLedgerEntry[] = [];
  for (const raw of rawEntries) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    ledgerEntries.push({
      id: parsed.data._id,
      workerIndex: parsed.data.workerIndex,
      year: parsed.data.year,
      days: parsed.data.days,
      category: parsed.data.category,
      description: parsed.data.description,
      expiresAt: parsed.data.expiresAt ?? null,
      created: parsed.data.created,
    });
  }

  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }
  const bankHolidays = closures.filter((c) => c.type === "bankHoliday");
  const holidayClosures = closures.filter((c) => c.type === "holiday");

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenter = createCalendarCenterResolver(calendars);

  const workers: AdminWorkerHolidaySummaryItem[] = [];
  let hasLegacyPositive = false;

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const worker = parsed.data;
    if (worker.deleted || worker.isWaitingList) continue;

    if (typeof worker.totalHolidays === "number" && worker.totalHolidays > 0) {
      hasLegacyPositive = true;
    }

    const balance = computeWorkerHolidayBalance({
      entries: ledgerEntries,
      holidays: holidayClosures,
      bankHolidays,
      workerIndex: worker.index,
      year: input.year,
      asOfDate,
      resolveWorkerCenterForDate: resolveCenter,
    });

    workers.push({
      workerId: worker.id,
      workerIndex: worker.index,
      workerLabel: worker.label,
      workerFullName: worker.fullName,
      ...balance,
    });
  }

  workers.sort((a, b) => a.workerIndex - b.workerIndex);

  return {
    year: input.year,
    asOfDate,
    hasLegacyImportCandidates: ledgerEntries.length === 0 && hasLegacyPositive,
    workers,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

function enumerateDateRange(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  let cursor = fromDate;
  let guard = 0;
  while (cursor <= toDate && guard < 400) {
    guard += 1;
    dates.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
  }
  return dates;
}

function getWorktimeDurationHours(wt: WorktimeDoc): number {
  if (wt.to <= wt.from) return 0;
  return (wt.to - wt.from) / 3_600_000;
}

function getBookingDurationHours(b: BookingDoc): number {
  if (b.end > b.start) return (b.end - b.start) / 3_600_000;
  if (b.duration > 0) return b.duration / 60;
  return 0;
}

/** Merges overlapping `[start, end]` intervals and returns total covered hours. */
function sumMergedIntervalHours(intervals: Array<[number, number]>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let [curStart, curEnd] = sorted[0]!;
  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i]!;
    if (start <= curEnd) {
      if (end > curEnd) curEnd = end;
    } else {
      totalMs += Math.max(0, curEnd - curStart);
      curStart = start;
      curEnd = end;
    }
  }
  totalMs += Math.max(0, curEnd - curStart);
  return totalMs / 3_600_000;
}

/** Filters out non-client calendar blocks (e.g. manual breaks with no treatments and no client). */
function isClientAppointment(b: BookingDoc): boolean {
  if (b.treatments.length > 0) return true;
  if (b.clientId && b.clientId.trim().length > 0) return true;
  if (b.email && b.email.trim().length > 0) return true;
  return false;
}

interface PeriodTotals {
  workedHours: number;
  bookedHours: number;
  revenueEur: number;
  appointmentsCount: number;
}

export async function getAdminWorktimeSummary(
  db: Db,
  input: AdminWorktimeSummaryInput,
  nowMs = Date.now(),
): Promise<AdminWorktimeSummaryOutput> {
  const todayStr = getAdminMadridParts(nowMs).dateStr;
  const spanDays = Math.max(1, diffCalendarDays(input.fromDate, input.toDate) + 1);
  const previousToDate = addDaysToDateStr(input.fromDate, -1);
  const previousFromDate = addDaysToDateStr(previousToDate, -(spanDays - 1));

  const prevStartMs = getMadridDateStartEndMs(previousFromDate).startMs;
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;
  // Cap realized bookings & planned hours at "now / today" so mid-month/mid-year views don't count future days.
  const effectiveBookingEndMs = Math.min(rangeEndMs, nowMs);
  const effectivePlannedToDate = input.toDate > todayStr ? todayStr : input.toDate;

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

  const workers: WorkerDoc[] = [];
  const workerByIndex = new Map<number, WorkerDoc>();
  const workerIndexById = new Map<string, number>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const w = parsed.data;
    workers.push(w);
    workerByIndex.set(w.index, w);
    workerIndexById.set(w.id, w.index);
    workerIndexById.set(String(w.index), w.index);
  }

  const centers: CenterDoc[] = [];
  const centerByIndex = new Map<number, CenterDoc>();
  const centerIndexById = new Map<string, number>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const c = parsed.data;
    centers.push(c);
    centerByIndex.set(c.index, c);
    centerIndexById.set(c.id, c.index);
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenter = createCalendarCenterResolver(calendars);

  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }

  // Filter closures overlapping current range
  const workerOffDays = new Set<string>(); // `${workerIndex}:${dateStr}`
  const workerSickDays = new Map<number, Set<string>>();
  const centerClosedDays = new Set<string>(); // `${centerIndex}:${dateStr}`
  for (const c of closures) {
    const { fromDate: cFrom, toDate: cTo } = toMadridClosureDateSpan(c.from, c.to);
    if (cTo < input.fromDate || cFrom > input.toDate) continue;
    const clampedFrom = cFrom < input.fromDate ? input.fromDate : cFrom;
    const clampedTo = cTo > input.toDate ? input.toDate : cTo;
    const coveredDates = enumerateDateRange(clampedFrom, clampedTo);
    if ((c.type === "holiday" && c.status === "accepted") || c.type === "exception") {
      if (c.workerIndex !== undefined) {
        for (const d of coveredDates) {
          workerOffDays.add(`${c.workerIndex}:${d}`);
          if (c.type === "exception") {
            let set = workerSickDays.get(c.workerIndex);
            if (!set) {
              set = new Set<string>();
              workerSickDays.set(c.workerIndex, set);
            }
            set.add(d);
          }
        }
      }
    } else if (c.type === "bankHoliday" || c.type === "closure") {
      if (c.centerIndex !== undefined) {
        for (const d of coveredDates) {
          centerClosedDays.add(`${c.centerIndex}:${d}`);
        }
      }
    }
  }

  // Planned hours per worker in current range up to today (from calendars)
  const plannedHoursByWorker = new Map<number, number>();
  const currentDates =
    effectivePlannedToDate >= input.fromDate
      ? enumerateDateRange(input.fromDate, effectivePlannedToDate)
      : [];
  for (const dateStr of currentDates) {
    const slots = resolveDayCalendarSlots(calendars, dateStr);
    const workerDayHours = new Map<number, number>();
    for (const slot of slots) {
      if (input.centerIndex !== undefined && slot.centerIndex !== input.centerIndex) continue;
      if (workerOffDays.has(`${slot.workerIndex}:${dateStr}`)) continue;
      if (centerClosedDays.has(`${slot.centerIndex}:${dateStr}`)) continue;
      const dur = Math.max(0, slot.to - slot.from);
      workerDayHours.set(slot.workerIndex, (workerDayHours.get(slot.workerIndex) ?? 0) + dur);
    }
    for (const [wIdx, rawDayH] of workerDayHours.entries()) {
      const worker = workerByIndex.get(wIdx);
      const breakDeduction = rawDayH >= 6 && worker ? worker.breakTimeDuration : 0;
      const netH = Math.max(0, rawDayH - breakDeduction);
      plannedHoursByWorker.set(wIdx, (plannedHoursByWorker.get(wIdx) ?? 0) + netH);
    }
  }

  // Worktime aggregation (current + previous)
  const workerWorkedHours = new Map<number, number>();
  const workerPendingHours = new Map<number, number>();
  const workerDayWorkedHours = new Map<string, number>(); // `${workerIndex}:${dateStr}`
  const workerPendingDates = new Map<number, Set<string>>();
  const worktimeCenterByWorkerDate = new Map<string, number>();
  const centerWorkerHours = new Map<number, number>();
  const centerPendingHours = new Map<number, number>();
  const centerDaySpan = new Map<string, { min: number; max: number }>(); // `${centerIndex}:${dateStr}`

  const prevTotals: PeriodTotals = {
    workedHours: 0,
    bookedHours: 0,
    revenueEur: 0,
    appointmentsCount: 0,
  };
  let prevPendingHours = 0;

  for (const raw of rawWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const wt = parsed.data;
    if (wt.from < prevStartMs || wt.from > rangeEndMs) continue;
    if (input.centerIndex !== undefined && wt.centerIndex !== input.centerIndex) continue;

    const hours = getWorktimeDurationHours(wt);
    const isCurrent = wt.from >= rangeStartMs;
    const dateStr = getAdminMadridParts(wt.from).dateStr;
    if (wt.status === "worked" || wt.status === "pending") {
      worktimeCenterByWorkerDate.set(`${wt.workerIndex}:${dateStr}`, wt.centerIndex);
    }

    if (!isCurrent) {
      if (wt.status === "worked") {
        prevTotals.workedHours += hours;
      } else if (wt.status === "pending") {
        prevPendingHours += hours;
      }
      continue;
    }

    if (wt.status === "pending") {
      let set = workerPendingDates.get(wt.workerIndex);
      if (!set) {
        set = new Set<string>();
        workerPendingDates.set(wt.workerIndex, set);
      }
      set.add(dateStr);
      workerPendingHours.set(wt.workerIndex, (workerPendingHours.get(wt.workerIndex) ?? 0) + hours);
      centerPendingHours.set(wt.centerIndex, (centerPendingHours.get(wt.centerIndex) ?? 0) + hours);
      const centerDayKey = `${wt.centerIndex}:${dateStr}`;
      const existingSpan = centerDaySpan.get(centerDayKey);
      if (!existingSpan) {
        centerDaySpan.set(centerDayKey, { min: wt.from, max: wt.to });
      } else {
        if (wt.from < existingSpan.min) existingSpan.min = wt.from;
        if (wt.to > existingSpan.max) existingSpan.max = wt.to;
      }
      continue;
    }

    if (wt.status !== "worked") continue;

    workerWorkedHours.set(wt.workerIndex, (workerWorkedHours.get(wt.workerIndex) ?? 0) + hours);
    const dayKey = `${wt.workerIndex}:${dateStr}`;
    workerDayWorkedHours.set(dayKey, (workerDayWorkedHours.get(dayKey) ?? 0) + hours);
    centerWorkerHours.set(wt.centerIndex, (centerWorkerHours.get(wt.centerIndex) ?? 0) + hours);

    const centerDayKey = `${wt.centerIndex}:${dateStr}`;
    const existingSpan = centerDaySpan.get(centerDayKey);
    if (!existingSpan) {
      centerDaySpan.set(centerDayKey, { min: wt.from, max: wt.to });
    } else {
      if (wt.from < existingSpan.min) existingSpan.min = wt.from;
      if (wt.to > existingSpan.max) existingSpan.max = wt.to;
    }
  }

  // Bookings aggregation (current + previous), merging overlapping intervals per worker
  const workerBookingIntervals = new Map<number, Array<[number, number]>>();
  const prevWorkerBookingIntervals = new Map<number, Array<[number, number]>>();
  const workerRawBookedHours = new Map<number, number>();
  const workerAppointments = new Map<number, number>();
  const workerClients = new Map<number, Set<string>>();
  const allUniqueClients = new Set<string>();
  const centerWorkerBookingIntervals = new Map<string, Array<[number, number]>>(); // `${centerIndex}:${workerIndex}`
  const centerAppointments = new Map<number, number>();
  let totalAppointments = 0;
  let totalRawBookedHours = 0;

  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const booking = parsed.data;
    if (booking.start < prevStartMs || booking.start > effectiveBookingEndMs) continue;
    if (!isClientAppointment(booking)) continue;

    const wIdx = workerIndexById.get(booking.workerId);
    if (wIdx === undefined) continue;
    const worker = workerByIndex.get(wIdx);
    if (worker?.isWaitingList) continue;

    const hours = getBookingDurationHours(booking);
    if (hours <= 0) continue;
    const endMs = booking.end > booking.start ? booking.end : booking.start + hours * 3_600_000;

    const parts = getAdminMadridParts(booking.start);
    const resolvedCenterIdx =
      worktimeCenterByWorkerDate.get(`${wIdx}:${parts.dateStr}`) ??
      resolveCenter(parts.dateStr, parts.dayOfWeek, booking.start, wIdx);

    if (input.centerIndex !== undefined && resolvedCenterIdx !== input.centerIndex) continue;

    if (booking.start < rangeStartMs) {
      const list = prevWorkerBookingIntervals.get(wIdx) ?? [];
      list.push([booking.start, endMs]);
      prevWorkerBookingIntervals.set(wIdx, list);
      prevTotals.appointmentsCount += 1;
      continue;
    }

    totalAppointments += 1;
    totalRawBookedHours += hours;
    workerRawBookedHours.set(wIdx, (workerRawBookedHours.get(wIdx) ?? 0) + hours);
    const wIntervals = workerBookingIntervals.get(wIdx) ?? [];
    wIntervals.push([booking.start, endMs]);
    workerBookingIntervals.set(wIdx, wIntervals);
    workerAppointments.set(wIdx, (workerAppointments.get(wIdx) ?? 0) + 1);

    const clientKey = booking.clientId || booking.email || booking._id;
    if (clientKey) {
      allUniqueClients.add(clientKey);
      let cSet = workerClients.get(wIdx);
      if (!cSet) {
        cSet = new Set<string>();
        workerClients.set(wIdx, cSet);
      }
      cSet.add(clientKey);
    }

    if (resolvedCenterIdx !== undefined) {
      const cwKey = `${resolvedCenterIdx}:${wIdx}`;
      const cwList = centerWorkerBookingIntervals.get(cwKey) ?? [];
      cwList.push([booking.start, endMs]);
      centerWorkerBookingIntervals.set(cwKey, cwList);
      centerAppointments.set(
        resolvedCenterIdx,
        (centerAppointments.get(resolvedCenterIdx) ?? 0) + 1,
      );
    }
  }

  // Compute merged (non-overlapping) cabin hours per worker & center
  const workerBookedHours = new Map<number, number>();
  let totalBookedHours = 0;
  for (const [wIdx, intervals] of workerBookingIntervals.entries()) {
    const merged = sumMergedIntervalHours(intervals);
    workerBookedHours.set(wIdx, merged);
    totalBookedHours += merged;
  }
  for (const intervals of prevWorkerBookingIntervals.values()) {
    prevTotals.bookedHours += sumMergedIntervalHours(intervals);
  }
  const centerBookedHours = new Map<number, number>();
  for (const [cwKey, intervals] of centerWorkerBookingIntervals.entries()) {
    const cIdx = Number(cwKey.split(":")[0]);
    const merged = sumMergedIntervalHours(intervals);
    centerBookedHours.set(cIdx, (centerBookedHours.get(cIdx) ?? 0) + merged);
  }

  // Cash aggregation (positive revenue per center, current + previous)
  const centerRevenue = new Map<number, number>();
  let totalRevenueEur = 0;

  for (const raw of rawCash) {
    const parsed = cashDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const doc = parsed.data;
    if (doc.date < prevStartMs || doc.date > rangeEndMs) continue;
    if (doc.amount <= 0) continue;

    const cIdx = centerIndexById.get(doc.user);
    if (cIdx === undefined) continue;
    if (input.centerIndex !== undefined && cIdx !== input.centerIndex) continue;

    if (doc.date < rangeStartMs) {
      prevTotals.revenueEur += doc.amount;
      continue;
    }

    totalRevenueEur += doc.amount;
    centerRevenue.set(cIdx, (centerRevenue.get(cIdx) ?? 0) + doc.amount);
  }

  // Overtime calculation per worker
  const workerOvertimeDays = new Map<number, number>();
  const workerOvertimeHours = new Map<number, number>();
  let totalOvertimeDays = 0;

  for (const [key, dayHours] of workerDayWorkedHours.entries()) {
    if (dayHours > 8) {
      const wIdx = Number(key.split(":")[0]);
      workerOvertimeDays.set(wIdx, (workerOvertimeDays.get(wIdx) ?? 0) + 1);
      workerOvertimeHours.set(wIdx, (workerOvertimeHours.get(wIdx) ?? 0) + (dayHours - 8));
      totalOvertimeDays += 1;
    }
  }

  // Build worker rows (all active non-waiting-list workers + deleted workers with activity in range)
  const totalWorkedHours = Array.from(workerWorkedHours.values()).reduce((s, h) => s + h, 0);
  const totalPendingHours = Array.from(workerPendingHours.values()).reduce((s, h) => s + h, 0);
  const totalPlannedHours = Array.from(plannedHoursByWorker.values()).reduce((s, h) => s + h, 0);
  let totalPendingDays = 0;
  for (const set of workerPendingDates.values()) totalPendingDays += set.size;

  const workerRows: AdminWorktimeWorkerContribution[] = [];
  for (const w of workers) {
    if (w.isWaitingList) continue;
    const worked = workerWorkedHours.get(w.index) ?? 0;
    const pendingH = workerPendingHours.get(w.index) ?? 0;
    const planned = plannedHoursByWorker.get(w.index) ?? 0;
    const booked = workerBookedHours.get(w.index) ?? 0;
    const rawBooked = workerRawBookedHours.get(w.index) ?? 0;
    const appts = workerAppointments.get(w.index) ?? 0;
    const pending = workerPendingDates.get(w.index)?.size ?? 0;
    const sick = workerSickDays.get(w.index)?.size ?? 0;

    if (w.deleted && worked <= 0 && pendingH <= 0 && appts <= 0 && pending <= 0) continue;

    // Occupancy denominator uses actual shift hours (worked + pending), falling back to planned hours.
    const shiftHoursForOccupancy = worked + pendingH > 0 ? worked + pendingH : planned;
    const occupancyRate =
      shiftHoursForOccupancy > 0
        ? Math.min(100, round1((booked / shiftHoursForOccupancy) * 100))
        : 0;
    const avgAppointmentMinutes = appts > 0 ? Math.round((rawBooked * 60) / appts) : 0;

    workerRows.push({
      workerId: w.id,
      workerIndex: w.index,
      workerLabel: w.label,
      workerFullName: w.fullName,
      deleted: Boolean(w.deleted),
      hours: round2(worked),
      plannedHours: round2(planned),
      hoursDelta: round2(worked - planned),
      percentage: totalWorkedHours > 0 ? round1((worked / totalWorkedHours) * 100) : 0,
      bookedHours: round2(booked),
      occupancyRate,
      appointmentsCount: appts,
      uniqueClientsCount: workerClients.get(w.index)?.size ?? 0,
      avgAppointmentMinutes,
      overtimeDays: workerOvertimeDays.get(w.index) ?? 0,
      overtimeHours: round2(workerOvertimeHours.get(w.index) ?? 0),
      pendingDays: pending,
      sickLeaveDays: sick,
    });
  }

  workerRows.sort((a, b) => {
    if (b.hours !== a.hours) return b.hours - a.hours;
    return a.workerIndex - b.workerIndex;
  });

  // Build center open hours & performance rows
  const centerOpenHours = new Map<number, number>();
  for (const [key, span] of centerDaySpan.entries()) {
    const cIdx = Number(key.split(":")[0]);
    const h = Math.max(0, (span.max - span.min) / 3_600_000);
    centerOpenHours.set(cIdx, (centerOpenHours.get(cIdx) ?? 0) + h);
  }

  const centersList: AdminWorktimeCenterOption[] = centers
    .filter((c) => c.physical)
    .map((c) => ({ id: c.id, index: c.index, label: c.label }));

  const centerRows: AdminWorktimeCenterPerformance[] = [];
  for (const c of centers) {
    if (!c.physical) continue;
    if (input.centerIndex !== undefined && c.index !== input.centerIndex) continue;
    const rev = centerRevenue.get(c.index) ?? 0;
    const openH = centerOpenHours.get(c.index) ?? 0;
    const workerH = centerWorkerHours.get(c.index) ?? 0;
    const pendingH = centerPendingHours.get(c.index) ?? 0;
    const bookedH = centerBookedHours.get(c.index) ?? 0;
    const appts = centerAppointments.get(c.index) ?? 0;

    if (c.closed && rev <= 0 && workerH <= 0 && pendingH <= 0) continue;

    const centerShiftHours = workerH + pendingH;
    centerRows.push({
      centerId: c.id,
      centerIndex: c.index,
      centerLabel: c.label,
      revenueEur: round2(rev),
      openHours: round2(openH),
      workerHours: round2(centerShiftHours),
      bookedHours: round2(bookedH),
      occupancyRate:
        centerShiftHours > 0 ? Math.min(100, round1((bookedH / centerShiftHours) * 100)) : 0,
      eurPerOpenHour: openH > 0 ? round2(rev / openH) : 0,
      eurPerWorkerHour: centerShiftHours > 0 ? round2(rev / centerShiftHours) : 0,
      appointmentsCount: appts,
    });
  }

  // Overall KPIs & deltas vs previous period
  const totalShiftHours =
    totalWorkedHours + totalPendingHours > 0
      ? totalWorkedHours + totalPendingHours
      : totalPlannedHours;
  const occupancyRate =
    totalShiftHours > 0 ? Math.min(100, round1((totalBookedHours / totalShiftHours) * 100)) : 0;

  const prevShiftHours = prevTotals.workedHours + prevPendingHours;
  const prevOccupancyRate =
    prevShiftHours > 0
      ? Math.min(100, round1((prevTotals.bookedHours / prevShiftHours) * 100))
      : null;
  const occupancyDeltaPts =
    prevOccupancyRate !== null ? round1(occupancyRate - prevOccupancyRate) : null;

  const eurPerWorkerHour = totalShiftHours > 0 ? round2(totalRevenueEur / totalShiftHours) : 0;
  const prevEurPerWorkerHour =
    prevShiftHours > 0 ? round2(prevTotals.revenueEur / prevShiftHours) : 0;
  const eurPerWorkerHourDeltaPct = computeDeltaPct(eurPerWorkerHour, prevEurPerWorkerHour);

  const avgAppointmentMinutes =
    totalAppointments > 0 ? Math.round((totalRawBookedHours * 60) / totalAppointments) : 0;

  return {
    fromDate: input.fromDate,
    toDate: input.toDate,
    previousFromDate,
    previousToDate,
    totalWorkerHours: round2(totalWorkedHours),
    kpis: {
      occupancyRate,
      occupancyDeltaPts,
      revenueEur: round2(totalRevenueEur),
      eurPerWorkerHour,
      eurPerWorkerHourDeltaPct,
      totalWorkedHours: round2(totalWorkedHours),
      totalPlannedHours: round2(totalPlannedHours),
      pendingDays: totalPendingDays,
      overtimeDays: totalOvertimeDays,
      totalAppointments,
      uniqueClients: allUniqueClients.size,
      avgAppointmentMinutes,
      appointmentsDeltaPct: computeDeltaPct(totalAppointments, prevTotals.appointmentsCount),
    },
    centersList,
    workers: workerRows,
    centers: centerRows,
  };
}

export async function getAdminHourBook(
  db: Db,
  input: AdminHourBookInput,
): Promise<AdminHourBookOutput> {
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;

  const [rawWorkers, rawCenters, rawWorktimes, rawClosures, rawCalendars] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("worktime")
      .find({ from: { $gte: rangeStartMs, $lte: rangeEndMs } })
      .sort({ from: 1 })
      .toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);

  const workers: WorkerDoc[] = [];
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const w = parsed.data;
    if (w.isWaitingList) continue;
    if (input.workerIndex !== undefined && w.index !== input.workerIndex) continue;
    workers.push(w);
  }

  const centerLabelByIndex = new Map<number, string>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) centerLabelByIndex.set(parsed.data.index, parsed.data.label);
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenter = createCalendarCenterResolver(calendars);

  // Group worktimes by workerIndex -> dateStr
  const worktimesByWorkerDate = new Map<string, WorktimeDoc[]>();
  const workersWithWorktime = new Set<number>();
  for (const raw of rawWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const wt = parsed.data;
    if (wt.from < rangeStartMs || wt.from > rangeEndMs) continue;
    if (wt.status === "not-worked") continue;
    if (input.workerIndex !== undefined && wt.workerIndex !== input.workerIndex) continue;
    if (input.centerIndex !== undefined && wt.centerIndex !== input.centerIndex) continue;

    const dateStr = getAdminMadridParts(wt.from).dateStr;
    const key = `${wt.workerIndex}:${dateStr}`;
    const list = worktimesByWorkerDate.get(key) ?? [];
    list.push(wt);
    worktimesByWorkerDate.set(key, list);
    workersWithWorktime.add(wt.workerIndex);
  }

  // Map closures by workerDate and centerDate
  const workerClosureByDate = new Map<
    string,
    { status: "holiday" | "exception"; description: string }
  >();
  const centerClosureByDate = new Map<
    string,
    { status: "bankHoliday" | "closure"; description: string }
  >();

  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const c = parsed.data;
    const { fromDate: cFrom, toDate: cTo } = toMadridClosureDateSpan(c.from, c.to);
    if (cTo < input.fromDate || cFrom > input.toDate) continue;
    const clampedFrom = cFrom < input.fromDate ? input.fromDate : cFrom;
    const clampedTo = cTo > input.toDate ? input.toDate : cTo;
    const dates = enumerateDateRange(clampedFrom, clampedTo);

    if (c.type === "exception" && c.workerIndex !== undefined) {
      for (const d of dates) {
        workerClosureByDate.set(`${c.workerIndex}:${d}`, {
          status: "exception",
          description: c.description || "Baja",
        });
      }
    } else if (c.type === "holiday" && c.status === "accepted" && c.workerIndex !== undefined) {
      for (const d of dates) {
        if (!workerClosureByDate.has(`${c.workerIndex}:${d}`)) {
          workerClosureByDate.set(`${c.workerIndex}:${d}`, {
            status: "holiday",
            description: c.description || "Vacaciones",
          });
        }
      }
    } else if ((c.type === "bankHoliday" || c.type === "closure") && c.centerIndex !== undefined) {
      for (const d of dates) {
        centerClosureByDate.set(`${c.centerIndex}:${d}`, {
          status: c.type,
          description: c.description || (c.type === "bankHoliday" ? "Festivo" : "Cierre"),
        });
      }
    }
  }

  const allDates = enumerateDateRange(input.fromDate, input.toDate);
  const resultWorkers: AdminHourBookWorker[] = [];

  for (const w of workers) {
    if (w.deleted && !workersWithWorktime.has(w.index)) continue;

    const entries: AdminHourBookEntry[] = [];
    let totalHours = 0;
    let pendingDays = 0;

    for (const dateStr of allDates) {
      const key = `${w.index}:${dateStr}`;
      const dayWorktimes = worktimesByWorkerDate.get(key);

      if (dayWorktimes && dayWorktimes.length > 0) {
        dayWorktimes.sort((a, b) => a.from - b.from);
        const first = dayWorktimes[0]!;
        const last = dayWorktimes[dayWorktimes.length - 1]!;
        const dayHours = round2(
          dayWorktimes.reduce((sum, wt) => sum + getWorktimeDurationHours(wt), 0),
        );
        const hasPending = dayWorktimes.some((wt) => wt.status === "pending");
        const status: AdminHourBookEntry["status"] = hasPending ? "pending" : "worked";
        if (hasPending) pendingDays += 1;
        else totalHours += dayHours;

        entries.push({
          date: dateStr,
          workerIndex: w.index,
          centerIndex: first.centerIndex,
          centerLabel: centerLabelByIndex.get(first.centerIndex) ?? `Centro #${first.centerIndex}`,
          fromLabel: getAdminMadridParts(first.from).timeLabel,
          toLabel: getAdminMadridParts(last.to).timeLabel,
          hours: dayHours,
          status,
          overtime: dayHours > 8,
          note: dayWorktimes.length > 1 ? `${dayWorktimes.length} tramos` : null,
        });
        continue;
      }

      const workerClosure = workerClosureByDate.get(key);
      if (workerClosure) {
        const scheduledCenter = resolveCenter(dateStr, 0, 0, w.index);
        if (input.centerIndex === undefined || scheduledCenter === input.centerIndex) {
          entries.push({
            date: dateStr,
            workerIndex: w.index,
            centerIndex: scheduledCenter ?? null,
            centerLabel:
              scheduledCenter !== undefined
                ? (centerLabelByIndex.get(scheduledCenter) ?? `Centro #${scheduledCenter}`)
                : null,
            fromLabel: null,
            toLabel: null,
            hours: 0,
            status: workerClosure.status,
            overtime: false,
            note: workerClosure.description,
          });
        }
        continue;
      }

      const scheduledCenter = resolveCenter(dateStr, 0, 0, w.index);
      if (scheduledCenter !== undefined) {
        if (input.centerIndex !== undefined && scheduledCenter !== input.centerIndex) continue;
        const centerClosure = centerClosureByDate.get(`${scheduledCenter}:${dateStr}`);
        if (centerClosure) {
          entries.push({
            date: dateStr,
            workerIndex: w.index,
            centerIndex: scheduledCenter,
            centerLabel: centerLabelByIndex.get(scheduledCenter) ?? `Centro #${scheduledCenter}`,
            fromLabel: null,
            toLabel: null,
            hours: 0,
            status: centerClosure.status,
            overtime: false,
            note: centerClosure.description,
          });
        }
      }
    }

    if (entries.length === 0 && input.centerIndex !== undefined) continue;

    resultWorkers.push({
      workerIndex: w.index,
      workerLabel: w.label,
      workerFullName: w.fullName,
      totalHours: round2(totalHours),
      pendingDays,
      entries,
    });
  }

  resultWorkers.sort((a, b) => a.workerIndex - b.workerIndex);

  return {
    fromDate: input.fromDate,
    toDate: input.toDate,
    workers: resultWorkers,
  };
}
