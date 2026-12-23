import type { PublicBonus } from "@in-and-out/domain";
import { formatEuroPrice } from "../treatmentHelpers";

export function computeBonusSavingsAmount(bonus: PublicBonus | undefined): number {
  if (!bonus || bonus.regularPrice === undefined || bonus.regularPrice <= bonus.price) {
    return 0;
  }
  return Math.round((bonus.regularPrice - bonus.price) * 100) / 100;
}

export function computeBonusDiscountPercent(bonus: PublicBonus | undefined): number {
  if (
    !bonus ||
    bonus.regularPrice === undefined ||
    bonus.regularPrice <= bonus.price ||
    bonus.regularPrice <= 0
  ) {
    return 0;
  }
  return Math.round(((bonus.regularPrice - bonus.price) / bonus.regularPrice) * 100);
}

export function computeBonusPerSessionPrice(bonus: PublicBonus | undefined): number | undefined {
  if (!bonus || bonus.totalSessions <= 1) return undefined;
  return Math.round((bonus.price / bonus.totalSessions) * 100) / 100;
}

export function selectRelatedBonuses(
  current: PublicBonus | undefined,
  allBonuses: PublicBonus[],
): PublicBonus[] {
  if (!current) return [];
  const sameType = current.treatments[0]?.type;
  const others = allBonuses.filter((b) => b.id !== current.id);
  const matching = sameType
    ? others.filter((b) => b.treatments.some((tr) => tr.type === sameType))
    : [];
  const rest = others.filter((b) => !matching.includes(b));
  return [...matching, ...rest].slice(0, 3);
}

export interface BonusSeoDescriptionParams {
  bonus: PublicBonus | undefined;
  cleanDescription: string;
  displayTitle: string;
  sessionsLabel: string;
  fallbackDescription: string;
}

export function formatBonusSeoDescription(params: BonusSeoDescriptionParams): string {
  const { bonus, cleanDescription, displayTitle, sessionsLabel, fallbackDescription } = params;
  if (!bonus) return fallbackDescription;
  if (cleanDescription) {
    return cleanDescription.length > 160
      ? `${cleanDescription.slice(0, 157).trimEnd()}...`
      : cleanDescription;
  }
  return `${displayTitle} · ${sessionsLabel} · ${formatEuroPrice(bonus.price)}`;
}

export interface BonusProductJsonLdParams {
  bonus: PublicBonus | undefined;
  displayTitle: string;
  description: string;
  imageSrc: string;
}

export function buildBonusProductJsonLd(
  params: BonusProductJsonLdParams,
): Record<string, unknown> | undefined {
  const { bonus, displayTitle, description, imageSrc } = params;
  if (!bonus) return undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: displayTitle,
    description,
    image: imageSrc,
    brand: {
      "@type": "Brand",
      name: "In&Out Belleza",
    },
    offers: {
      "@type": "Offer",
      price: bonus.price,
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
    },
  };
}
