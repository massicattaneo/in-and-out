import {
  stripHtmlTags,
  stripTrailingSlashes,
  type HomeHighlights,
  type PublicNews,
  type PublicPromotion,
} from "@in-and-out/domain";
import {
  getCatalogNewsHref,
  getNewsItemSlug as getCatalogNewsItemSlug,
} from "@in-and-out/domain/catalogPaths";
import type { Locale } from "./i18n";

const DEFAULT_PROMO_IMAGE = "/assets/images/promo-editorial.jpg";
const NEWS_FALLBACK_IMAGES = [
  "/assets/images/treatment-threading.jpg",
  "/assets/images/treatment-facial.jpg",
  "/assets/images/treatment-body.jpg",
] as const;

const HTML_ENTITY_MAP: Readonly<Record<string, string>> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&aacute;": "á",
  "&eacute;": "é",
  "&iacute;": "í",
  "&oacute;": "ó",
  "&uacute;": "ú",
  "&ntilde;": "ñ",
  "&uuml;": "ü",
  "&Aacute;": "Á",
  "&Eacute;": "É",
  "&Iacute;": "Í",
  "&Oacute;": "Ó",
  "&Uacute;": "Ú",
  "&Ntilde;": "Ñ",
  "&Uuml;": "Ü",
  "&iquest;": "¿",
  "&iexcl;": "¡",
  "&euro;": "€",
};

/** Decodes common HTML entities and strips HTML markup into clean plain text. */
export function decodeHighlightHtmlText(raw: string): string {
  return stripHtmlTags(raw, " ")
    .replace(
      /&(?:nbsp|amp|quot|#39|apos|lt|gt|aacute|eacute|iacute|oacute|uacute|ntilde|uuml|Aacute|Eacute|Iacute|Oacute|Uacute|Ntilde|Uuml|iquest|iexcl|euro);/g,
      (entity) => HTML_ENTITY_MAP[entity] ?? " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Extracts a concise plain-text excerpt from legacy HTML descriptions without duplicating leading headings. */
export function formatHighlightExcerpt(rawHtml: string, title = ""): string {
  const withoutLeadingHeading = rawHtml.replace(/^\s*<h[12][^>]*>[\s\S]*?<\/h[12]>/i, "");
  const cleaned = decodeHighlightHtmlText(withoutLeadingHeading);
  if (cleaned) return cleaned;
  const fallback = decodeHighlightHtmlText(rawHtml);
  if (fallback.toLowerCase() === title.trim().toLowerCase()) return "";
  return fallback;
}

export interface HighlightLink {
  href: string;
  label: string;
  external: boolean;
}

/** Extracts clean paragraphs and safe links from legacy HTML descriptions for modal rendering. */
export function extractHighlightBody(rawHtml: string): {
  paragraphs: string[];
  links: HighlightLink[];
} {
  const links: HighlightLink[] = [];
  const seenHrefs = new Set<string>();

  for (const match of rawHtml.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawHref = (match[1] ?? "").trim();
    if (
      !rawHref.startsWith("http://") &&
      !rawHref.startsWith("https://") &&
      !rawHref.startsWith("/")
    ) {
      continue;
    }
    if (seenHrefs.has(rawHref)) continue;
    seenHrefs.add(rawHref);
    const label = decodeHighlightHtmlText(match[2] ?? "") || rawHref;
    links.push({
      href: rawHref,
      label,
      external: rawHref.startsWith("http://") || rawHref.startsWith("https://"),
    });
  }

  const blockRaw = rawHtml
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<\/?(?:p|li|h[1-6]|div|br)\b[^>]*>/gi, "\n");

  const paragraphs = blockRaw
    .split("\n")
    .map((line) => decodeHighlightHtmlText(line))
    .filter(
      (line) => line.length > 0 && !line.startsWith("http://") && !line.startsWith("https://"),
    );

  return { paragraphs, links };
}

/** Resolves the fallback editorial image for a promotion or news card. */
export function getHighlightFallbackImage(kind: "promotion" | "news", index = 0): string {
  if (kind === "promotion") return DEFAULT_PROMO_IMAGE;
  return NEWS_FALLBACK_IMAGES[index % NEWS_FALLBACK_IMAGES.length] ?? DEFAULT_PROMO_IMAGE;
}

/** Resolves a MongoDB `photo` path using the server legacy media proxy or local editorial fallback. */
export function resolveHighlightImage(
  photo: string,
  kind: "promotion" | "news",
  index = 0,
  apiBaseUrl?: string,
): string {
  const trimmed = photo.trim();
  if (trimmed) {
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("/assets/")
    ) {
      return trimmed;
    }
    if (
      trimmed.startsWith("/google/drive/") ||
      trimmed.startsWith("/uploads/") ||
      trimmed.startsWith("/wp-uploads/")
    ) {
      const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
      return base ? `${base}${trimmed}` : trimmed;
    }
  }
  return getHighlightFallbackImage(kind, index);
}

/** Formats a UTC timestamp deterministically for both SSR and browser hydration. */
export function formatHighlightDate(timestampMs: number, locale: Locale): string {
  const formatter = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return formatter.format(new Date(timestampMs));
}

/** Returns the promotion title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedPromotionTitle(
  item: Pick<PublicPromotion, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.title) {
    return item.translations.en.title;
  }
  return item.title;
}

/** Returns the promotion HTML/text description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedPromotionDescription(
  item: Pick<PublicPromotion, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.description !== undefined) {
    return item.translations.en.description;
  }
  return item.description;
}

/** Returns a localized promotion badge label for treatments or products when an active promotion title is available. */
export function getLocalizedItemPromotionTitle(
  item: {
    promotionTitle?: string;
    promotionTranslations?: PublicPromotion["translations"];
  },
  locale: Locale,
): string | undefined {
  if (locale === "en" && item.promotionTranslations?.en.title) {
    return item.promotionTranslations.en.title;
  }
  return item.promotionTitle;
}

/** Returns the news article title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedNewsTitle(
  item: Pick<PublicNews, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.title) {
    return item.translations.en.title;
  }
  return item.title;
}

/** Returns the news article HTML/text description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedNewsDescription(
  item: Pick<PublicNews, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.description !== undefined) {
    return item.translations.en.description;
  }
  return item.description;
}

/** Returns a deterministic, collision-safe SEO slug for a news article in the given locale. */
export function getNewsItemSlug(
  item: Pick<PublicNews, "id" | "title" | "translations">,
  allNews: readonly Pick<PublicNews, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogNewsItemSlug(item, allNews, locale);
}

/** Returns the canonical SEO detail path (`/es/novedades/:slug` or `/en/news/:slug`) for a news article. */
export function getNewsHref(
  item: Pick<PublicNews, "id" | "title" | "translations">,
  locale: Locale = "es",
  allNews: readonly Pick<PublicNews, "id" | "title" | "translations">[] = [],
): string {
  return getCatalogNewsHref(item, allNews, locale);
}

export type HomeHighlightCardItem =
  | {
      kind: "promotion";
      featured: boolean;
      fallbackImage: string;
      promotion: PublicPromotion;
    }
  | {
      kind: "news";
      featured: boolean;
      fallbackImage: string;
      news: PublicNews;
    };

/** Returns true when a news publish timestamp falls within the past calendar month. */
export function isNewsWithinPastMonth(dateMs: number, nowMs = Date.now()): boolean {
  const cutoff = new Date(nowMs);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
  return dateMs >= cutoff.getTime();
}

/**
 * Builds up to 3 ordered home cards:
 * - Active monthly promotion(s), plus the latest news created in the past month when present (up to 3 total),
 * - Or 3 latest news when no promotions are active.
 */
export function buildHomeHighlightCards(
  highlights: HomeHighlights,
  nowMs = Date.now(),
): HomeHighlightCardItem[] {
  const promos = highlights.promotions.slice(0, 3);
  if (promos.length > 0) {
    const promoCards: HomeHighlightCardItem[] = promos.map((promotion, index) => ({
      kind: "promotion" as const,
      featured: index === 0,
      fallbackImage: getHighlightFallbackImage("promotion", index),
      promotion,
    }));
    if (promos.length < 3) {
      const recentNews = highlights.news.find((item) => isNewsWithinPastMonth(item.date, nowMs));
      if (recentNews) {
        promoCards.push({
          kind: "news" as const,
          featured: false,
          fallbackImage: getHighlightFallbackImage("news", 0),
          news: recentNews,
        });
      }
    }
    return promoCards;
  }

  return highlights.news.slice(0, 3).map((news, index) => ({
    kind: "news" as const,
    featured: index === 0,
    fallbackImage: getHighlightFallbackImage("news", index),
    news,
  }));
}

/** Computes responsive grid-span and mobile carousel slide classes for a highlight card. */
export function resolveHighlightCardSpanClass(params: {
  card: HomeHighlightCardItem;
  totalCards: number;
  hasPromoAndNewsPair: boolean;
}): string {
  const mobileSlide =
    params.totalCards > 1
      ? "w-[86vw] max-w-[360px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:shrink "
      : "";
  if (params.totalCards === 1) return "min-h-104 lg:col-span-12";
  if (params.hasPromoAndNewsPair) {
    return params.card.kind === "promotion"
      ? `${mobileSlide}min-h-96 sm:min-h-104 lg:col-span-8`
      : `${mobileSlide}min-h-96 sm:min-h-104 lg:col-span-4 lg:aspect-square`;
  }
  if (params.totalCards === 2) return `${mobileSlide}min-h-96 sm:min-h-104 lg:col-span-6`;
  return params.card.featured
    ? `${mobileSlide}min-h-96 sm:min-h-104 lg:col-span-6`
    : `${mobileSlide}min-h-96 sm:min-h-88 lg:col-span-3`;
}
