export const ADMIN_HOUR_TIME_SLOTS = 4;
export const ADMIN_STARTING_HOUR = 9.5;
export const ADMIN_ENDING_HOUR = 20;
export const ADMIN_TIME_SLOTS = (ADMIN_ENDING_HOUR - ADMIN_STARTING_HOUR) * ADMIN_HOUR_TIME_SLOTS;

const MADRID_TIMEZONE = "Europe/Madrid";

const madridFormatter = new Intl.DateTimeFormat("en-US", {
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

export interface AdminMadridParts {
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

/** Extracts Europe/Madrid date and time parts from an epoch timestamp (browser & node safe). */
export function getAdminMadridParts(timestampMs: number): AdminMadridParts {
  const parts = madridFormatter.formatToParts(new Date(timestampMs));
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") lookup.set(part.type, part.value);
  }
  const year = Number(lookup.get("year") ?? "1970");
  const month = Number(lookup.get("month") ?? "1");
  const day = Number(lookup.get("day") ?? "1");
  const rawHour = Number(lookup.get("hour") ?? "0");
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(lookup.get("minute") ?? "0");
  const seconds = Number(lookup.get("second") ?? "0");
  const weekday = lookup.get("weekday") ?? "Sun";

  return {
    year,
    month,
    day,
    dayOfWeek: WEEKDAY_MAP[weekday] ?? 0,
    hours,
    minutes,
    seconds,
    dateStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    timeLabel: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

/** Converts a `YYYY-MM-DD` date and decimal Madrid hour (e.g. `9.5` -> `09:30`) to UTC epoch ms. */
export function adminMadridHourToUtcMs(dateStr: string, decimalHour: number): number {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  const totalMinutes = Math.round(decimalHour * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes - wholeHours * 60;

  const utcGuess = Date.UTC(year, month - 1, day, wholeHours, minutes, 0, 0);
  const computeOffset = (utcMs: number) => {
    const p = getAdminMadridParts(utcMs);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds, 0);
    return localAsUtc - utcMs;
  };
  const firstPass = utcGuess - computeOffset(utcGuess);
  return utcGuess - computeOffset(firstPass);
}

/** Converts an epoch timestamp to Madrid decimal hours (e.g. `10:30` -> `10.5`). */
export function adminUtcMsToMadridDecimalHour(timestampMs: number): number {
  const parts = getAdminMadridParts(timestampMs);
  return parts.hours + parts.minutes / 60;
}

/** Formats a decimal hour (e.g. `9.5`) into `HH:MM`. */
export function formatAdminDecimalHour(decimalHour: number): string {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes - hours * 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Checks half-open overlap `[aStart, aEnd)` vs `[bStart, bEnd)`. */
export function adminRangesOverlap(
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
