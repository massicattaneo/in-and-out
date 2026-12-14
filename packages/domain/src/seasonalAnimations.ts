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

function toDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

function isWithinRange(date: Date, start: Date, end: Date): boolean {
  const d = toDayNumber(date);
  return d >= toDayNumber(start) && d <= toDayNumber(end);
}

/**
 * Resolves which seasonal animation is scheduled by calendar date alone (ignoring admin toggles).
 * Priority: New Year > Christmas snow, Easter > Spring.
 */
export function resolveScheduledSeasonalAnimation(
  now: Date = new Date(),
): SeasonalAnimationId | null {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0 = Jan .. 11 = Dec
  const day = now.getDate();

  if ((month === 11 && day === 31) || (month === 0 && day === 1)) {
    return "newyear";
  }
  if (month === 11 || (month === 0 && day <= 6)) {
    return "snow";
  }
  if (month === 1 && day >= 8 && day <= 15) {
    return "hearts";
  }
  if (month === 2 && day >= 7 && day <= 9) {
    return "womensday";
  }

  const easterSunday = getEasterSunday(year);
  if (isWithinRange(now, addDays(easterSunday, -3), addDays(easterSunday, 1))) {
    return "easter";
  }
  if (month === 2 && day >= 20 && day <= 27) {
    return "spring";
  }

  const mothersDay = getFirstSundayOfMay(year);
  if (isWithinRange(now, addDays(mothersDay, -2), mothersDay)) {
    return "mothersday";
  }
  if (month === 5 && day >= 21 && day <= 24) {
    return "sanjuan";
  }
  if (month === 7 && day >= 14 && day <= 16) {
    return "ferragosto";
  }
  if ((month === 9 && day >= 28) || (month === 10 && day === 1)) {
    return "halloween";
  }

  const blackFriday = getBlackFriday(year);
  if (isWithinRange(now, addDays(blackFriday, -4), addDays(blackFriday, 3))) {
    return "blackfriday";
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

  const easterSunday = getEasterSunday(year);
  const easterStart = addDays(easterSunday, -3);
  const easterEnd = addDays(easterSunday, 1);

  const mothersDay = getFirstSundayOfMay(year);
  const mothersStart = addDays(mothersDay, -2);
  const mothersEnd = mothersDay;

  const blackFriday = getBlackFriday(year);
  const bfStart = addDays(blackFriday, -4);
  const bfEnd = addDays(blackFriday, 3);

  const month = now.getMonth();
  const day = now.getDate();

  const isNewYearNow = (month === 11 && day === 31) || (month === 0 && day === 1);
  const isSnowNow = !isNewYearNow && (month === 11 || (month === 0 && day <= 6));
  const isEasterNow = isWithinRange(now, easterStart, easterEnd);
  const isSpringNow = !isEasterNow && month === 2 && day >= 20 && day <= 27;

  return [
    {
      id: "newyear",
      label: "Año Nuevo",
      emoji: "🥂",
      windowLabel: "31 dic – 1 ene",
      isActiveNow: isNewYearNow,
    },
    {
      id: "hearts",
      label: "San Valentín",
      emoji: "❤️",
      windowLabel: "8 – 15 feb",
      isActiveNow: month === 1 && day >= 8 && day <= 15,
    },
    {
      id: "womensday",
      label: "Día de la Mujer",
      emoji: "🌼",
      windowLabel: "7 – 9 mar",
      isActiveNow: month === 2 && day >= 7 && day <= 9,
    },
    {
      id: "spring",
      label: "Primavera",
      emoji: "🌸",
      windowLabel: "20 – 27 mar",
      isActiveNow: isSpringNow,
    },
    {
      id: "easter",
      label: "Semana Santa",
      emoji: "🥚",
      windowLabel: `${formatShortRangeEs(easterStart, easterEnd)} (${year})`,
      isActiveNow: isEasterNow,
    },
    {
      id: "mothersday",
      label: "Día de la Madre",
      emoji: "🌹",
      windowLabel: `${formatShortRangeEs(mothersStart, mothersEnd)} (${year})`,
      isActiveNow: isWithinRange(now, mothersStart, mothersEnd),
    },
    {
      id: "sanjuan",
      label: "San Juan",
      emoji: "✨",
      windowLabel: "21 – 24 jun",
      isActiveNow: month === 5 && day >= 21 && day <= 24,
    },
    {
      id: "ferragosto",
      label: "Verano / 15 Ago",
      emoji: "🎆",
      windowLabel: "14 – 16 ago",
      isActiveNow: month === 7 && day >= 14 && day <= 16,
    },
    {
      id: "halloween",
      label: "Halloween",
      emoji: "🎃",
      windowLabel: "28 oct – 1 nov",
      isActiveNow: (month === 9 && day >= 28) || (month === 10 && day === 1),
    },
    {
      id: "blackfriday",
      label: "Black Friday",
      emoji: "✦",
      windowLabel: `${formatShortRangeEs(bfStart, bfEnd)} (${year})`,
      isActiveNow: isWithinRange(now, bfStart, bfEnd),
    },
    {
      id: "snow",
      label: "Navidad",
      emoji: "❄️",
      windowLabel: "1 – 30 dic · 2 – 6 ene",
      isActiveNow: isSnowNow,
    },
  ];
}
