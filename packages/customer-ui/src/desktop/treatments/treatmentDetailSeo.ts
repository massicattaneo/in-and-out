import type { PublicTreatment } from "@in-and-out/domain";
import type { Locale } from "../i18n";
import { resolveTreatmentImage } from "../treatmentHelpers";

function truncateSeoText(text: string): string {
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}

export function buildTreatmentSeoDescription(params: {
  treatment: PublicTreatment;
  cleanDescription: string;
  title: string;
  type: string;
  locale: Locale;
}): string {
  if (params.cleanDescription.length > 0) {
    return truncateSeoText(params.cleanDescription);
  }
  return params.locale === "en"
    ? `${params.title} (${params.type}) · ${params.treatment.averageDuration} min at In&Out Belleza Málaga.`
    : `${params.title} (${params.type}) · ${params.treatment.averageDuration} min en In&Out Belleza Málaga.`;
}

export function buildTreatmentServiceJsonLd(params: {
  treatment: PublicTreatment;
  title: string;
  serviceType: string;
  description: string;
  effectivePrice: number;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: params.title,
    serviceType: params.serviceType,
    description: params.description,
    image: resolveTreatmentImage(params.treatment),
    areaServed: {
      "@type": "City",
      name: "Málaga",
    },
    provider: {
      "@type": "BeautySalon",
      name: "In&Out Belleza",
    },
    offers: {
      "@type": "Offer",
      price: params.effectivePrice,
      priceCurrency: "EUR",
      availability: params.treatment.canBookOnline
        ? "https://schema.org/InStock"
        : "https://schema.org/InStoreOnly",
    },
  };
}
