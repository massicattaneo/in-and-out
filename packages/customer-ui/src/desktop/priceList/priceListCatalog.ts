import type { PublicBeautyParty, PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { getLocalizedBeautyPartyTitle } from "../beautyPartyHelpers";
import type { Locale } from "../i18n";
import {
  evaluateSmartSearchFields,
  tokenizeSearchQuery,
  type WeightedSearchField,
} from "../smartSearch";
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

export function tokenizePriceListQuery(rawQuery: string): string[] {
  return tokenizeSearchQuery(rawQuery);
}

function filterItemsByWeightedTokens<T>(
  items: readonly T[],
  tokens: readonly string[],
  getFields: (item: T) => readonly WeightedSearchField[],
): T[] {
  if (tokens.length === 0) return [...items];
  const matched: Array<{ item: T; directMatch: boolean }> = [];
  let hasDirect = false;
  for (const item of items) {
    const result = evaluateSmartSearchFields({ tokens, fields: getFields(item) });
    if (result.score > 0) {
      if (result.directMatch) hasDirect = true;
      matched.push({ item, directMatch: result.directMatch });
    }
  }
  const filtered = hasDirect ? matched.filter((entry) => entry.directMatch) : matched;
  return filtered.map((entry) => entry.item);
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

function buildPriceListTreatmentFields(tr: PublicTreatment, locale: Locale): WeightedSearchField[] {
  return [
    { text: getLocalizedTreatmentTitle(tr, locale), weight: 3 },
    { text: tr.title, weight: 2.8 },
    { text: tr.translations?.en.title, weight: 2.4 },
    { text: getLocalizedTreatmentType(tr, locale), weight: 1.8 },
    { text: tr.type, weight: 1.6 },
    { text: tr.translations?.en.type, weight: 1.4 },
    { text: tr.description, weight: 1 },
  ];
}

export function groupTreatmentsByCategory(params: GroupTreatmentsParams): TreatmentGroup[] {
  const matchedTreatments = filterItemsByWeightedTokens(params.treatments, params.tokens, (tr) =>
    buildPriceListTreatmentFields(tr, params.locale),
  );
  const byType = indexTreatmentsByType(matchedTreatments);
  const groups: TreatmentGroup[] = [];

  for (const tab of params.tabs) {
    const items = (byType.get(tab.type) ?? [])
      .slice()
      .sort((a, b) => a.position - b.position || a.price - b.price);

    if (items.length > 0) {
      groups.push({
        typeKey: tab.type,
        label: tab.displayType,
        href: getCategoryHref(tab, params.locale),
        items,
      });
    }
  }

  return groups;
}

export function filterBonusesByTokens(params: FilterBonusesParams): PublicBonus[] {
  return filterItemsByWeightedTokens(params.bonuses, params.tokens, (bonus) => [
    { text: getLocalizedBonusTitle(bonus, params.locale), weight: 3 },
    { text: bonus.title, weight: 2.8 },
    { text: bonus.translations?.en.title, weight: 2.4 },
    { text: "bono bonos pack packs", weight: 1.5 },
    ...bonus.treatments.flatMap((tr) => [
      { text: tr.title, weight: 1.8 },
      { text: tr.type, weight: 1.6 },
      { text: tr.translations?.en.title, weight: 1.5 },
    ]),
    { text: bonus.description, weight: 1 },
  ]);
}

export function filterBeautyPartiesByTokens(
  params: FilterBeautyPartiesParams,
): PublicBeautyParty[] {
  return filterItemsByWeightedTokens(params.parties, params.tokens, (party) => [
    { text: getLocalizedBeautyPartyTitle(party, params.locale), weight: 3 },
    { text: party.title, weight: 2.8 },
    { text: party.translations?.en.title, weight: 2.4 },
    { text: "beauty party parties", weight: 1.5 },
    { text: party.description, weight: 1 },
  ]);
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
