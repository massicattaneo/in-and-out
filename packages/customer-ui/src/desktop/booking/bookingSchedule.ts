import type { CustomerAccountOverview, PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { isServer } from "solid-js/web";
import { COPY, type Locale } from "../i18n";
import {
  normalizeSearchText,
  rankSmartSearchItems,
  type WeightedSearchField,
} from "../smartSearch";
import {
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";

export { normalizeSearchText };

const MADRID_TZ = "Europe/Madrid";

export const DEFAULT_PREVIEW_TREATMENTS_COUNT = 5;

export interface InitialBookingQuery {
  treatmentIds: string[];
  date: string | null;
  centerId: string | null;
  slotStart: number | null;
}

export interface DateChipParts {
  weekday: string;
  dayNumber: string;
  month: string;
  fullLabel: string;
  badge: { es: string; en: string } | null;
}

export function scrollElementBy(el: HTMLElement | undefined, delta: number): void {
  if (!el || typeof el.scrollBy !== "function") return;
  el.scrollBy({ left: delta, behavior: "smooth" });
}

export function scrollToSection(id: string): void {
  if (isServer || typeof document === "undefined") return;
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function isMobileViewport(): boolean {
  if (isServer || typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 1023px)").matches;
  }
  return window.innerWidth < 1024;
}

export function scrollToSectionAfterPaint(id: string): void {
  if (isServer || typeof window === "undefined") return;
  window.requestAnimationFrame(() => {
    scrollToSection(id);
  });
}

export function scrollWindowToTop(): void {
  if (isServer || typeof window === "undefined") return;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/** Formats a UTC Date as a `YYYY-MM-DD` string in `Europe/Madrid`. */
export function toMadridDateStr(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MADRID_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const lookup = new Map(parts.map((part) => [part.type, part.value]));
  return `${lookup.get("year")}-${lookup.get("month")}-${lookup.get("day")}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(Date.UTC(y!, m! - 1, d! + days, 12, 0, 0));
  const year = next.getUTCFullYear();
  const month = String(next.getUTCMonth() + 1).padStart(2, "0");
  const day = String(next.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0)).getUTCDay();
}

function collectOpenWeekdays(centers: readonly PublicCenter[]): Set<number> {
  const openWeekdays = new Set<number>();
  for (const center of centers) {
    for (const wh of center.weeklyHours) {
      openWeekdays.add(wh.dayOfWeek);
    }
  }
  return openWeekdays;
}

export function buildUpcomingWorkingDates(
  centers: readonly PublicCenter[],
  count = 14,
  baseDate = new Date(),
): string[] {
  const openWeekdays = collectOpenWeekdays(centers);
  const hasSchedule = openWeekdays.size > 0;
  const todayStr = toMadridDateStr(baseDate);
  const dates: string[] = [];

  for (let offset = 0; dates.length < count && offset < 45; offset += 1) {
    const candidate = addDaysToDateStr(todayStr, offset);
    const dow = getDayOfWeekFromDateStr(candidate);
    const isOpen = hasSchedule ? openWeekdays.has(dow) : dow !== 0;
    if (isOpen) {
      dates.push(candidate);
    }
  }

  return dates.length > 0 ? dates : [todayStr];
}

export function formatDateChipParts(
  dateStr: string,
  locale: Locale,
  todayStr: string,
  tomorrowStr: string,
): DateChipParts {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0));
  const loc = locale === "en" ? "en-GB" : "es-ES";
  const weekday = new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" })
    .format(dateObj)
    .replace(".", "");
  const month = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" })
    .format(dateObj)
    .replace(".", "");
  const fullLabel = new Intl.DateTimeFormat(loc, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(dateObj);

  const badge =
    dateStr === todayStr
      ? COPY.booking.todayLabel
      : dateStr === tomorrowStr
        ? COPY.booking.tomorrowLabel
        : null;

  return { weekday, dayNumber: String(d), month, fullLabel, badge };
}

function parseInitialTreatmentIds(params: URLSearchParams): string[] {
  const ids: string[] = [];
  const single = (params.get("tratamiento") ?? params.get("treatment"))?.trim();
  if (single) {
    ids.push(single);
  }
  const multi = (params.get("tratamientos") ?? params.get("treatments"))?.trim();
  if (!multi) return ids;

  for (const part of multi.split(",")) {
    const clean = part.trim();
    if (clean && !ids.includes(clean)) {
      ids.push(clean);
    }
  }
  return ids;
}

function parseIsoDateParam(raw: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

function parseSlotStartParam(raw: string | null): number | null {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function readInitialBookingQuery(search: string): InitialBookingQuery {
  const params = new URLSearchParams(search);
  const centerRaw = params.get("centro") ?? params.get("center");

  return {
    treatmentIds: parseInitialTreatmentIds(params),
    date: parseIsoDateParam(params.get("fecha") ?? params.get("date")),
    centerId: centerRaw?.trim() || null,
    slotStart: parseSlotStartParam(params.get("hora") ?? params.get("hour")),
  };
}

export function extractRepeatTreatments(
  overview: CustomerAccountOverview | null,
  onlineTreatments: readonly PublicTreatment[],
  limit = 4,
): PublicTreatment[] {
  if (!overview || overview.bookings.length === 0) return [];
  const byId = new Map<string, PublicTreatment>(onlineTreatments.map((tr) => [tr.id, tr]));
  const seen = new Set<string>();
  const result: PublicTreatment[] = [];

  for (const trId of overview.bookings.flatMap((booking) => booking.treatments)) {
    if (seen.has(trId)) continue;
    const found = byId.get(trId);
    if (!found) continue;
    seen.add(trId);
    result.push(found);
    if (result.length >= limit) break;
  }
  return result;
}

function buildTreatmentSearchFields(tr: PublicTreatment, locale: Locale): WeightedSearchField[] {
  return [
    { text: getLocalizedTreatmentTitle(tr, locale), weight: 3 },
    { text: tr.title, weight: 2.8 },
    { text: tr.translations?.en.title, weight: 2.4 },
    { text: getLocalizedTreatmentType(tr, locale), weight: 1.8 },
    { text: tr.type, weight: 1.6 },
    { text: tr.translations?.en.type, weight: 1.4 },
    { text: getLocalizedTreatmentDescription(tr, locale), weight: 1 },
  ];
}

export function filterOnlineTreatments(params: {
  treatments: readonly PublicTreatment[];
  searchQuery: string;
  activeCategory: string;
  locale: Locale;
}): PublicTreatment[] {
  const categoryFiltered =
    params.activeCategory === "all"
      ? params.treatments
      : params.treatments.filter((tr) => tr.type === params.activeCategory);

  return rankSmartSearchItems({
    items: categoryFiltered,
    query: params.searchQuery,
    getFields: (tr) => buildTreatmentSearchFields(tr, params.locale),
  });
}
