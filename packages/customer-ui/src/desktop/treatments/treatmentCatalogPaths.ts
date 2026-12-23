import { formatEur, stripHtmlTags, type PublicTreatment } from "@in-and-out/domain";
import {
  getCatalogTreatmentsBasePath,
  getCatalogTreatmentHref,
  getCatalogTreatmentSlug,
  getTreatmentCategorySlug,
  slugifyCatalogText,
} from "@in-and-out/domain/catalogPaths";
import type { Locale } from "../i18n";
import type { TreatmentTypeTab } from "./treatmentSpecialties";

/** Normalizes arbitrary text into a clean URL-safe slug. */
export function slugifyText(value: string): string {
  return slugifyCatalogText(value);
}

/** Returns the localized treatments catalog index path (`/es/tratamientos` or `/en/treatments`). */
export function getTreatmentsBasePath(locale: Locale): string {
  return getCatalogTreatmentsBasePath(locale);
}

/** Converts a treatment category name into a clean URL-safe slug. */
export function slugifyCategory(value: string): string {
  return slugifyCatalogText(value);
}

/** Returns the URL slug for a treatment's category in the specified locale. */
export function getCategorySlugForLocale(
  treatment: Pick<PublicTreatment, "type" | "translations">,
  locale: Locale = "es",
): string {
  return getTreatmentCategorySlug(treatment, locale);
}

/** Returns the canonical category subpage href for a treatment or category summary in the given locale. */
export function getCategoryHref(
  target:
    Pick<PublicTreatment, "type" | "translations"> | Pick<TreatmentTypeTab, "esSlug" | "enSlug">,
  locale: Locale = "es",
): string {
  const slug =
    "esSlug" in target
      ? locale === "en"
        ? target.enSlug
        : target.esSlug
      : getCategorySlugForLocale(target, locale);
  return `${getTreatmentsBasePath(locale)}/${slug}`;
}

/** Returns a deterministic, collision-safe SEO slug for a treatment within its catalog for the given locale. */
export function getTreatmentSlug(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogTreatmentSlug(treatment, allTreatments, locale);
}

/** Returns the canonical SEO path for a treatment detail page in the given locale. */
export function getTreatmentHref(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogTreatmentHref(treatment, allTreatments, locale);
}

/** Finds a treatment matching category and treatment URL slugs (checking active locale first, then alternate locale and ID). */
export function findTreatmentBySlugs(
  treatments: readonly PublicTreatment[],
  categorySlug: string,
  treatmentSlug: string,
  locale: Locale = "es",
): PublicTreatment | undefined {
  const normalizedCategory = categorySlug.trim().toLowerCase();
  const normalizedTreatment = treatmentSlug.trim().toLowerCase();
  if (!normalizedCategory || !normalizedTreatment) return undefined;

  const altLocale: Locale = locale === "en" ? "es" : "en";

  const matchInLocale = (targetLocale: Locale) =>
    treatments.find((treatment) => {
      if (getCategorySlugForLocale(treatment, targetLocale) !== normalizedCategory) return false;
      return (
        getTreatmentSlug(treatment, treatments, targetLocale) === normalizedTreatment ||
        slugifyText(treatment.id) === normalizedTreatment
      );
    });

  return matchInLocale(locale) ?? matchInLocale(altLocale);
}

/** Strips legacy HTML markup and entities from treatment descriptions. */
export function formatTreatmentDescription(raw: string): string {
  return stripHtmlTags(raw, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns the treatment title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentTitle(
  treatment: Pick<PublicTreatment, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.title) {
    return treatment.translations.en.title;
  }
  return treatment.title;
}

/** Returns the treatment category label in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentType(
  treatment: Pick<PublicTreatment, "type" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.type) {
    return treatment.translations.en.type;
  }
  return treatment.type;
}

/** Returns the treatment description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentDescription(
  treatment: Pick<PublicTreatment, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.description !== undefined) {
    return treatment.translations.en.description;
  }
  return treatment.description;
}

/** Formats Euro price cleanly without trailing `,00` for whole numbers. */
export function formatEuroPrice(price: number): string {
  return formatEur(price, { decimals: "auto" });
}
