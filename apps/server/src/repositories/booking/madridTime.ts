import type { CalendarDoc } from "@in-and-out/domain";

const MADRID_TIMEZONE = "Europe/Madrid";
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const madridPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MADRID_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface MadridDateParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hours: number;
  minutes: number;
  seconds: number;
  dateStr: string;
  timeLabel: string;
}

export interface DayShiftSlot {
  centerIndex: number;
  workerIndex: number;
  from: number;
  to: number;
}

/** Extracts calendar and wall-clock components in `Europe/Madrid` for a UTC epoch timestamp. */
export function getMadridDateParts(timestampMs: number): MadridDateParts {
  const parts = madridPartsFormatter.formatToParts(new Date(timestampMs));
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      lookup.set(part.type, part.value);
    }
  }

  const year = Number(lookup.get("year") ?? "1970");
  const month = Number(lookup.get("month") ?? "1");
  const day = Number(lookup.get("day") ?? "1");
  const rawHour = Number(lookup.get("hour") ?? "0");
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(lookup.get("minute") ?? "0");
  const seconds = Number(lookup.get("second") ?? "0");
  const weekdayStr = lookup.get("weekday") ?? "Sun";
  const dayOfWeek = WEEKDAY_MAP[weekdayStr] ?? 0;

  return {
    year,
    month,
    day,
    dayOfWeek,
    hours,
    minutes,
    seconds,
    dateStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    timeLabel: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

/** Converts a `YYYY-MM-DD` date and decimal hour in `Europe/Madrid` into a UTC epoch timestamp. */
export function madridLocalToUtcMs(dateStr: string, decimalHour: number): number {
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const wholeHours = Math.floor(decimalHour);
  const remainingMinutes = (decimalHour - wholeHours) * 60;
  const minutes = Math.floor(remainingMinutes);
  const seconds = Math.round((remainingMinutes - minutes) * 60);

  const utcGuess = Date.UTC(year, month - 1, day, wholeHours, minutes, seconds, 0);

  const computeOffset = (utcMs: number) => {
    const p = getMadridDateParts(utcMs);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds, 0);
    return localAsUtc - utcMs;
  };

  const firstPass = utcGuess - computeOffset(utcGuess);
  const secondPass = utcGuess - computeOffset(firstPass);
  return secondPass;
}

/** Returns start (00:00:00) and end (23:59:59.999) UTC epoch bounds for a Madrid calendar date. */
export function getMadridDayRange(dateStr: string): { dayStartMs: number; dayEndMs: number } {
  const dayStartMs = madridLocalToUtcMs(dateStr, 0);
  const [y, m, d] = dateStr.split("-").map(Number);
  const nextDayUtc = new Date(Date.UTC(y!, m! - 1, d! + 1, 0, 0, 0));
  const nextDateStr = `${nextDayUtc.getUTCFullYear()}-${String(nextDayUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(nextDayUtc.getUTCDate()).padStart(2, "0")}`;
  const dayEndMs = madridLocalToUtcMs(nextDateStr, 0) - 1;
  return { dayStartMs, dayEndMs };
}

/** Checks whether two half-open intervals `[aStart, aEnd)` and `[bStart, bEnd)` overlap. */
export function dateRangeOverlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  if (aStart <= bStart && bStart < aEnd) return true;
  if (aStart < bEnd && bEnd <= aEnd) return true;
  if (bStart < aStart && aEnd < bEnd) return true;
  return false;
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

function toDayShiftSlot(slot: {
  centerIndex: number;
  workerIndex: number;
  from: number;
  to: number;
}): DayShiftSlot {
  return {
    centerIndex: slot.centerIndex,
    workerIndex: slot.workerIndex,
    from: slot.from,
    to: slot.to,
  };
}

/** Resolves worker shift slots for a specific Madrid date, applying week rotation and calendar exceptions. */
export function resolveDayCalendarSlots(
  calendars: readonly CalendarDoc[],
  dateStr: string,
): DayShiftSlot[] {
  if (calendars.length === 0) return [];
  const dayMidMs = madridLocalToUtcMs(dateStr, 12);

  const cal = selectActiveCalendar(calendars, dayMidMs);
  if (!cal || cal.weeks.length === 0) return [];

  const targetParts = getMadridDateParts(dayMidMs);
  const startWeekMs = getStartOfMadridWeekMs(cal.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weekDiff = Math.max(0, Math.round((targetWeekMs - startWeekMs) / WEEK_MS));
  const activeWeek = cal.weeks[weekDiff % cal.weeks.length];
  if (!activeWeek) return [];

  const regularSlots = activeWeek.days[targetParts.dayOfWeek] ?? [];
  const dayExceptions = cal.exceptions.filter((exc) => {
    const excParts = getMadridDateParts(exc.timestamp);
    return (
      excParts.year === targetParts.year &&
      excParts.month === targetParts.month &&
      excParts.day === targetParts.day
    );
  });

  if (dayExceptions.length === 0) {
    return regularSlots.map(toDayShiftSlot);
  }

  const overriddenWorkerIndexes = new Set(dayExceptions.map((exc) => exc.workerIndex));
  const filteredRegular = regularSlots
    .filter((slot) => !overriddenWorkerIndexes.has(slot.workerIndex))
    .map(toDayShiftSlot);

  return [...filteredRegular, ...dayExceptions.map(toDayShiftSlot)];
}
