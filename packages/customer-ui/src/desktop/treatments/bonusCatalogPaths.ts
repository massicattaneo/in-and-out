import type { PublicBonus, PublicBonusTreatment } from "@in-and-out/domain";
import { getCatalogBonusHref, getCatalogBonusSlug } from "@in-and-out/domain/catalogPaths";
import type { Locale } from "../i18n";
import { getTreatmentFallbackImage } from "./treatmentSpecialties";

const DEFAULT_BONUS_IMAGE = "/assets/images/treatment-facial.jpg";

/** Returns the localized bonus packs catalog path (`/es/bonos` or `/en/packs`). */
export function getBonusesBasePath(locale: Locale): string {
  return locale === "en" ? "/en/packs" : "/es/bonos";
}

/** Returns a collision-safe SEO slug for a bonus pack in the given locale. */
export function getBonusSlug(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogBonusSlug(bonus, allBonuses, locale);
}

/** Returns the localized bonus detail path (`/es/bonos/:slug` or `/en/packs/:slug`). */
export function getBonusHref(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogBonusHref(bonus, allBonuses, locale);
}

/** Resolves a bonus pack from its URL slug (in either locale) or raw bonus ID. */
export function findBonusBySlug(
  bonuses: readonly PublicBonus[],
  slug: string,
  locale: Locale = "es",
): PublicBonus | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return undefined;
  const altLocale: Locale = locale === "en" ? "es" : "en";
  return (
    bonuses.find((b) => getBonusSlug(b, bonuses, locale).toLowerCase() === normalized) ??
    bonuses.find((b) => getBonusSlug(b, bonuses, altLocale).toLowerCase() === normalized) ??
    bonuses.find((b) => b.id.toLowerCase() === normalized)
  );
}

/** Returns the bonus pack title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBonusTitle(
  bonus: Pick<PublicBonus, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && bonus.translations?.en.title) {
    return bonus.translations.en.title;
  }
  return bonus.title;
}

/** Returns the bonus pack description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBonusDescription(
  bonus: Pick<PublicBonus, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && bonus.translations?.en.description !== undefined) {
    return bonus.translations.en.description;
  }
  return bonus.description;
}

/** Returns the localized title of a treatment included inside a bonus pack. */
export function getLocalizedBonusTreatmentTitle(
  item: PublicBonusTreatment,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.title) {
    return item.translations.en.title;
  }
  return item.title ?? item.id;
}

/** Returns the localized category type of a treatment included inside a bonus pack. */
export function getLocalizedBonusTreatmentType(item: PublicBonusTreatment, locale: Locale): string {
  if (locale === "en" && item.translations?.en.type) {
    return item.translations.en.type;
  }
  return item.type ?? "";
}

/** Resolves a safe editorial or remote image for a bonus pack based on its included treatments. */
export function resolveBonusImage(bonus: Pick<PublicBonus, "treatments">): string {
  for (const tr of bonus.treatments) {
    const photo = tr.photo?.trim() ?? "";
    if (
      photo.startsWith("http://") ||
      photo.startsWith("https://") ||
      photo.startsWith("/assets/")
    ) {
      return photo;
    }
  }
  const primaryType = bonus.treatments.find((tr) => tr.type)?.type ?? "";
  if (primaryType) {
    return getTreatmentFallbackImage(primaryType);
  }
  return DEFAULT_BONUS_IMAGE;
}
