import {
  CANONICAL_PUBLIC_WEB_ORIGIN,
  stripTrailingSlashes,
  type PublicCenter,
} from "@in-and-out/domain";
import { getCenterDisplayName, getCenterImage, getCenterMapsUrl } from "./centerHelpers";
import type { Locale } from "./i18n";
import { getCenterDetailHref, getLocaleBasePath } from "./treatments/customerSitePaths";
import type { TreatmentTypeTab } from "./treatments/treatmentSpecialties";
import { getCategoryHref } from "./treatments/treatmentCatalogPaths";

export interface SeoBreadcrumbItem {
  name: string;
  path: string;
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

const SCHEMA_WEEKDAYS: Record<number, string> = {
  0: "https://schema.org/Sunday",
  1: "https://schema.org/Monday",
  2: "https://schema.org/Tuesday",
  3: "https://schema.org/Wednesday",
  4: "https://schema.org/Thursday",
  5: "https://schema.org/Friday",
  6: "https://schema.org/Saturday",
};

const BRAND_SAME_AS = ["https://www.instagram.com/inandoutbelleza/"];

/** Resolves an absolute canonical URL for Schema.org JSON-LD fields. */
export function buildAbsoluteSeoUrl(
  pathOrUrl: string,
  origin: string = CANONICAL_PUBLIC_WEB_ORIGIN,
): string {
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  const base = stripTrailingSlashes(origin.trim() || CANONICAL_PUBLIC_WEB_ORIGIN);
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}

/** Builds a Schema.org `BreadcrumbList` node from ordered breadcrumb items. */
export function buildBreadcrumbListJsonLd(
  items: readonly SeoBreadcrumbItem[],
  origin: string = CANONICAL_PUBLIC_WEB_ORIGIN,
): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: buildAbsoluteSeoUrl(item.path, origin),
    })),
  };
}

/** Builds a Schema.org `FAQPage` node from localized question/answer pairs. */
export function buildFaqPageJsonLd(faqs: readonly SeoFaqItem[]): Record<string, unknown> {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

function formatPhoneE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("34")) return `+${digits}`;
  return `+34 ${phone.trim()}`;
}

function parseSpanishPostalAddress(address: string): Record<string, unknown> {
  const trimmed = address.trim();
  const postalMatch = trimmed.match(/\b(29\d{3})\b/);
  const postalCode = postalMatch?.[1];
  const streetAddress = trimmed
    .replace(/,?\s*29\d{3}.*$/i, "")
    .replace(/,?\s*M[áa]laga\s*$/i, "")
    .trim();

  return {
    "@type": "PostalAddress",
    streetAddress: streetAddress || trimmed,
    addressLocality: "Málaga",
    addressRegion: "Andalucía",
    ...(postalCode ? { postalCode } : {}),
    addressCountry: "ES",
  };
}

function buildOpeningHoursSpecification(center: PublicCenter): Record<string, unknown>[] {
  return center.weeklyHours.flatMap((entry) => {
    const dayOfWeek = SCHEMA_WEEKDAYS[entry.dayOfWeek];
    if (!dayOfWeek) return [];
    return [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek,
        opens: entry.open,
        closes: entry.close,
      },
    ];
  });
}

/** Builds a Schema.org `BeautySalon` node for a single Málaga studio. */
export function buildBeautySalonNode(
  center: PublicCenter,
  locale: Locale,
  origin: string = CANONICAL_PUBLIC_WEB_ORIGIN,
): Record<string, unknown> {
  const displayName = getCenterDisplayName(center);
  const studioPath = getCenterDetailHref(center.id, locale);
  const studioUrl = buildAbsoluteSeoUrl(studioPath, origin);
  const telephone = formatPhoneE164(center.phone || center.mobile);
  const lat = Number.parseFloat(center.google.latitude);
  const lng = Number.parseFloat(center.google.longitude);
  const openingHours = buildOpeningHoursSpecification(center);

  return {
    "@type": "BeautySalon",
    "@id": `${studioUrl}#salon`,
    name: `In&Out Belleza ${displayName}`,
    url: studioUrl,
    image: buildAbsoluteSeoUrl(getCenterImage(center.id), origin),
    priceRange: "€€",
    ...(telephone ? { telephone } : {}),
    address: parseSpanishPostalAddress(center.address),
    areaServed: {
      "@type": "City",
      name: "Málaga",
    },
    ...(Number.isFinite(lat) && Number.isFinite(lng)
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: lat,
            longitude: lng,
          },
        }
      : {}),
    hasMap: getCenterMapsUrl(center),
    ...(openingHours.length > 0 ? { openingHoursSpecification: openingHours } : {}),
    sameAs: BRAND_SAME_AS,
  };
}

/** Builds the Home page `@graph` JSON-LD declaring the organization and its 3 Málaga BeautySalons. */
export function buildHomeLocalSeoJsonLd(
  centers: readonly PublicCenter[],
  locale: Locale,
  origin: string = CANONICAL_PUBLIC_WEB_ORIGIN,
): Record<string, unknown> {
  const homeUrl = buildAbsoluteSeoUrl(getLocaleBasePath(locale), origin);
  const branchNodes = centers.map((center) => buildBeautySalonNode(center, locale, origin));

  const organizationNode: Record<string, unknown> = {
    "@type": "HealthAndBeautyBusiness",
    "@id": `${buildAbsoluteSeoUrl("/", origin)}#organization`,
    name: "In&Out Belleza Málaga",
    url: homeUrl,
    image: buildAbsoluteSeoUrl("/assets/images/hero-beauty.jpg", origin),
    priceRange: "€€",
    areaServed: {
      "@type": "City",
      name: "Málaga",
    },
    sameAs: BRAND_SAME_AS,
    ...(branchNodes.length > 0
      ? {
          subOrganization: branchNodes.map((node) => ({
            "@id": node["@id"],
          })),
        }
      : {}),
  };

  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode, ...branchNodes],
  };
}

/** Builds the `@graph` JSON-LD for a dedicated Málaga studio landing page. */
export function buildCenterDetailJsonLd(params: {
  center: PublicCenter;
  categories: readonly TreatmentTypeTab[];
  faqs: readonly SeoFaqItem[];
  locale: Locale;
  origin?: string;
}): Record<string, unknown> {
  const origin = params.origin ?? CANONICAL_PUBLIC_WEB_ORIGIN;
  const salonNode = buildBeautySalonNode(params.center, params.locale, origin);
  const displayName = getCenterDisplayName(params.center);
  const studioPath = getCenterDetailHref(params.center.id, params.locale);

  if (params.categories.length > 0) {
    salonNode.hasOfferCatalog = {
      "@type": "OfferCatalog",
      name:
        params.locale === "en"
          ? `Beauty treatments at In&Out ${displayName} Málaga`
          : `Tratamientos de belleza en In&Out ${displayName} Málaga`,
      itemListElement: params.categories.slice(0, 10).map((cat) => ({
        "@type": "OfferCatalog",
        name: cat.displayType,
        url: buildAbsoluteSeoUrl(getCategoryHref(cat, params.locale), origin),
      })),
    };
  }

  const breadcrumbs = buildBreadcrumbListJsonLd(
    [
      {
        name: params.locale === "en" ? "Home" : "Inicio",
        path: getLocaleBasePath(params.locale),
      },
      {
        name: `In&Out ${displayName}`,
        path: studioPath,
      },
    ],
    origin,
  );

  const graph: Record<string, unknown>[] = [salonNode, breadcrumbs];
  if (params.faqs.length > 0) {
    graph.push(buildFaqPageJsonLd(params.faqs));
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
