import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
} from "@in-and-out/domain";
import { diffIsoDays, timestampToMadridIso } from "../calendarUtils";

export type CalendarExceptionEntry = AdminCalendarDetail["exceptions"][number];

export interface MonthGridCell {
  iso: string;
  dayNumber: number;
  inMonth: boolean;
  dayOfWeek: number; // 0=Sun..6=Sat
}

export interface MonthExceptionSummary {
  ym: string;
  count: number;
  label: string;
}

export interface ExceptionFilterCriteria {
  centerId: string;
  workerQuery: string;
  centerMap: Map<number, AdminSettingsCenterSummary>;
  workerMap: Map<number, AdminCalendarWorkerOption>;
}

const TL_START = 9;
const TL_END = 21;
const TL_SPAN = TL_END - TL_START;

export const AXIS_HOURS = [9, 12, 15, 18, 21] as const;

export const WEEKDAY_HEADERS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"] as const;

export const FULL_WEEK_HEADERS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;

export function computeTimelineBarBounds(
  from: number,
  to: number,
): {
  left: string;
  width: string;
} {
  const leftPct = Math.max(0, ((from - TL_START) / TL_SPAN) * 100);
  const widthPct = Math.min(100 - leftPct, Math.max(4, ((to - from) / TL_SPAN) * 100));
  return { left: `${leftPct}%`, width: `${widthPct}%` };
}

export function relativeDayLabel(dateIso: string, todayIso: string): string | null {
  const diff = diffIsoDays(todayIso, dateIso);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff > 1 && diff <= 14) return `En ${diff} días`;
  return null;
}

export function exceptionKey(ex: CalendarExceptionEntry): string {
  return `${ex.timestamp}-${ex.workerIndex}-${ex.centerIndex}-${ex.from}-${ex.to}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  const raw = new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return yearMonth;
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 15, 12, 0, 0));
  const ny = d.getUTCFullYear();
  const nm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${ny}-${nm}`;
}

export function buildMonthGrid(yearMonth: string, includeWeekends: boolean): MonthGridCell[] {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return [];
  const firstOfMonth = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
  const lastOfMonth = new Date(Date.UTC(y, m, 0, 12, 0, 0));

  // Monday = 0 .. Sunday = 6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const endOffset = 6 - ((lastOfMonth.getUTCDay() + 6) % 7);

  const startDate = new Date(firstOfMonth.getTime() - startOffset * 86_400_000);
  const endDate = new Date(lastOfMonth.getTime() + endOffset * 86_400_000);

  const cells: MonthGridCell[] = [];
  for (let t = startDate.getTime(); t <= endDate.getTime(); t += 86_400_000) {
    const d = new Date(t);
    const dow = d.getUTCDay();
    if (!includeWeekends && (dow === 0 || dow === 6)) continue;
    const cy = d.getUTCFullYear();
    const cm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const cd = String(d.getUTCDate()).padStart(2, "0");
    cells.push({
      iso: `${cy}-${cm}-${cd}`,
      dayNumber: d.getUTCDate(),
      inMonth: cy === y && d.getUTCMonth() === m - 1,
      dayOfWeek: dow,
    });
  }
  return cells;
}

export function filterCalendarExceptions(
  exceptions: CalendarExceptionEntry[],
  criteria: ExceptionFilterCriteria,
): CalendarExceptionEntry[] {
  const wQuery = criteria.workerQuery.trim().toLowerCase();
  return exceptions.filter((ex) => {
    if (criteria.centerId !== "all") {
      const center = criteria.centerMap.get(ex.centerIndex);
      if (center?.id !== criteria.centerId) return false;
    }
    if (wQuery) {
      const worker = criteria.workerMap.get(ex.workerIndex);
      const name = `${worker?.label ?? ""} ${worker?.fullName ?? ""}`.toLowerCase();
      if (!name.includes(wQuery)) return false;
    }
    return true;
  });
}

export function groupExceptionsByDate(
  exceptions: CalendarExceptionEntry[],
): Map<string, CalendarExceptionEntry[]> {
  const map = new Map<string, CalendarExceptionEntry[]>();
  for (const ex of exceptions) {
    const iso = timestampToMadridIso(ex.timestamp);
    const list = map.get(iso) ?? [];
    list.push(ex);
    map.set(iso, list);
  }
  return map;
}

export function summarizeMonthsWithExceptions(
  exceptions: CalendarExceptionEntry[],
): MonthExceptionSummary[] {
  const counts = new Map<string, number>();
  for (const ex of exceptions) {
    const ym = timestampToMadridIso(ex.timestamp).slice(0, 7);
    counts.set(ym, (counts.get(ym) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, count]) => ({ ym, count, label: formatMonthLabel(ym) }));
}

export function monthHasWeekendException(
  yearMonth: string,
  exceptionsByDate: Map<string, CalendarExceptionEntry[]>,
): boolean {
  for (const [iso] of exceptionsByDate.entries()) {
    if (!iso.startsWith(yearMonth)) continue;
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) continue;
    const dow = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
    if (dow === 0 || dow === 6) return true;
  }
  return false;
}
