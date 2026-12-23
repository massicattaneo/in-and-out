import type { PublicBonus } from "@in-and-out/domain";
import { getBonusCategoryLabel } from "../cartHelpers";
import type { Locale } from "../i18n";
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

function matchesBonusTreatmentQuery(
  treatment: PublicBonus["treatments"][number],
  query: string,
  locale: Locale,
): boolean {
  const localizedTitle = getLocalizedBonusTreatmentTitle(treatment, locale).toLowerCase();
  const localizedType = getLocalizedBonusTreatmentType(treatment, locale).toLowerCase();
  return (
    localizedTitle.includes(query) ||
    localizedType.includes(query) ||
    (treatment.title?.toLowerCase().includes(query) ?? false) ||
    (treatment.type?.toLowerCase().includes(query) ?? false)
  );
}

function matchesBonusQuery(bonus: PublicBonus, query: string, locale: Locale): boolean {
  const titleMatch =
    getLocalizedBonusTitle(bonus, locale).toLowerCase().includes(query) ||
    bonus.title.toLowerCase().includes(query);
  if (titleMatch) return true;

  const descMatch =
    formatTreatmentDescription(getLocalizedBonusDescription(bonus, locale))
      .toLowerCase()
      .includes(query) ||
    formatTreatmentDescription(bonus.description).toLowerCase().includes(query);
  if (descMatch) return true;

  return bonus.treatments.some((tr) => matchesBonusTreatmentQuery(tr, query, locale));
}

export function filterBonusesCatalog(params: FilterBonusesParams): PublicBonus[] {
  const normalizedQuery = params.query.trim().toLowerCase();

  return params.bonuses.filter((bonus) => {
    if (params.category !== "all" && getBonusCategoryKey(bonus) !== params.category) {
      return false;
    }
    if (!normalizedQuery) return true;
    return matchesBonusQuery(bonus, normalizedQuery, params.locale);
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
