import type { AdminClosureItem } from "@in-and-out/domain";

export interface TimelineDay {
  day: number;
  dateStr: string;
  dow: number;
  weekday: string;
  isWeekend: boolean;
}

export const HOLIDAY_MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAY_SHORT = ["D", "L", "M", "X", "J", "V", "S"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function buildMonthDays(year: number, monthIndex: number): TimelineDay[] {
  const count = getDaysInMonth(year, monthIndex);
  const monthStr = pad2(monthIndex + 1);
  return Array.from({ length: count }, (_, idx) => {
    const day = idx + 1;
    const dateStr = `${year}-${monthStr}-${pad2(day)}`;
    const dow = new Date(Date.UTC(year, monthIndex, day)).getUTCDay();
    return {
      day,
      dateStr,
      dow,
      weekday: WEEKDAY_SHORT[dow] ?? "",
      isWeekend: dow === 0 || dow === 6,
    };
  });
}

function applyCenterClosureToMonth(
  map: Map<string, AdminClosureItem[]>,
  closure: AdminClosureItem,
  monthDays: TimelineDay[],
): void {
  for (const day of monthDays) {
    if (day.dateStr < closure.fromDate || day.dateStr > closure.toDate) continue;
    const existing = map.get(day.dateStr) ?? [];
    existing.push(closure);
    map.set(day.dateStr, existing);
  }
}

export function indexCenterClosuresByDate(
  closures: AdminClosureItem[],
  monthDays: TimelineDay[],
): Map<string, AdminClosureItem[]> {
  const map = new Map<string, AdminClosureItem[]>();
  const firstDate = monthDays[0]?.dateStr ?? "";
  const lastDate = monthDays[monthDays.length - 1]?.dateStr ?? "";
  for (const closure of closures) {
    if (closure.type !== "bankHoliday" && closure.type !== "closure") continue;
    if (closure.toDate < firstDate || closure.fromDate > lastDate) continue;
    applyCenterClosureToMonth(map, closure, monthDays);
  }
  return map;
}

function isActiveWorkerClosureInRange(
  closure: AdminClosureItem,
  firstDate: string,
  lastDate: string,
): boolean {
  if (closure.type !== "holiday" && closure.type !== "exception") return false;
  if (closure.workerIndex === null || closure.status === "rejected") return false;
  return closure.toDate >= firstDate && closure.fromDate <= lastDate;
}

function shouldReplaceWorkerClosure(
  existing: AdminClosureItem | undefined,
  candidate: AdminClosureItem,
): boolean {
  // Prioritize exception over holiday, and accepted over pending
  return !existing || (existing.type === "holiday" && candidate.type === "exception");
}

function applyWorkerClosureToMonth(
  map: Map<string, AdminClosureItem>,
  closure: AdminClosureItem,
  monthDays: TimelineDay[],
): void {
  for (const day of monthDays) {
    if (day.dateStr < closure.fromDate || day.dateStr > closure.toDate) continue;
    const key = `${closure.workerIndex}:${day.dateStr}`;
    if (shouldReplaceWorkerClosure(map.get(key), closure)) {
      map.set(key, closure);
    }
  }
}

export function indexWorkerClosuresByKey(
  closures: AdminClosureItem[],
  monthDays: TimelineDay[],
): Map<string, AdminClosureItem> {
  const map = new Map<string, AdminClosureItem>();
  const firstDate = monthDays[0]?.dateStr ?? "";
  const lastDate = monthDays[monthDays.length - 1]?.dateStr ?? "";
  for (const closure of closures) {
    if (!isActiveWorkerClosureInRange(closure, firstDate, lastDate)) continue;
    applyWorkerClosureToMonth(map, closure, monthDays);
  }
  return map;
}

export function getCenterHeaderTitle(day: TimelineDay, centerEvents: AdminClosureItem[]): string {
  if (centerEvents.length === 0) return day.dateStr;
  return centerEvents.map((c) => `${c.centerLabel ?? "Centro"}: ${c.description}`).join("\n");
}

export function getCenterHeaderClass(day: TimelineDay, hasCenterEvents: boolean): string {
  if (hasCenterEvents) return "bg-sky-100 text-sky-900";
  if (day.isWeekend) return "bg-stone-100 text-stone-400";
  return "bg-stone-50 text-stone-700";
}

export function getWorkerDayCellClass(
  closure: AdminClosureItem | undefined,
  day: TimelineDay,
  hasCenterClosure: boolean,
): string {
  if (closure) {
    if (closure.type === "exception") return "bg-rose-500 text-white";
    if (closure.status === "pending") return "bg-amber-400 text-amber-950";
    return "bg-[#56ab29] text-white";
  }
  if (day.isWeekend) return "bg-stone-100/80";
  if (hasCenterClosure) return "bg-sky-50";
  return "bg-white";
}

export function getWorkerDayCellLabel(closure: AdminClosureItem | undefined): string {
  if (!closure) return "";
  if (closure.type === "exception") return "B";
  if (closure.status === "pending") return "P";
  return "V";
}

export function getWorkerDayCellTitle(
  workerLabel: string,
  day: TimelineDay,
  closure: AdminClosureItem | undefined,
): string {
  if (!closure) return day.dateStr;
  const kind =
    closure.type === "exception"
      ? "Baja"
      : closure.status === "pending"
        ? "Vacaciones (pendiente)"
        : "Vacaciones";
  return `${workerLabel} · ${kind}: ${closure.description} (${closure.fromDate} – ${closure.toDate})`;
}
