import type { AppLocale } from "./locale.js";
import {
  getNewsItemSlug,
  slugifyCatalogText,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicNews,
  type PublicProduct,
  type PublicTreatment,
} from "./schemas/catalog.js";

export { getNewsItemSlug, slugifyCatalogText };

/** Resolves a localized value with Spanish fallback when English is missing. */
function pickLocalized(esValue: string, enValue: string | undefined, locale: AppLocale): string {
  return locale === "en" && enValue ? enValue : esValue;
}

/** Resolves a collision-safe slug for an item within an optional scope (such as category or brand). */
function resolveScopedSlug<T extends { id: string }>(
  item: T,
  allItems: readonly T[],
  getTitle: (entry: T) => string,
  getScope?: (entry: T) => string,
): string {
  const baseSlug = slugifyCatalogText(getTitle(item)) || slugifyCatalogText(item.id);
  const scope = getScope?.(item);
  const duplicates = allItems.filter((other) => {
    if (getScope && getScope(other) !== scope) return false;
    return (slugifyCatalogText(getTitle(other)) || slugifyCatalogText(other.id)) === baseSlug;
  });
  return duplicates.length > 1 ? `${baseSlug}-${slugifyCatalogText(item.id)}` : baseSlug;
}

/** Returns the localized treatments catalog index path (`/es/tratamientos` or `/en/treatments`). */
export function getCatalogTreatmentsBasePath(locale: AppLocale): string {
  return locale === "en" ? "/en/treatments" : "/es/tratamientos";
}

/** Returns the URL slug for a treatment's category in the specified locale. */
export function getTreatmentCategorySlug(
  treatment: Pick<PublicTreatment, "type" | "translations">,
  locale: AppLocale = "es",
): string {
  return slugifyCatalogText(pickLocalized(treatment.type, treatment.translations?.en.type, locale));
}

/** Returns a collision-safe SEO slug for a treatment within its category for the given locale. */
export function getCatalogTreatmentSlug(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return resolveScopedSlug(
    treatment,
    allTreatments,
    (entry) => pickLocalized(entry.title, entry.translations?.en.title, locale),
    (entry) => getTreatmentCategorySlug(entry, locale),
  );
}

/** Returns the canonical SEO path for a treatment detail page in the given locale. */
export function getCatalogTreatmentHref(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return `${getCatalogTreatmentsBasePath(locale)}/${getTreatmentCategorySlug(treatment, locale)}/${getCatalogTreatmentSlug(treatment, allTreatments, locale)}`;
}

/** Returns the localized products catalog index path (`/es/productos` or `/en/products`). */
export function getCatalogProductsBasePath(locale: AppLocale): string {
  return locale === "en" ? "/en/products" : "/es/productos";
}

/** Returns the URL slug for a product's brand in the specified locale. */
export function getCatalogProductBrandSlug(
  product: Pick<PublicProduct, "brand" | "translations">,
  locale: AppLocale = "es",
): string {
  return slugifyCatalogText(pickLocalized(product.brand, product.translations?.en.brand, locale));
}

/** Returns a collision-safe SEO slug for a product within its brand for the given locale. */
export function getCatalogProductSlug(
  product: Pick<PublicProduct, "id" | "title" | "brand" | "translations">,
  allProducts: readonly Pick<PublicProduct, "id" | "title" | "brand" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return resolveScopedSlug(
    product,
    allProducts,
    (entry) => pickLocalized(entry.title, entry.translations?.en.title, locale),
    (entry) => getCatalogProductBrandSlug(entry, locale),
  );
}

/** Returns the canonical SEO path for a product detail page in the given locale. */
export function getCatalogProductHref(
  product: Pick<PublicProduct, "id" | "title" | "brand" | "translations">,
  allProducts: readonly Pick<PublicProduct, "id" | "title" | "brand" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return `${getCatalogProductsBasePath(locale)}/${getCatalogProductBrandSlug(product, locale)}/${getCatalogProductSlug(product, allProducts, locale)}`;
}

/** Returns the localized beauty parties index path (`/es/beauty-parties` or `/en/beauty-parties`). */
export function getCatalogBeautyPartiesBasePath(locale: AppLocale): string {
  return locale === "en" ? "/en/beauty-parties" : "/es/beauty-parties";
}

/** Returns a collision-safe SEO slug for a beauty party in the given locale. */
export function getCatalogBeautyPartySlug(
  party: Pick<PublicBeautyParty, "id" | "title" | "translations">,
  allParties: readonly Pick<PublicBeautyParty, "id" | "title" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return resolveScopedSlug(party, allParties, (entry) =>
    pickLocalized(entry.title, entry.translations?.en.title, locale),
  );
}

/** Returns the canonical SEO path for a beauty party detail page in the given locale. */
export function getCatalogBeautyPartyHref(
  party: Pick<PublicBeautyParty, "id" | "title" | "translations">,
  allParties: readonly Pick<PublicBeautyParty, "id" | "title" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return `${getCatalogBeautyPartiesBasePath(locale)}/${getCatalogBeautyPartySlug(party, allParties, locale)}`;
}

/** Returns the localized news listing path (`/es/novedades` or `/en/news`). */
export function getCatalogNewsBasePath(locale: AppLocale): string {
  return locale === "en" ? "/en/news" : "/es/novedades";
}

/** Returns the canonical SEO detail path for a news article in the given locale. */
export function getCatalogNewsHref(
  item: Pick<PublicNews, "id" | "title" | "translations">,
  allNews: readonly Pick<PublicNews, "id" | "title" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return `${getCatalogNewsBasePath(locale)}/${getNewsItemSlug(item, allNews, locale)}`;
}

/** Returns the localized bonuses/packs index path (`/es/bonos` or `/en/packs`). */
export function getCatalogBonusesBasePath(locale: AppLocale): string {
  return locale === "en" ? "/en/packs" : "/es/bonos";
}

/** Returns a collision-safe SEO slug for a bonus pack in the given locale. */
export function getCatalogBonusSlug(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return resolveScopedSlug(bonus, allBonuses, (entry) =>
    pickLocalized(entry.title, entry.translations?.en.title, locale),
  );
}

/** Returns the canonical SEO path for a bonus pack detail page in the given locale. */
export function getCatalogBonusHref(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: AppLocale = "es",
): string {
  return `${getCatalogBonusesBasePath(locale)}/${getCatalogBonusSlug(bonus, allBonuses, locale)}`;
}
