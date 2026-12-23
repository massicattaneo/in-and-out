import type { CalendarDoc, CenterDoc } from "@in-and-out/domain";
import {
  getMadridDateParts,
  getMadridDayRange,
  madridLocalToUtcMs,
} from "../../repositories/booking.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface ReminderWorker {
  id: string;
  index: number;
  isWaitingList: boolean;
}

export interface ResolveBookingCenterParams {
  centers: readonly CenterDoc[];
  calendars: readonly CalendarDoc[];
  worker: ReminderWorker | undefined;
  bookingLabel: string;
  dateStr: string;
}

function getStartOfMadridWeekMs(timestampMs: number): number {
  const parts = getMadridDateParts(timestampMs);
  const dayMidnightMs = madridLocalToUtcMs(parts.dateStr, 0);
  return dayMidnightMs - parts.dayOfWeek * DAY_MS;
}

function selectActiveCalendar(
  calendars: readonly CalendarDoc[],
  dayMidMs: number,
): CalendarDoc | undefined {
  const matching = calendars
    .filter((cal) => cal.from <= dayMidMs && cal.to >= dayMidMs)
    .sort((a, b) => b.from - a.from);
  return matching[0] ?? [...calendars].sort((a, b) => b.from - a.from)[0];
}

/** Resolves the centerIndex where `workerIndex` is scheduled on `dateStr` (accounting for calendar exceptions). */
function resolveWorkerCenterIndexForDay(
  calendars: readonly CalendarDoc[],
  workerIndex: number,
  dateStr: string,
): number | null {
  if (calendars.length === 0) return null;

  const dayMidMs = madridLocalToUtcMs(dateStr, 12);
  const cal = selectActiveCalendar(calendars, dayMidMs);
  if (!cal || cal.weeks.length === 0) return null;

  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const exception = cal.exceptions.find(
    (ex) =>
      ex.workerIndex === workerIndex && ex.timestamp >= dayStartMs && ex.timestamp <= dayEndMs,
  );
  if (exception) {
    return exception.centerIndex;
  }

  const targetParts = getMadridDateParts(dayMidMs);
  const calStartWeekMs = getStartOfMadridWeekMs(cal.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weeksDiff = Math.max(0, Math.round((targetWeekMs - calStartWeekMs) / WEEK_MS));
  const week = cal.weeks[weeksDiff % cal.weeks.length];
  const daySlots = week?.days[targetParts.dayOfWeek] ?? [];
  const slot = daySlots.find((s) => s.workerIndex === workerIndex);
  return slot ? slot.centerIndex : null;
}

function findCenterByLabel(
  centers: readonly CenterDoc[],
  bookingLabel: string,
): CenterDoc | undefined {
  const normalizedLabel = bookingLabel.trim().toLowerCase();
  if (!normalizedLabel) return undefined;

  return centers.find(
    (c) =>
      c.label.trim().toLowerCase() === normalizedLabel ||
      c.id.trim().toLowerCase() === normalizedLabel,
  );
}

export function resolveBookingCenter(params: ResolveBookingCenterParams): CenterDoc | undefined {
  const { centers, calendars, worker, bookingLabel, dateStr } = params;

  if (worker) {
    const centerIndex = resolveWorkerCenterIndexForDay(calendars, worker.index, dateStr);
    if (centerIndex !== null) {
      const byIndex = centers.find((c) => c.index === centerIndex);
      if (byIndex) return byIndex;
    }
  }

  return findCenterByLabel(centers, bookingLabel) ?? centers[0];
}
