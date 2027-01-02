import {
  CANONICAL_PUBLIC_WEB_ORIGIN,
  type PublicCenter,
  type PublicTreatment,
} from "@in-and-out/domain";
import type { Locale } from "../i18n";
import {
  buildAbsoluteSeoUrl,
  buildBeautySalonNode,
  buildBreadcrumbListJsonLd,
} from "../localSeoJsonLd";
import { getLocaleBasePath } from "./customerSitePaths";
import { formatEuroPrice, getCategoryHref, getTreatmentsBasePath } from "./treatmentCatalogPaths";
import { resolveTreatmentImage } from "./treatmentSpecialties";

function truncateSeoText(text: string): string {
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}

/** Builds a high-CTR localized SEO `<title>` putting treatment name, Málaga, and price first. */
export function buildTreatmentSeoTitle(params: {
  title: string;
  effectivePrice: number;
  locale: Locale;
}): string {
  const priceText = params.effectivePrice > 0 ? ` · ${formatEuroPrice(params.effectivePrice)}` : "";
  return params.locale === "en"
    ? `${params.title} in Málaga${priceText} | In&Out Belleza`
    : `${params.title} en Málaga${priceText} | In&Out Belleza`;
}

/** Builds a concise meta description preserving treatment copy and adding Málaga/price context when space allows. */
export function buildTreatmentSeoDescription(params: {
  treatment: PublicTreatment;
  cleanDescription: string;
  title: string;
  type: string;
  effectivePrice?: number;
  locale: Locale;
}): string {
  const price = params.effectivePrice ?? params.treatment.promoPrice ?? params.treatment.price;
  const pricePart = price > 0 ? `${formatEuroPrice(price)} · ` : "";

  if (params.cleanDescription.length > 0) {
    if (params.cleanDescription.length <= 105) {
      const suffix =
        params.locale === "en"
          ? ` ${pricePart}${params.treatment.averageDuration} min at In&Out Belleza Málaga.`
          : ` ${pricePart}${params.treatment.averageDuration} min en In&Out Belleza Málaga.`;
      return truncateSeoText(`${params.cleanDescription}${suffix}`);
    }
    return truncateSeoText(params.cleanDescription);
  }

  return params.locale === "en"
    ? `${params.title} (${params.type}) in Málaga · ${pricePart}${params.treatment.averageDuration} min at In&Out Belleza.`
    : `${params.title} (${params.type}) en Málaga · ${pricePart}${params.treatment.averageDuration} min en In&Out Belleza.`;
}

function buildTreatmentBreadcrumbs(params: {
  treatment: PublicTreatment;
  title: string;
  serviceType: string;
  canonicalPath?: string;
  locale: Locale;
  origin: string;
}): Record<string, unknown> {
  return buildBreadcrumbListJsonLd(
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
        name: params.serviceType,
        path: getCategoryHref(params.treatment, params.locale),
      },
      ...(params.canonicalPath ? [{ name: params.title, path: params.canonicalPath }] : []),
    ],
    params.origin,
  );
}

/** Builds the `@graph` JSON-LD (`Service` + `BreadcrumbList`) for an individual treatment detail page. */
export function buildTreatmentServiceJsonLd(params: {
  treatment: PublicTreatment;
  title: string;
  serviceType: string;
  description: string;
  effectivePrice: number;
  canonicalPath?: string;
  locale?: Locale;
  centers?: readonly PublicCenter[];
  origin?: string;
}): Record<string, unknown> {
  const origin = params.origin ?? CANONICAL_PUBLIC_WEB_ORIGIN;
  const locale = params.locale ?? "es";
  const treatmentUrl = params.canonicalPath
    ? buildAbsoluteSeoUrl(params.canonicalPath, origin)
    : undefined;
  const imageUrl = buildAbsoluteSeoUrl(resolveTreatmentImage(params.treatment), origin);
  const providerLocations = (params.centers ?? []).map((center) =>
    buildBeautySalonNode(center, locale, origin),
  );

  const serviceNode: Record<string, unknown> = {
    "@type": "Service",
    name: params.title,
    serviceType: params.serviceType,
    description: params.description,
    image: imageUrl,
    ...(treatmentUrl ? { url: treatmentUrl } : {}),
    areaServed: { "@type": "City", name: "Málaga" },
    provider: {
      "@type": "BeautySalon",
      name: "In&Out Belleza Málaga",
      url: buildAbsoluteSeoUrl(getLocaleBasePath(locale), origin),
      ...(providerLocations.length > 0 ? { location: providerLocations } : {}),
    },
    offers: {
      "@type": "Offer",
      price: params.effectivePrice,
      priceCurrency: "EUR",
      ...(treatmentUrl ? { url: treatmentUrl } : {}),
      availability: params.treatment.canBookOnline
        ? "https://schema.org/InStock"
        : "https://schema.org/InStoreOnly",
    },
  };

  const breadcrumbs = buildTreatmentBreadcrumbs({
    treatment: params.treatment,
    title: params.title,
    serviceType: params.serviceType,
    canonicalPath: params.canonicalPath,
    locale,
    origin,
  });

  return {
    "@context": "https://schema.org",
    "@graph": [serviceNode, breadcrumbs],
  };
}
