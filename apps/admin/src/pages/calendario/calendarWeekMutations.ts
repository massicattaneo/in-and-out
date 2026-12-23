import type { AdminCalendarDetail, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { WEEKDAYS, type CalendarWeek } from "../../components/calendario/calendarUtils";

export type ActiveTab = { kind: "week"; index: number } | { kind: "exceptions" };

export type CalendarPeriodStatus = "active" | "upcoming" | "historical";

export type DateModalMode = "create" | "edit";

export interface AddWorkerTarget {
  center: AdminSettingsCenterSummary;
  existingWorkerIndexes: Set<number>;
}

export interface UpsertSlotParams {
  weekIndex: number;
  centerIndex: number;
  workerIndex: number;
  days: number[];
  from: number;
  to: number;
}

export interface RemoveSlotParams {
  weekIndex: number;
  centerIndex: number;
  workerIndex: number;
  days: number[];
}

export function upsertWeekSlotForDays(
  weeks: CalendarWeek[],
  params: UpsertSlotParams,
  baseSeed: number,
): CalendarWeek[] {
  const daySet = new Set(params.days);
  let seedOffset = 0;
  return weeks.map((week, idx) => {
    if (idx !== params.weekIndex) return week;
    const nextDays = week.days.map((daySlots, dIdx) => {
      if (!daySet.has(dIdx)) return daySlots;
      const filtered = daySlots.filter(
        (s) => !(s.centerIndex === params.centerIndex && s.workerIndex === params.workerIndex),
      );
      return [
        ...filtered,
        {
          centerIndex: params.centerIndex,
          workerIndex: params.workerIndex,
          from: params.from,
          to: params.to,
          created: baseSeed + seedOffset++,
        },
      ];
    }) as CalendarWeek["days"];
    return { ...week, days: nextDays };
  });
}

export function removeWeekSlotForDays(
  weeks: CalendarWeek[],
  params: RemoveSlotParams,
): CalendarWeek[] {
  const daySet = new Set(params.days);
  return weeks.map((week, idx) => {
    if (idx !== params.weekIndex) return week;
    const nextDays = week.days.map((daySlots, dIdx) =>
      daySet.has(dIdx)
        ? daySlots.filter(
            (s) => !(s.centerIndex === params.centerIndex && s.workerIndex === params.workerIndex),
          )
        : daySlots,
    ) as CalendarWeek["days"];
    return { ...week, days: nextDays };
  });
}

export function countWorkersInCenterForWeek(
  week: CalendarWeek | null,
  centerIndex: number,
): number {
  if (!week) return 0;
  const workerIndexes = new Set<number>();
  for (const { day } of WEEKDAYS) {
    for (const slot of week.days[day] ?? []) {
      if (slot.centerIndex === centerIndex) workerIndexes.add(slot.workerIndex);
    }
  }
  return workerIndexes.size;
}

export function classifyCalendarPeriod(
  calendar: AdminCalendarDetail | null,
  nowMs: number,
): CalendarPeriodStatus | null {
  if (!calendar) return null;
  if (calendar.to < nowMs) return "historical";
  if (calendar.from > nowMs) return "upcoming";
  return "active";
}

export function listFutureCalendarExceptions(
  calendar: AdminCalendarDetail | null,
): AdminCalendarDetail["exceptions"] {
  if (!calendar) return [];
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const threshold = todayStart.getTime();
  return [...calendar.exceptions]
    .filter((ex) => ex.timestamp >= threshold)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function filterRemovedException(
  exceptions: AdminCalendarDetail["exceptions"],
  target: AdminCalendarDetail["exceptions"][number],
): AdminCalendarDetail["exceptions"] {
  return exceptions.filter(
    (ex) =>
      !(
        ex.timestamp === target.timestamp &&
        ex.workerIndex === target.workerIndex &&
        ex.centerIndex === target.centerIndex &&
        ex.from === target.from &&
        ex.to === target.to
      ),
  );
}

export function sortCalendarsNewestFirst(calendars: AdminCalendarDetail[]): AdminCalendarDetail[] {
  return [...calendars].sort((a, b) => b.from - a.from);
}

export function resolveInitialCalendarSelection(
  calendars: AdminCalendarDetail[],
  currentId: string | null,
  nowMs: number,
): AdminCalendarDetail | null {
  return (
    calendars.find((c) => c.id === currentId) ??
    calendars.find((c) => c.from <= nowMs && c.to >= nowMs) ??
    calendars[0] ??
    null
  );
}
