import type { PublicBeautyParty } from "@in-and-out/domain";
import type { Locale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";

export const DEFAULT_BEAUTY_PARTY_IMAGE = "/assets/images/beauty-party.jpg";

function truncateSeoText(text: string): string {
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}

export function buildBeautyPartySeoDescription(params: {
  party: PublicBeautyParty;
  title: string;
  inclusions: string[];
  cleanDescription: string;
  locale: Locale;
}): string {
  if (params.inclusions.length > 0) {
    const joined = params.inclusions.join(" · ");
    const unitLabel = params.locale === "en" ? "guest" : "persona";
    const prefix = `${params.title} (${formatEuroPrice(params.party.price)} / ${unitLabel}): `;
    return truncateSeoText(`${prefix}${joined}`);
  }
  return truncateSeoText(params.cleanDescription);
}

export function buildBeautyPartyServiceJsonLd(params: {
  party: PublicBeautyParty;
  title: string;
  description: string;
  image: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: params.title,
    serviceType: "Beauty Party",
    description: params.description,
    image: params.image,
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
      price: params.party.price,
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
    },
  };
}
