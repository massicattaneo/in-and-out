import {
  toMadridClosureDateSpan,
  type CalendarDoc,
  type ClosureDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import { resolveDayCalendarSlots } from "../booking.js";
import { enumerateDateRange } from "./calendarSchedule.js";

export interface RangeClosureMaps {
  workerOffDays: Set<string>;
  workerSickDays: Map<number, Set<string>>;
  centerClosedDays: Set<string>;
}

function addWorkerSickDay(
  workerSickDays: Map<number, Set<string>>,
  workerIndex: number,
  dateStr: string,
): void {
  let dates = workerSickDays.get(workerIndex);
  if (!dates) {
    dates = new Set<string>();
    workerSickDays.set(workerIndex, dates);
  }
  dates.add(dateStr);
}

function recordWorkerClosureDates(params: {
  closure: ClosureDoc;
  coveredDates: readonly string[];
  maps: RangeClosureMaps;
}): void {
  const { closure, coveredDates, maps } = params;
  if (closure.workerIndex === undefined) return;
  for (const dateStr of coveredDates) {
    maps.workerOffDays.add(`${closure.workerIndex}:${dateStr}`);
    if (closure.type === "exception") {
      addWorkerSickDay(maps.workerSickDays, closure.workerIndex, dateStr);
    }
  }
}

function recordCenterClosureDates(
  centerClosedDays: Set<string>,
  centerIndex: number | undefined,
  coveredDates: readonly string[],
): void {
  if (centerIndex === undefined) return;
  for (const dateStr of coveredDates) {
    centerClosedDays.add(`${centerIndex}:${dateStr}`);
  }
}

export function collectRangeClosures(
  closures: readonly ClosureDoc[],
  fromDate: string,
  toDate: string,
): RangeClosureMaps {
  const maps: RangeClosureMaps = {
    workerOffDays: new Set<string>(),
    workerSickDays: new Map<number, Set<string>>(),
    centerClosedDays: new Set<string>(),
  };

  for (const closure of closures) {
    const { fromDate: cFrom, toDate: cTo } = toMadridClosureDateSpan(closure.from, closure.to);
    if (cTo < fromDate || cFrom > toDate) continue;

    const clampedFrom = cFrom < fromDate ? fromDate : cFrom;
    const clampedTo = cTo > toDate ? toDate : cTo;
    const coveredDates = enumerateDateRange(clampedFrom, clampedTo);

    if (
      (closure.type === "holiday" && closure.status === "accepted") ||
      closure.type === "exception"
    ) {
      recordWorkerClosureDates({ closure, coveredDates, maps });
    } else if (closure.type === "bankHoliday" || closure.type === "closure") {
      recordCenterClosureDates(maps.centerClosedDays, closure.centerIndex, coveredDates);
    }
  }

  return maps;
}

interface ComputePlannedHoursParams {
  calendars: readonly CalendarDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  closures: RangeClosureMaps;
  fromDate: string;
  effectivePlannedToDate: string;
  centerIndex: number | undefined;
}

function accumulateDayPlannedHours(params: {
  dateStr: string;
  calendars: readonly CalendarDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  closures: RangeClosureMaps;
  centerIndex: number | undefined;
  plannedHoursByWorker: Map<number, number>;
}): void {
  const { dateStr, calendars, workerByIndex, closures, centerIndex, plannedHoursByWorker } = params;
  const slots = resolveDayCalendarSlots(calendars, dateStr);
  const workerDayHours = new Map<number, number>();

  for (const slot of slots) {
    if (centerIndex !== undefined && slot.centerIndex !== centerIndex) continue;
    if (closures.workerOffDays.has(`${slot.workerIndex}:${dateStr}`)) continue;
    if (closures.centerClosedDays.has(`${slot.centerIndex}:${dateStr}`)) continue;
    const duration = Math.max(0, slot.to - slot.from);
    workerDayHours.set(slot.workerIndex, (workerDayHours.get(slot.workerIndex) ?? 0) + duration);
  }

  for (const [wIdx, rawDayH] of workerDayHours.entries()) {
    const worker = workerByIndex.get(wIdx);
    const breakDeduction = rawDayH >= 6 && worker ? worker.breakTimeDuration : 0;
    const netHours = Math.max(0, rawDayH - breakDeduction);
    plannedHoursByWorker.set(wIdx, (plannedHoursByWorker.get(wIdx) ?? 0) + netHours);
  }
}

export function computePlannedHoursByWorker(
  params: ComputePlannedHoursParams,
): Map<number, number> {
  const plannedHoursByWorker = new Map<number, number>();
  if (params.effectivePlannedToDate < params.fromDate) return plannedHoursByWorker;

  const currentDates = enumerateDateRange(params.fromDate, params.effectivePlannedToDate);
  for (const dateStr of currentDates) {
    accumulateDayPlannedHours({
      dateStr,
      calendars: params.calendars,
      workerByIndex: params.workerByIndex,
      closures: params.closures,
      centerIndex: params.centerIndex,
      plannedHoursByWorker,
    });
  }
  return plannedHoursByWorker;
}

export interface OvertimeMetrics {
  workerOvertimeDays: Map<number, number>;
  workerOvertimeHours: Map<number, number>;
  totalOvertimeDays: number;
}

export function computeWorkerOvertime(
  workerDayWorkedHours: ReadonlyMap<string, number>,
): OvertimeMetrics {
  const workerOvertimeDays = new Map<number, number>();
  const workerOvertimeHours = new Map<number, number>();
  let totalOvertimeDays = 0;

  for (const [key, dayHours] of workerDayWorkedHours.entries()) {
    if (dayHours <= 8) continue;
    const wIdx = Number(key.split(":")[0]);
    workerOvertimeDays.set(wIdx, (workerOvertimeDays.get(wIdx) ?? 0) + 1);
    workerOvertimeHours.set(wIdx, (workerOvertimeHours.get(wIdx) ?? 0) + (dayHours - 8));
    totalOvertimeDays += 1;
  }

  return { workerOvertimeDays, workerOvertimeHours, totalOvertimeDays };
}
