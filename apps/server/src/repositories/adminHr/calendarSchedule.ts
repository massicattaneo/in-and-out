import {
  addDaysToDateStr,
  roundCurrency,
  type BookingDoc,
  type CalendarDoc,
  type ResolveWorkerCenterForDate,
  type WorktimeDoc,
} from "@in-and-out/domain";
import { resolveDayCalendarSlots } from "../booking.js";

interface SafeParseSchema<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

export function parseValidDocs<T>(rawDocs: readonly unknown[], schema: SafeParseSchema<T>): T[] {
  const validDocs: T[] = [];
  for (const raw of rawDocs) {
    const parsed = schema.safeParse(raw);
    if (parsed.success) validDocs.push(parsed.data);
  }
  return validDocs;
}

export function createCalendarCenterResolver(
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

export function round2(value: number): number {
  return roundCurrency(value);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

export function enumerateDateRange(fromDate: string, toDate: string): string[] {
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

export function getWorktimeDurationHours(worktime: WorktimeDoc): number {
  if (worktime.to <= worktime.from) return 0;
  return (worktime.to - worktime.from) / 3_600_000;
}

export function getBookingDurationHours(booking: BookingDoc): number {
  if (booking.end > booking.start) return (booking.end - booking.start) / 3_600_000;
  if (booking.duration > 0) return booking.duration / 60;
  return 0;
}

/** Merges overlapping `[start, end]` intervals and returns total covered hours. */
export function sumMergedIntervalHours(intervals: Array<[number, number]>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let [curStart, curEnd] = sorted[0]!;
  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i]!;
    if (start <= curEnd) {
      curEnd = Math.max(curEnd, end);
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
export function isClientAppointment(booking: BookingDoc): boolean {
  if (booking.treatments.length > 0) return true;
  if (booking.clientId && booking.clientId.trim().length > 0) return true;
  if (booking.email && booking.email.trim().length > 0) return true;
  return false;
}
