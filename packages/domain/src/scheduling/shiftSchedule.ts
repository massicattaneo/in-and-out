import type { AdminCalendarDetail } from "../schemas/adminStudio.js";

export type ScheduleCalendarWeek = AdminCalendarDetail["weeks"][number];
export type ScheduleCalendarSlot = ScheduleCalendarWeek["days"][number][number];

/** Converts a Unix timestamp into an ISO `YYYY-MM-DD` date string in `Europe/Madrid`. */
export function timestampToMadridIsoDate(timestampMs: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(timestampMs));
}

/** Returns the signed whole-day difference `toIso - fromIso` between two `YYYY-MM-DD` dates. */
export function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

/** Returns total weekly hours per `workerIndex` across all centers in a calendar week. */
export function computeWeeklyHoursByWorker(week: ScheduleCalendarWeek): Map<number, number> {
  const totals = new Map<number, number>();
  for (let d = 0; d < 7; d += 1) {
    for (const slot of week.days[d] ?? []) {
      const duration = Math.max(0, slot.to - slot.from);
      totals.set(slot.workerIndex, (totals.get(slot.workerIndex) ?? 0) + duration);
    }
  }
  return totals;
}

function hasOverlappingSlots(slots: readonly ScheduleCalendarSlot[]): boolean {
  if (slots.length < 2) return false;
  const sorted = [...slots].sort((a, b) => a.from - b.from);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i]!.from < sorted[i - 1]!.to) {
      return true;
    }
  }
  return false;
}

/**
 * Detects overlapping shifts for the same worker on the same day across all centers.
 * Returns a Set of `"${workerIndex}:${day}"` keys.
 */
export function computeWorkerDayConflicts(week: ScheduleCalendarWeek): Set<string> {
  const conflicts = new Set<string>();
  for (let day = 0; day < 7; day += 1) {
    const byWorker = new Map<number, ScheduleCalendarSlot[]>();
    for (const slot of week.days[day] ?? []) {
      const existing = byWorker.get(slot.workerIndex) ?? [];
      existing.push(slot);
      byWorker.set(slot.workerIndex, existing);
    }
    for (const [workerIndex, slots] of byWorker.entries()) {
      if (hasOverlappingSlots(slots)) {
        conflicts.add(`${workerIndex}:${day}`);
      }
    }
  }
  return conflicts;
}

/**
 * Resolves a worker's normal scheduled shifts for an exception timestamp
 * based on the calendar's `fromDate` and rotating `weeks`.
 */
export function resolveNormalShiftForDate(
  calendarFromDate: string,
  weeks: readonly ScheduleCalendarWeek[],
  exceptionTimestampMs: number,
  workerIndex: number,
): { weekNumber: number | null; slots: ScheduleCalendarSlot[] } {
  if (weeks.length === 0) return { weekNumber: null, slots: [] };
  const exceptionIso = timestampToMadridIsoDate(exceptionTimestampMs);
  const daysElapsed = diffIsoDays(calendarFromDate, exceptionIso);
  const weeksElapsed = Math.floor(Math.max(0, daysElapsed) / 7);
  const weekIdx = weeksElapsed % weeks.length;
  const [y, m, d] = exceptionIso.split("-").map(Number);
  if (!y || !m || !d) return { weekNumber: weekIdx + 1, slots: [] };
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  const slots = (weeks[weekIdx]?.days[dayOfWeek] ?? []).filter(
    (slot) => slot.workerIndex === workerIndex,
  );
  return { weekNumber: weekIdx + 1, slots };
}
