import { z } from "zod";

export const SEASONAL_ANIMATION_IDS = [
  "newyear",
  "snow",
  "hearts",
  "womensday",
  "spring",
  "easter",
  "mothersday",
  "sanjuan",
  "ferragosto",
  "halloween",
  "blackfriday",
] as const;

export type SeasonalAnimationId = (typeof SEASONAL_ANIMATION_IDS)[number];

export const seasonalAnimationIdSchema = z.enum(SEASONAL_ANIMATION_IDS);

export const seasonalAnimationsSettingsSchema = z.object({
  newyear: z.boolean(),
  snow: z.boolean(),
  hearts: z.boolean(),
  womensday: z.boolean(),
  spring: z.boolean(),
  easter: z.boolean(),
  mothersday: z.boolean(),
  sanjuan: z.boolean(),
  ferragosto: z.boolean(),
  halloween: z.boolean(),
  blackfriday: z.boolean(),
});

export type SeasonalAnimationsSettings = z.infer<typeof seasonalAnimationsSettingsSchema>;

export const DEFAULT_SEASONAL_ANIMATIONS: SeasonalAnimationsSettings = {
  newyear: true,
  snow: true,
  hearts: true,
  womensday: true,
  spring: true,
  easter: true,
  mothersday: true,
  sanjuan: true,
  ferragosto: true,
  halloween: true,
  blackfriday: true,
};

/** Normalizes a partial/untrusted record from MongoDB into a complete seasonal animations map (defaulting missing keys to `true`). */
export function normalizeSeasonalAnimations(
  raw?: Record<string, boolean> | null,
): SeasonalAnimationsSettings {
  const result: SeasonalAnimationsSettings = { ...DEFAULT_SEASONAL_ANIMATIONS };
  if (!raw) return result;
  for (const id of SEASONAL_ANIMATION_IDS) {
    if (typeof raw[id] === "boolean") {
      result[id] = raw[id];
    }
  }
  return result;
}

/** Computes Gregorian Easter Sunday (local midnight) via Meeus/Jones/Butcher. */
export function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

/** Computes the 1st Sunday of May (Mother's Day in Spain). */
export function getFirstSundayOfMay(year: number): Date {
  const mayFirst = new Date(year, 4, 1);
  const offset = (7 - mayFirst.getDay()) % 7;
  return new Date(year, 4, 1 + offset);
}

/** Computes Black Friday (day after the 4th Thursday of November). */
export function getBlackFriday(year: number): Date {
  const novFirst = new Date(year, 10, 1);
  const firstThursdayOffset = (4 - novFirst.getDay() + 7) % 7;
  const fourthThursdayDay = 1 + firstThursdayOffset + 21;
  return new Date(year, 10, fourthThursdayDay + 1);
}

function addDays(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
}

const MONTHS_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

function formatShortRangeEs(start: Date, end: Date): string {
  const startMonth = MONTHS_SHORT_ES[start.getMonth()]!;
  const endMonth = MONTHS_SHORT_ES[end.getMonth()]!;
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()} – ${end.getDate()} ${startMonth}`;
  }
  return `${start.getDate()} ${startMonth} – ${end.getDate()} ${endMonth}`;
}

export interface SeasonalAnimationScheduleEntry {
  id: SeasonalAnimationId;
  label: string;
  emoji: string;
  windowLabel: string;
  isActiveNow: boolean;
}

interface MovableHolidayRange {
  start: Date;
  end: Date;
}

interface YearMovableRanges {
  easter: MovableHolidayRange;
  mothersday: MovableHolidayRange;
  blackfriday: MovableHolidayRange;
}

interface SeasonalAnimationDefinition {
  id: SeasonalAnimationId;
  label: string;
  emoji: string;
  formatWindowLabel: (year: number, ranges: YearMovableRanges) => string;
  matchesDate: (now: Date, ranges: YearMovableRanges) => boolean;
}

function toDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

function isWithinRange(date: Date, start: Date, end: Date): boolean {
  const d = toDayNumber(date);
  return d >= toDayNumber(start) && d <= toDayNumber(end);
}

function buildMovableRange(
  anchor: Date,
  startOffsetDays: number,
  endOffsetDays: number,
): MovableHolidayRange {
  return {
    start: addDays(anchor, startOffsetDays),
    end: addDays(anchor, endOffsetDays),
  };
}

function getYearMovableRanges(year: number): YearMovableRanges {
  return {
    easter: buildMovableRange(getEasterSunday(year), -3, 1),
    mothersday: buildMovableRange(getFirstSundayOfMay(year), -2, 0),
    blackfriday: buildMovableRange(getBlackFriday(year), -4, 3),
  };
}

function isMonthDayBetween(now: Date, month: number, startDay: number, endDay: number): boolean {
  return now.getMonth() === month && now.getDate() >= startDay && now.getDate() <= endDay;
}

function isNewYearDate(now: Date): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  return (month === 11 && day === 31) || (month === 0 && day === 1);
}

function isChristmasSnowDate(now: Date): boolean {
  if (isNewYearDate(now)) return false;
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
}

function isHalloweenDate(now: Date): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  return (month === 9 && day >= 28) || (month === 10 && day === 1);
}

function isWithinMovableRange(now: Date, range: MovableHolidayRange): boolean {
  return isWithinRange(now, range.start, range.end);
}

function formatMovableWindowLabel(range: MovableHolidayRange, year: number): string {
  return `${formatShortRangeEs(range.start, range.end)} (${year})`;
}

const SEASONAL_ANIMATION_DEFINITIONS: readonly SeasonalAnimationDefinition[] = [
  {
    id: "newyear",
    label: "Año Nuevo",
    emoji: "🥂",
    formatWindowLabel: () => "31 dic – 1 ene",
    matchesDate: (now) => isNewYearDate(now),
  },
  {
    id: "hearts",
    label: "San Valentín",
    emoji: "❤️",
    formatWindowLabel: () => "8 – 15 feb",
    matchesDate: (now) => isMonthDayBetween(now, 1, 8, 15),
  },
  {
    id: "womensday",
    label: "Día de la Mujer",
    emoji: "🌼",
    formatWindowLabel: () => "7 – 9 mar",
    matchesDate: (now) => isMonthDayBetween(now, 2, 7, 9),
  },
  {
    id: "spring",
    label: "Primavera",
    emoji: "🌸",
    formatWindowLabel: () => "20 – 27 mar",
    matchesDate: (now, ranges) =>
      !isWithinMovableRange(now, ranges.easter) && isMonthDayBetween(now, 2, 20, 27),
  },
  {
    id: "easter",
    label: "Semana Santa",
    emoji: "🥚",
    formatWindowLabel: (year, ranges) => formatMovableWindowLabel(ranges.easter, year),
    matchesDate: (now, ranges) => isWithinMovableRange(now, ranges.easter),
  },
  {
    id: "mothersday",
    label: "Día de la Madre",
    emoji: "🌹",
    formatWindowLabel: (year, ranges) => formatMovableWindowLabel(ranges.mothersday, year),
    matchesDate: (now, ranges) => isWithinMovableRange(now, ranges.mothersday),
  },
  {
    id: "sanjuan",
    label: "San Juan",
    emoji: "✨",
    formatWindowLabel: () => "21 – 24 jun",
    matchesDate: (now) => isMonthDayBetween(now, 5, 21, 24),
  },
  {
    id: "ferragosto",
    label: "Verano / 15 Ago",
    emoji: "🎆",
    formatWindowLabel: () => "14 – 16 ago",
    matchesDate: (now) => isMonthDayBetween(now, 7, 14, 16),
  },
  {
    id: "halloween",
    label: "Halloween",
    emoji: "🎃",
    formatWindowLabel: () => "28 oct – 1 nov",
    matchesDate: (now) => isHalloweenDate(now),
  },
  {
    id: "blackfriday",
    label: "Black Friday",
    emoji: "✦",
    formatWindowLabel: (year, ranges) => formatMovableWindowLabel(ranges.blackfriday, year),
    matchesDate: (now, ranges) => isWithinMovableRange(now, ranges.blackfriday),
  },
  {
    id: "snow",
    label: "Navidad",
    emoji: "❄️",
    formatWindowLabel: () => "1 – 30 dic · 2 – 6 ene",
    matchesDate: (now) => isChristmasSnowDate(now),
  },
];

const SEASONAL_DEFINITIONS_BY_ID = new Map<SeasonalAnimationId, SeasonalAnimationDefinition>(
  SEASONAL_ANIMATION_DEFINITIONS.map((definition) => [definition.id, definition]),
);

/** Priority order when calendar windows overlap (New Year > Christmas snow, Easter > Spring, Snow > Black Friday). */
const SEASONAL_RESOLUTION_PRIORITY: readonly SeasonalAnimationId[] = [
  "newyear",
  "snow",
  "hearts",
  "womensday",
  "easter",
  "spring",
  "mothersday",
  "sanjuan",
  "ferragosto",
  "halloween",
  "blackfriday",
];

/**
 * Resolves which seasonal animation is scheduled by calendar date alone (ignoring admin toggles).
 * Priority: New Year > Christmas snow, Easter > Spring.
 */
export function resolveScheduledSeasonalAnimation(
  now: Date = new Date(),
): SeasonalAnimationId | null {
  const ranges = getYearMovableRanges(now.getFullYear());
  for (const id of SEASONAL_RESOLUTION_PRIORITY) {
    const definition = SEASONAL_DEFINITIONS_BY_ID.get(id);
    if (definition?.matchesDate(now, ranges)) {
      return id;
    }
  }
  return null;
}

/**
 * Returns the ordered annual schedule of all 11 seasonal homepage animations
 * with formatted date windows for the given reference year (including movable holidays).
 */
export function getSeasonalAnimationSchedule(
  now: Date = new Date(),
): SeasonalAnimationScheduleEntry[] {
  const year = now.getFullYear();
  const ranges = getYearMovableRanges(year);
  return SEASONAL_ANIMATION_DEFINITIONS.map((definition) => ({
    id: definition.id,
    label: definition.label,
    emoji: definition.emoji,
    windowLabel: definition.formatWindowLabel(year, ranges),
    isActiveNow: definition.matchesDate(now, ranges),
  }));
}
