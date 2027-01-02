import { CANONICAL_PUBLIC_WEB_ORIGIN, type PublicTreatment } from "@in-and-out/domain";
import type { Locale } from "../i18n";
import {
  buildAbsoluteSeoUrl,
  buildBreadcrumbListJsonLd,
  buildFaqPageJsonLd,
  type SeoFaqItem,
} from "../localSeoJsonLd";
import { PRIMARY_CATEGORY_SEO_GUIDES, type CategorySeoGuide } from "./categorySeoGuidesPrimary";
import { SECONDARY_CATEGORY_SEO_GUIDES } from "./categorySeoGuidesSecondary";
import { WELLNESS_CATEGORY_SEO_GUIDES } from "./categorySeoGuidesWellness";
import { getLocaleBasePath } from "./customerSitePaths";
import {
  formatEuroPrice,
  getCategoryHref,
  getLocalizedTreatmentTitle,
  getTreatmentHref,
  getTreatmentsBasePath,
} from "./treatmentCatalogPaths";
import type { TreatmentTypeTab } from "./treatmentSpecialties";

const ALL_CATEGORY_SEO_GUIDES: Record<string, CategorySeoGuide> = {
  ...PRIMARY_CATEGORY_SEO_GUIDES,
  ...SECONDARY_CATEGORY_SEO_GUIDES,
  ...WELLNESS_CATEGORY_SEO_GUIDES,
};

function normalizeCategoryKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

/** Looks up the tailored editorial SEO guide for a MongoDB treatment `type`. */
export function findCategorySeoGuide(rawType: string): CategorySeoGuide | undefined {
  return ALL_CATEGORY_SEO_GUIDES[normalizeCategoryKey(rawType)];
}

/** Returns the lowest active price (`promoPrice ?? price`) across a list of treatments. */
export function findMinCategoryPrice(treatments: readonly PublicTreatment[]): number | undefined {
  let minPrice: number | undefined;
  for (const treatment of treatments) {
    const effective = treatment.promoPrice ?? treatment.price;
    if (effective <= 0) continue;
    if (minPrice === undefined || effective < minPrice) {
      minPrice = effective;
    }
  }
  return minPrice;
}

/** Builds a high-CTR localized SEO `<title>` with Málaga intent and starting price. */
export function buildCategorySeoTitle(params: {
  category: TreatmentTypeTab;
  minPrice?: number;
  locale: Locale;
}): string {
  const guide = findCategorySeoGuide(params.category.type);
  const basePrefix = guide
    ? guide.seoTitlePrefix[params.locale]
    : params.locale === "en"
      ? `${params.category.displayType} in Málaga`
      : `${params.category.displayType} en Málaga`;

  if (params.minPrice !== undefined) {
    const priceLabel =
      params.locale === "en"
        ? `From ${formatEuroPrice(params.minPrice)}`
        : `Desde ${formatEuroPrice(params.minPrice)}`;
    return `${basePrefix} · ${priceLabel} | In&Out Belleza`;
  }

  return `${basePrefix} | In&Out Belleza`;
}

/** Builds the visible localized H1 targeting `[Treatment] en Málaga` / `[Treatment] in Málaga`. */
export function buildCategoryHeading(category: TreatmentTypeTab, locale: Locale): string {
  const guide = findCategorySeoGuide(category.type);
  if (guide) {
    return guide.h1[locale];
  }
  return locale === "en"
    ? `${category.displayType} in Málaga`
    : `${category.displayType} en Málaga`;
}

/** Builds a localized meta description including starting price and Málaga studio coverage. */
export function buildCategorySeoDescription(params: {
  category: TreatmentTypeTab;
  minPrice?: number;
  locale: Locale;
}): string {
  const guide = findCategorySeoGuide(params.category.type);
  if (guide) {
    const summary = guide.metaSummary[params.locale];
    if (params.minPrice !== undefined && summary.length <= 135) {
      const priceSuffix =
        params.locale === "en"
          ? ` From ${formatEuroPrice(params.minPrice)}.`
          : ` Desde ${formatEuroPrice(params.minPrice)}.`;
      return `${summary}${priceSuffix}`;
    }
    return summary;
  }

  const pricePart =
    params.minPrice !== undefined
      ? params.locale === "en"
        ? ` from ${formatEuroPrice(params.minPrice)}`
        : ` desde ${formatEuroPrice(params.minPrice)}`
      : "";

  return params.locale === "en"
    ? `${params.category.displayType} in Málaga (${params.category.count} treatments${pricePart}). Book online at our Salitre, Buenaventura, and Puertanueva studios.`
    : `${params.category.displayType} en Málaga (${params.category.count} tratamientos${pricePart}). Reserva online en Salitre, Buenaventura y Puertanueva.`;
}

/** Returns localized FAQ entries for a treatment category, if configured. */
export function getCategoryFaqs(rawType: string, locale: Locale): SeoFaqItem[] {
  const guide = findCategorySeoGuide(rawType);
  if (!guide || guide.faqs.length === 0) return [];
  return guide.faqs.map((faq) => ({
    question: faq.question[locale],
    answer: faq.answer[locale],
  }));
}

function buildCategoryItemListJsonLd(params: {
  category: TreatmentTypeTab;
  categoryPath: string;
  categoryTreatments: readonly PublicTreatment[];
  allTreatments: readonly PublicTreatment[];
  locale: Locale;
  origin: string;
}): Record<string, unknown> {
  return {
    "@type": "ItemList",
    name: buildCategoryHeading(params.category, params.locale),
    url: buildAbsoluteSeoUrl(params.categoryPath, params.origin),
    numberOfItems: params.categoryTreatments.length,
    itemListElement: params.categoryTreatments.map((treatment, index) => {
      const effectivePrice = treatment.promoPrice ?? treatment.price;
      const treatmentPath = getTreatmentHref(treatment, params.allTreatments, params.locale);
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Service",
          name: getLocalizedTreatmentTitle(treatment, params.locale),
          url: buildAbsoluteSeoUrl(treatmentPath, params.origin),
          areaServed: { "@type": "City", name: "Málaga" },
          offers: {
            "@type": "Offer",
            price: effectivePrice,
            priceCurrency: "EUR",
          },
        },
      };
    }),
  };
}

/** Builds the `@graph` JSON-LD (`BreadcrumbList`, `ItemList`, and optional `FAQPage`) for a category page. */
export function buildCategoryJsonLd(params: {
  category: TreatmentTypeTab;
  categoryTreatments: readonly PublicTreatment[];
  allTreatments: readonly PublicTreatment[];
  locale: Locale;
  origin?: string;
}): Record<string, unknown> {
  const origin = params.origin ?? CANONICAL_PUBLIC_WEB_ORIGIN;
  const categoryPath = getCategoryHref(params.category, params.locale);
  const faqs = getCategoryFaqs(params.category.type, params.locale);

  const breadcrumbs = buildBreadcrumbListJsonLd(
    [
      {
        name: params.locale === "en" ? "Home" : "Inicio",
        path: getLocaleBasePath(params.locale),
      },
      {
        name: params.locale === "en" ? "Treatments" : "Tratamientos",
        path: getTreatmentsBasePath(params.locale),
      },
      {
        name: params.category.displayType,
        path: categoryPath,
      },
    ],
    origin,
  );

  const itemList = buildCategoryItemListJsonLd({
    category: params.category,
    categoryPath,
    categoryTreatments: params.categoryTreatments,
    allTreatments: params.allTreatments,
    locale: params.locale,
    origin,
  });

  const graph: Record<string, unknown>[] = [breadcrumbs, itemList];
  if (faqs.length > 0) {
    graph.push(buildFaqPageJsonLd(faqs));
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
