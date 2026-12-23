import type { NewsDetail, PublicNews } from "@in-and-out/domain";
import { formatHighlightExcerpt, getNewsItemSlug } from "../highlightHelpers";
import type { Locale } from "../i18n";

export function isNotFoundQueryError(err: unknown): boolean {
  if (!err || typeof err !== "object" || !("data" in err)) return false;
  return (err as { data?: { code?: string } }).data?.code === "NOT_FOUND";
}

export function collectNewsDetailSlugKeys(requestedSlug: string, resolved: NewsDetail): string[] {
  const allItems = [resolved.item, ...resolved.related];
  return [
    requestedSlug,
    resolved.slug,
    resolved.slugs?.es ?? "",
    resolved.slugs?.en ?? "",
    getNewsItemSlug(resolved.item, allItems, "es"),
    getNewsItemSlug(resolved.item, allItems, "en"),
  ].filter(Boolean);
}

export function resolveLocalizedNewsSlug(params: {
  detail: NewsDetail | null | undefined;
  item: PublicNews | undefined;
  related: PublicNews[];
  fallbackSlug: string;
  targetLocale: Locale;
}): string {
  const explicitSlug =
    params.targetLocale === "en" ? params.detail?.slugs?.en : params.detail?.slugs?.es;
  if (explicitSlug) return explicitSlug;
  if (!params.item) return params.fallbackSlug;
  return getNewsItemSlug(params.item, [params.item, ...params.related], params.targetLocale);
}

export function buildNewsDetailSeoDescription(params: {
  title: string;
  description: string;
  fallbackDescription: string;
}): string {
  if (!params.title) return params.fallbackDescription;
  const cleaned = formatHighlightExcerpt(params.description, params.title);
  if (!cleaned) return params.title;
  return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
}

export function buildNewsArticleJsonLd(params: {
  item: PublicNews;
  title: string;
  description: string;
  image: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: params.title,
    datePublished: new Date(params.item.date).toISOString(),
    description: params.description,
    image: params.image,
    publisher: {
      "@type": "BeautySalon",
      name: "In&Out Belleza",
    },
  };
}
