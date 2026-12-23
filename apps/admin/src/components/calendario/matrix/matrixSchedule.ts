import type { AdminCalendarWorkerOption, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { WEEKDAYS, type CalendarSlot, type CalendarWeek } from "../calendarUtils";

export interface CenterWorkerRow {
  workerIndex: number;
  workerId: string | null;
  label: string;
  fullName: string;
  deleted: boolean;
}

export interface MatrixDragItem {
  centerId: string;
  workerId: string;
}

export function formatHoursBadge(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}h`;
}

export function collectCenterWorkerIndexes(week: CalendarWeek, centerIndex: number): Set<number> {
  const workerIndexes = new Set<number>();
  for (const { day } of WEEKDAYS) {
    for (const slot of week.days[day] ?? []) {
      if (slot.centerIndex === centerIndex) {
        workerIndexes.add(slot.workerIndex);
      }
    }
  }
  return workerIndexes;
}

function compareCenterWorkerRows(
  a: CenterWorkerRow,
  b: CenterWorkerRow,
  customOrder: readonly string[],
): number {
  if (customOrder.length > 0) {
    const ai = a.workerId ? customOrder.indexOf(a.workerId) : -1;
    const bi = b.workerId ? customOrder.indexOf(b.workerId) : -1;
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
  }
  return a.label.localeCompare(b.label, "es");
}

export function buildSortedCenterRows(params: {
  workerIndexes: Set<number>;
  workerByIndex: Map<number, AdminCalendarWorkerOption>;
  workerFilter: string;
  customOrder: readonly string[];
}): CenterWorkerRow[] {
  const query = params.workerFilter.trim().toLowerCase();
  const list = Array.from(params.workerIndexes).map((workerIndex) => {
    const worker = params.workerByIndex.get(workerIndex);
    return {
      workerIndex,
      workerId: worker?.id ?? null,
      label: worker?.label ?? `Empleada #${workerIndex}`,
      fullName: worker?.fullName ?? "",
      deleted: worker?.deleted ?? false,
    };
  });

  const filtered = query
    ? list.filter(
        (row) =>
          row.label.toLowerCase().includes(query) || row.fullName.toLowerCase().includes(query),
      )
    : list;

  return filtered.sort((a, b) => compareCenterWorkerRows(a, b, params.customOrder));
}

export function computeReorderedWorkerIds(params: {
  rows: readonly CenterWorkerRow[];
  fromIndex: number;
  toIndex: number;
  previousOrder: readonly string[];
}): string[] | null {
  const { rows, fromIndex, toIndex, previousOrder } = params;
  const outOfBounds =
    fromIndex < 0 || toIndex < 0 || fromIndex >= rows.length || toIndex >= rows.length;
  if (outOfBounds || fromIndex === toIndex) return null;

  const nextRows = [...rows];
  const [moved] = nextRows.splice(fromIndex, 1);
  if (!moved) return null;
  nextRows.splice(toIndex, 0, moved);

  const orderedVisibleIds = nextRows
    .map((row) => row.workerId)
    .filter((id): id is string => Boolean(id));
  const visibleSet = new Set(orderedVisibleIds);
  const preservedHiddenIds = previousOrder.filter((id) => !visibleSet.has(id));
  return [...orderedVisibleIds, ...preservedHiddenIds];
}

export function countCenterWorkersForDay(
  week: CalendarWeek,
  centerIndex: number,
  day: number,
): number {
  const unique = new Set<number>();
  for (const slot of week.days[day] ?? []) {
    if (slot.centerIndex === centerIndex) unique.add(slot.workerIndex);
  }
  return unique.size;
}

export function getWorkerSlotsInCenterForDay(params: {
  week: CalendarWeek;
  centerIndex: number;
  workerIndex: number;
  day: number;
}): CalendarSlot[] {
  return (params.week.days[params.day] ?? []).filter(
    (slot) => slot.centerIndex === params.centerIndex && slot.workerIndex === params.workerIndex,
  );
}

export function getWorkerOtherCentersForDay(params: {
  week: CalendarWeek;
  centerByIndex: Map<number, AdminSettingsCenterSummary>;
  centerIndex: number;
  workerIndex: number;
  day: number;
}): string[] {
  const others = new Set<string>();
  for (const slot of params.week.days[params.day] ?? []) {
    if (slot.workerIndex === params.workerIndex && slot.centerIndex !== params.centerIndex) {
      const center = params.centerByIndex.get(slot.centerIndex);
      if (center) others.add(center.label);
    }
  }
  return Array.from(others);
}
