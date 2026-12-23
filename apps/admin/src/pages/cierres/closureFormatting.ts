import {
  getAdminMadridParts,
  type AdminClosureCenterOption,
  type AdminClosureItem,
} from "@in-and-out/domain";

export type CenterClosureType = "bankHoliday" | "closure";
export type ClosureTypeFilter = "all" | CenterClosureType;

export function formatEsDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateSpan(fromDate: string, toDate: string): string {
  if (fromDate === toDate) return formatEsDate(fromDate);
  return `${formatEsDate(fromDate)} – ${formatEsDate(toDate)}`;
}

export function getTodayMadridIso(): string {
  return getAdminMadridParts(Date.now()).dateStr;
}

export function filterClosuresByQuery(
  items: readonly AdminClosureItem[],
  query: string,
): AdminClosureItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...items];
  return items.filter((item) => {
    const haystack = [item.description, item.centerLabel ?? "", item.fromDate, item.toDate]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function buildCenterColorMap(
  centers: readonly AdminClosureCenterOption[],
): Map<number, string> {
  const map = new Map<number, string>();
  for (const center of centers) {
    map.set(center.index, center.color);
  }
  return map;
}

export function resolveDefaultCenterIndexes(
  centers: readonly AdminClosureCenterOption[],
  activePhysicalCenters: readonly AdminClosureCenterOption[],
): number[] {
  const source = activePhysicalCenters.length > 0 ? activePhysicalCenters : centers;
  return source.map((center) => center.index);
}
