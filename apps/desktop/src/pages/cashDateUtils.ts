const MADRID_TIMEZONE = "Europe/Madrid";

const SPANISH_MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const SPANISH_WEEKDAYS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

const madridPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MADRID_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function getMadridDateTimeParts(timestampMs = Date.now()) {
  const parts = madridPartsFormatter.formatToParts(new Date(timestampMs));
  const map = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") map.set(part.type, part.value);
  }
  const year = Number(map.get("year") ?? "1970");
  const month = Number(map.get("month") ?? "1");
  const day = Number(map.get("day") ?? "1");
  const rawHour = Number(map.get("hour") ?? "0");
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(map.get("minute") ?? "0");
  const seconds = Number(map.get("second") ?? "0");

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dateStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    timeStr: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

export function getTodayMadridDateStr(nowMs = Date.now()): string {
  return getMadridDateTimeParts(nowMs).dateStr;
}

export function isValidDateStr(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

export function parseDateStrParts(dateStr: string): { year: number; month: number; day: number } {
  const [year = 2026, month = 1, day = 1] = dateStr.split("-").map(Number);
  return { year, month, day };
}

export function formatDateStr(year: number, month1To12: number, day: number): string {
  const normalized = new Date(Date.UTC(year, month1To12 - 1, day));
  const y = normalized.getUTCFullYear();
  const m = normalized.getUTCMonth() + 1;
  const d = normalized.getUTCDate();
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getDateStrWeekday(dateStr: string): number {
  const { year, month, day } = parseDateStrParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function formatMonthYearSpanish(year: number, month1To12: number): string {
  const monthName = SPANISH_MONTHS[(month1To12 - 1 + 12) % 12] ?? "";
  return `${monthName} de ${year}`;
}

export function formatShortSpanishDate(dateStr: string): string {
  const { year, month, day } = parseDateStrParts(dateStr);
  const monthName = SPANISH_MONTHS[month - 1] ?? "";
  return `${day} de ${monthName} de ${year}`;
}

export function formatLongSpanishDate(dateStr: string): string {
  const weekday = SPANISH_WEEKDAYS[getDateStrWeekday(dateStr)] ?? "";
  return `${weekday}, ${formatShortSpanishDate(dateStr)}`;
}

/** Formats numbers in Spanish style (`4.000,00 €`, `-25,50 €`) matching the legacy admin UI. */
export function formatCurrencyEur(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const negative = safe < 0;
  const fixed = Math.abs(safe).toFixed(2);
  const [intPart = "0", decPart = "00"] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}${grouped},${decPart} €`;
}

export function toMadridDatetimeLocal(timestampMs: number): string {
  const parts = getMadridDateTimeParts(timestampMs);
  return `${parts.dateStr}T${parts.timeStr}`;
}

export function buildDefaultMadridDatetimeLocal(dateStr: string, nowMs = Date.now()): string {
  const { timeStr } = getMadridDateTimeParts(nowMs);
  return `${dateStr}T${timeStr}`;
}

export function madridDatetimeLocalToUtcMs(datetimeLocal: string): number | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(datetimeLocal.trim());
  if (!match) return null;
  const [, dateStr, hoursStr, minutesStr] = match;
  if (!dateStr || !isValidDateStr(dateStr)) return null;

  const { year, month, day } = parseDateStrParts(dateStr);
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  const utcGuess = Date.UTC(year, month - 1, day, hours, minutes, 0, 0);
  const computeOffset = (utcMs: number) => {
    const p = getMadridDateTimeParts(utcMs);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds, 0);
    return localAsUtc - utcMs;
  };

  const firstPass = utcGuess - computeOffset(utcGuess);
  return utcGuess - computeOffset(firstPass);
}
