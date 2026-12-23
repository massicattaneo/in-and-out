import type { PublicBeautyParty, PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { getLocalizedBeautyPartyTitle } from "../beautyPartyHelpers";
import type { Locale } from "../i18n";
import {
  getCategoryHref,
  getLocalizedBonusTitle,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  type getTreatmentTypeTabs,
} from "../treatmentHelpers";

export interface TreatmentGroup {
  typeKey: string;
  label: string;
  href: string;
  items: PublicTreatment[];
}

export interface GroupTreatmentsParams {
  treatments: readonly PublicTreatment[];
  tabs: ReturnType<typeof getTreatmentTypeTabs>;
  tokens: readonly string[];
  locale: Locale;
}

export interface FilterBonusesParams {
  bonuses: readonly PublicBonus[];
  tokens: readonly string[];
  locale: Locale;
}

export interface FilterBeautyPartiesParams {
  parties: readonly PublicBeautyParty[];
  tokens: readonly string[];
  locale: Locale;
}

export interface PriceListOfferCatalogJsonLdParams {
  treatments: readonly PublicTreatment[];
  locale: Locale;
  name: string;
  description: string;
}

const SEARCH_STOP_WORDS = new Set([
  "de",
  "del",
  "con",
  "en",
  "y",
  "el",
  "la",
  "los",
  "las",
  "para",
  "por",
  "un",
  "una",
  "the",
  "and",
  "of",
  "with",
  "for",
]);

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function tokenizePriceListQuery(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const meaningful = rawTokens.filter((token) => !SEARCH_STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

function matchesSmartQuery(
  tokens: readonly string[],
  fields: readonly (string | undefined)[],
): boolean {
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

function indexTreatmentsByType(
  treatments: readonly PublicTreatment[],
): Map<string, PublicTreatment[]> {
  const byType = new Map<string, PublicTreatment[]>();
  for (const tr of treatments) {
    const list = byType.get(tr.type) ?? [];
    list.push(tr);
    byType.set(tr.type, list);
  }
  return byType;
}

function matchesTreatmentTokens(
  tr: PublicTreatment,
  tokens: readonly string[],
  locale: Locale,
): boolean {
  return matchesSmartQuery(tokens, [
    getLocalizedTreatmentTitle(tr, locale),
    getLocalizedTreatmentType(tr, locale),
    tr.title,
    tr.type,
    tr.translations?.en.title,
    tr.translations?.en.type,
    tr.description,
  ]);
}

export function groupTreatmentsByCategory(params: GroupTreatmentsParams): TreatmentGroup[] {
  const byType = indexTreatmentsByType(params.treatments);
  const groups: TreatmentGroup[] = [];

  for (const tab of params.tabs) {
    const sorted = (byType.get(tab.type) ?? [])
      .slice()
      .sort((a, b) => a.position - b.position || a.price - b.price);

    const filtered =
      params.tokens.length > 0
        ? sorted.filter((tr) => matchesTreatmentTokens(tr, params.tokens, params.locale))
        : sorted;

    if (filtered.length > 0) {
      groups.push({
        typeKey: tab.type,
        label: tab.displayType,
        href: getCategoryHref(tab, params.locale),
        items: filtered,
      });
    }
  }

  return groups;
}

export function filterBonusesByTokens(params: FilterBonusesParams): PublicBonus[] {
  if (params.tokens.length === 0) return [...params.bonuses];
  return params.bonuses.filter((bonus) =>
    matchesSmartQuery(params.tokens, [
      getLocalizedBonusTitle(bonus, params.locale),
      bonus.title,
      bonus.translations?.en.title,
      bonus.description,
      "bono bonos pack packs",
      ...bonus.treatments.flatMap((tr) => [tr.title, tr.type, tr.translations?.en.title]),
    ]),
  );
}

export function filterBeautyPartiesByTokens(
  params: FilterBeautyPartiesParams,
): PublicBeautyParty[] {
  if (params.tokens.length === 0) return [...params.parties];
  return params.parties.filter((party) =>
    matchesSmartQuery(params.tokens, [
      getLocalizedBeautyPartyTitle(party, params.locale),
      party.title,
      party.translations?.en.title,
      party.description,
      "beauty party parties",
    ]),
  );
}

export function buildPriceListOfferCatalogJsonLd(params: PriceListOfferCatalogJsonLdParams) {
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: params.name,
    description: params.description,
    itemListElement: params.treatments.slice(0, 40).map((tr) => ({
      "@type": "Offer",
      name: getLocalizedTreatmentTitle(tr, params.locale),
      priceCurrency: "EUR",
      price: tr.promoPrice !== undefined && tr.promoPrice < tr.price ? tr.promoPrice : tr.price,
    })),
  };
}
