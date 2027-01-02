import type { PublicCenter, PublicCenterClosure } from "@in-and-out/domain";
import type { Locale, LocalizedText } from "./i18n";
import { getCenterSlug } from "./treatments/customerSitePaths";

const CENTER_IMAGES: Record<string, string> = {
  salitre: "/assets/images/center-salitre.jpg",
  buenaventura: "/assets/images/center-buenaventura.jpg",
  portanueva: "/assets/images/center-portanueva.jpg",
  puertanueva: "/assets/images/center-portanueva.jpg",
};

const DEFAULT_CENTER_IMAGE = "/assets/images/hero-salon.jpg";

const WEEKDAY_NAMES: Record<number, LocalizedText> = {
  0: { es: "Domingo", en: "Sunday" },
  1: { es: "Lunes", en: "Monday" },
  2: { es: "Martes", en: "Tuesday" },
  3: { es: "Miércoles", en: "Wednesday" },
  4: { es: "Jueves", en: "Thursday" },
  5: { es: "Viernes", en: "Friday" },
  6: { es: "Sábado", en: "Saturday" },
};

const MADRID_WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const DISPLAY_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function getCenterDisplayName(center: PublicCenter): string {
  return center.label.replace(/^In&Out\s+/i, "").trim();
}

/** Finds a Málaga studio matching either its canonical URL slug (`puertanueva`) or legacy ID (`portanueva`). */
export function findCenterBySlug(
  centers: readonly PublicCenter[],
  slug: string,
): PublicCenter | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return undefined;
  return centers.find(
    (center) => center.id.toLowerCase() === normalized || getCenterSlug(center.id) === normalized,
  );
}

/** Returns the Home anchor URL that focuses the center switcher on a specific studio. */
export function getCenterSectionHref(centerId: string, locale: Locale = "es"): string {
  return `/${locale}?centro=${encodeURIComponent(centerId)}#centers`;
}

export function getCenterImage(centerId: string): string {
  return CENTER_IMAGES[centerId] ?? DEFAULT_CENTER_IMAGE;
}

export function getCenterMapsUrl(center: PublicCenter): string {
  const { placeId, latitude, longitude } = center.google;
  if (placeId && center.address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(center.address)}&query_place_id=${encodeURIComponent(placeId)}`;
  }
  if (latitude && longitude) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(center.address || center.label)}`;
}

/** Resolves day of week (0 = Sunday .. 6 = Saturday) in Málaga (Europe/Madrid) for SSR parity. */
export function getMadridDayOfWeek(date = new Date()): number {
  const shortDay = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid",
    weekday: "short",
  }).format(date);
  return MADRID_WEEKDAY_TO_INDEX[shortDay] ?? date.getDay();
}

/** Resolves `YYYY-MM-DD` calendar date in Málaga (Europe/Madrid) for SSR parity. */
export function getMadridDateStr(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Returns the active studio closure for a given date in Málaga, if any. */
export function getCenterClosureOnDate(
  center: PublicCenter,
  date = new Date(),
): PublicCenterClosure | null {
  if (!center.closures || center.closures.length === 0) return null;
  const dateStr = getMadridDateStr(date);
  return center.closures.find((c) => c.from <= dateStr && dateStr <= c.to) ?? null;
}

export function isCenterOpenToday(center: PublicCenter, date = new Date()): boolean | null {
  if (getCenterClosureOnDate(center, date)) return false;
  if (center.weeklyHours.length === 0) return null;
  const today = getMadridDayOfWeek(date);
  return center.weeklyHours.some((entry) => entry.dayOfWeek === today);
}

export function getCenterTodayHours(
  center: PublicCenter,
  locale: Locale,
  date = new Date(),
): string | null {
  if (getCenterClosureOnDate(center, date)) {
    return locale === "es" ? "Cerrado" : "Closed";
  }
  if (center.weeklyHours.length === 0) return null;
  const today = getMadridDayOfWeek(date);
  const entry = center.weeklyHours.find((h) => h.dayOfWeek === today);
  if (!entry) {
    return locale === "es" ? "Cerrado" : "Closed";
  }
  return `${entry.open} – ${entry.close}`;
}

function isDateWithinClosures(closures: readonly PublicCenterClosure[], dateStr: string): boolean {
  return closures.some((closure) => closure.from <= dateStr && dateStr <= closure.to);
}

function formatNextOpeningLabel(candidateUtc: Date, offset: number, locale: Locale): string {
  const prefix = locale === "es" ? "Abre" : "Opens";
  if (offset <= 6) {
    const weekday = WEEKDAY_NAMES[candidateUtc.getUTCDay()]!;
    return `${prefix} ${locale === "es" ? weekday.es.toLowerCase() : weekday.en}`;
  }

  const shortDate = new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(candidateUtc);
  return `${prefix} ${shortDate}`;
}

/**
 * Finds the first future opening day (skipping closed weekdays and active closures)
 * and returns a compact localized label such as "Abre lunes" / "Opens Monday"
 * (or "Abre 16 ago" / "Opens 16 Aug" when more than 6 days away).
 */
export function getCenterNextOpeningLabel(
  center: PublicCenter,
  locale: Locale,
  date = new Date(),
): string | null {
  if (center.weeklyHours.length === 0) return null;

  const [year, month, day] = getMadridDateStr(date).split("-").map(Number);
  if (!year || !month || !day) return null;

  const closures = center.closures ?? [];
  const openDays = new Set(center.weeklyHours.map((h) => h.dayOfWeek));

  for (let offset = 1; offset <= 60; offset += 1) {
    const candidateUtc = new Date(Date.UTC(year, month - 1, day + offset));
    const candidateStr = candidateUtc.toISOString().slice(0, 10);
    if (isDateWithinClosures(closures, candidateStr)) {
      continue;
    }

    if (!openDays.has(candidateUtc.getUTCDay())) {
      continue;
    }

    return formatNextOpeningLabel(candidateUtc, offset, locale);
  }

  return null;
}

/** Groups consecutive Mon–Sun days sharing identical hours into concise localized schedule rows. */
export function getCenterScheduleRows(
  center: PublicCenter,
): Array<{ day: LocalizedText; hours: LocalizedText }> {
  if (center.weeklyHours.length === 0) return [];

  const byDay = new Map(center.weeklyHours.map((h) => [h.dayOfWeek, `${h.open} – ${h.close}`]));
  const groups: Array<{ startDay: number; endDay: number; hoursText: string | null }> = [];

  for (const day of DISPLAY_DAY_ORDER) {
    const hoursText = byDay.get(day) ?? null;
    const prev = groups[groups.length - 1];
    if (prev && prev.hoursText === hoursText) {
      prev.endDay = day;
    } else {
      groups.push({ startDay: day, endDay: day, hoursText });
    }
  }

  return groups.map((group) => {
    const startName = WEEKDAY_NAMES[group.startDay]!;
    const endName = WEEKDAY_NAMES[group.endDay]!;
    const day: LocalizedText =
      group.startDay === group.endDay
        ? startName
        : {
            es: `${startName.es} – ${endName.es}`,
            en: `${startName.en} – ${endName.en}`,
          };

    const hours: LocalizedText = group.hoursText
      ? { es: group.hoursText, en: group.hoursText }
      : { es: "Cerrado", en: "Closed" };

    return { day, hours };
  });
}
