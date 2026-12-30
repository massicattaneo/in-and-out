import type { PublicBonus } from "@in-and-out/domain";
import { getBonusCategoryLabel } from "../cartHelpers";
import type { Locale } from "../i18n";
import { rankSmartSearchItems, type WeightedSearchField } from "../smartSearch";
import {
  formatTreatmentDescription,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  getLocalizedBonusTreatmentType,
} from "../treatmentHelpers";

export interface BonusCategoryTab {
  key: string;
  label: string;
  count: number;
}

export interface BonusPricingSummary {
  savingsAmount: number;
  discountPct: number;
  perSessionPrice: number | undefined;
}

export interface FilterBonusesParams {
  bonuses: readonly PublicBonus[];
  category: string;
  query: string;
  locale: Locale;
}

export interface BonusesOfferCatalogJsonLdParams {
  bonuses: readonly PublicBonus[];
  locale: Locale;
  name: string;
  description: string;
}

export function getBonusCategoryKey(bonus: PublicBonus): string {
  return bonus.treatments.find((tr) => tr.type)?.type ?? "Otros";
}

export function computeBonusPricing(bonus: PublicBonus): BonusPricingSummary {
  const regularPrice = bonus.regularPrice;
  const hasSavings = regularPrice !== undefined && regularPrice > bonus.price;
  const savingsAmount = hasSavings ? Math.round((regularPrice - bonus.price) * 100) / 100 : 0;
  const discountPct =
    hasSavings && regularPrice > 0
      ? Math.round(((regularPrice - bonus.price) / regularPrice) * 100)
      : 0;
  const perSessionPrice =
    bonus.totalSessions > 1
      ? Math.round((bonus.price / bonus.totalSessions) * 100) / 100
      : undefined;

  return { savingsAmount, discountPct, perSessionPrice };
}

export function buildBonusCategoryTabs(
  bonuses: readonly PublicBonus[],
  locale: Locale,
): BonusCategoryTab[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const bonus of bonuses) {
    const key = getBonusCategoryKey(bonus);
    const label = getBonusCategoryLabel(bonus, locale);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { label, count: 1 });
    }
  }

  return Array.from(counts.entries())
    .map(([key, entry]) => ({ key, label: entry.label, count: entry.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function buildBonusSearchFields(bonus: PublicBonus, locale: Locale): WeightedSearchField[] {
  const fields: WeightedSearchField[] = [
    { text: getLocalizedBonusTitle(bonus, locale), weight: 3 },
    { text: bonus.title, weight: 2.8 },
    { text: bonus.translations?.en.title, weight: 2.4 },
    { text: formatTreatmentDescription(getLocalizedBonusDescription(bonus, locale)), weight: 1 },
    { text: formatTreatmentDescription(bonus.description), weight: 0.9 },
  ];
  for (const tr of bonus.treatments) {
    fields.push(
      { text: getLocalizedBonusTreatmentTitle(tr, locale), weight: 1.8 },
      { text: getLocalizedBonusTreatmentType(tr, locale), weight: 1.6 },
      { text: tr.title, weight: 1.6 },
      { text: tr.type, weight: 1.4 },
    );
  }
  return fields;
}

export function filterBonusesCatalog(params: FilterBonusesParams): PublicBonus[] {
  const categoryFiltered =
    params.category === "all"
      ? params.bonuses
      : params.bonuses.filter((bonus) => getBonusCategoryKey(bonus) === params.category);

  return rankSmartSearchItems({
    items: categoryFiltered,
    query: params.query,
    getFields: (bonus) => buildBonusSearchFields(bonus, params.locale),
  });
}

export function buildBonusesOfferCatalogJsonLd(params: BonusesOfferCatalogJsonLdParams) {
  if (params.bonuses.length === 0) return undefined;
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: params.name,
    description: params.description,
    itemListElement: params.bonuses.slice(0, 20).map((bonus) => ({
      "@type": "Offer",
      name: getLocalizedBonusTitle(bonus, params.locale),
      price: bonus.price,
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
    })),
  };
}
