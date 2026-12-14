import { stripTrailingSlashes } from "@in-and-out/domain";

/** Formats a `YYYY-MM-DD` date string into `DD/MM/YYYY`. */
export function formatSpanishShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

/** Formats a `YYYY-MM-DD` date string into a friendly Spanish weekday + day + month label (e.g. "Viernes, 11 de diciembre"). */
export function formatSpanishLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const formatted = new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/** Formats a `YYYY-MM-DD` date string into a compact card label (e.g. "Jue 10 dic"). */
export function formatSpanishCompactDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const formatted = new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/** Formats a numeric day count cleanly (e.g. 22 -> "22", 1.5 -> "1,5"). */
export function formatDaysValue(days: number): string {
  const rounded = Math.round(days * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
}

/** Formats hours cleanly (e.g. 8 -> "8 h", 7.5 -> "7,5 h"). */
export function formatHoursValue(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  const str = Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
  return `${str} h`;
}

/** Resolves a worker photo path against the API origin if it is relative. */
export function resolveWorkerPhotoUrl(apiBaseUrl: string, photo: string): string | null {
  const trimmed = photo.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
  const base = stripTrailingSlashes(apiBaseUrl);
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

/** Extracts up to 2 uppercase initials from a worker's name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

/** Returns today's calendar date in `Europe/Madrid` (`YYYY-MM-DD`). */
export function getTodayMadridDateStr(nowMs = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const lookup = new Map(parts.map((p) => [p.type, p.value]));
  return `${lookup.get("year") ?? "2026"}-${lookup.get("month") ?? "01"}-${lookup.get("day") ?? "01"}`;
}

/** Adds `deltaDays` calendar days to a `YYYY-MM-DD` date string. */
export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export interface WeekStripDay {
  dateStr: string;
  shortWeekday: string;
  dayNumber: number;
}

const SHORT_WEEKDAYS_MON_FIRST = ["L", "M", "X", "J", "V", "S", "D"] as const;

/** Returns the 7 days (Monday through Sunday) of the week containing `dateStr`. */
export function getMondayWeekStrip(dateStr: string): WeekStripDay[] {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return [];
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const jsDay = dt.getUTCDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  const offsetFromMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const mondayStr = shiftDateStr(dateStr, offsetFromMonday);

  return SHORT_WEEKDAYS_MON_FIRST.map((shortWeekday, index) => {
    const dayStr = shiftDateStr(mondayStr, index);
    return {
      dateStr: dayStr,
      shortWeekday,
      dayNumber: Number(dayStr.slice(8, 10)),
    };
  });
}
