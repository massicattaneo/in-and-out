import {
  CANONICAL_PUBLIC_WEB_ORIGIN,
  canonicalizePublicWebOrigin,
  getCatalogBeautyPartyHref,
  getCatalogBonusHref,
  getCatalogNewsHref,
  getCatalogProductBrandSlug,
  getCatalogProductHref,
  getCatalogProductsBasePath,
  getCatalogTreatmentHref,
  getCatalogTreatmentsBasePath,
  getTreatmentCategorySlug,
  stripTrailingSlashes,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicNews,
  type PublicProduct,
  type PublicTreatment,
} from "@in-and-out/domain";

export const DEFAULT_SITE_ORIGIN = CANONICAL_PUBLIC_WEB_ORIGIN;

export type SitemapChangeFreq =
  "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export interface SitemapRoutePair {
  es: string;
  en: string;
  changefreq?: SitemapChangeFreq;
  priority?: string;
  lastmod?: string;
}

export interface SitemapCatalogInput {
  treatments?: readonly PublicTreatment[];
  products?: readonly PublicProduct[];
  bonuses?: readonly PublicBonus[];
  beautyParties?: readonly PublicBeautyParty[];
  news?: readonly PublicNews[];
}

export const STATIC_SITEMAP_ROUTES: readonly SitemapRoutePair[] = [
  { es: "/es", en: "/en", changefreq: "daily", priority: "1.0" },
  { es: "/es/centros/salitre", en: "/en/studios/salitre", changefreq: "monthly", priority: "0.9" },
  {
    es: "/es/centros/buenaventura",
    en: "/en/studios/buenaventura",
    changefreq: "monthly",
    priority: "0.9",
  },
  {
    es: "/es/centros/puertanueva",
    en: "/en/studios/puertanueva",
    changefreq: "monthly",
    priority: "0.9",
  },
  { es: "/es/tratamientos", en: "/en/treatments", changefreq: "weekly", priority: "0.9" },
  { es: "/es/productos", en: "/en/products", changefreq: "weekly", priority: "0.9" },
  { es: "/es/bonos", en: "/en/packs", changefreq: "weekly", priority: "0.8" },
  { es: "/es/regala-belleza", en: "/en/gift-beauty", changefreq: "monthly", priority: "0.8" },
  { es: "/es/beauty-parties", en: "/en/beauty-parties", changefreq: "weekly", priority: "0.8" },
  { es: "/es/reservar", en: "/en/book", changefreq: "weekly", priority: "0.8" },
  { es: "/es/novedades", en: "/en/news", changefreq: "weekly", priority: "0.7" },
  { es: "/es/comentarios", en: "/en/comments", changefreq: "weekly", priority: "0.7" },
  { es: "/es/fotos", en: "/en/photos", changefreq: "monthly", priority: "0.7" },
  { es: "/es/tarifa-de-precios", en: "/en/price-list", changefreq: "weekly", priority: "0.8" },
  {
    es: "/es/trabaja-con-nosotros",
    en: "/en/work-with-us",
    changefreq: "monthly",
    priority: "0.5",
  },
  { es: "/es/privacidad", en: "/en/privacy", changefreq: "yearly", priority: "0.3" },
  {
    es: "/es/terminos-y-condiciones",
    en: "/en/terms",
    changefreq: "yearly",
    priority: "0.3",
  },
];

/** Resolves and normalizes the public site origin for sitemap `<loc>` URLs. */
export function resolveSiteOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const candidates = [env.SITE_URL, env.WEB_ORIGIN, env.VITE_SITE_URL];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return canonicalizePublicWebOrigin(parsed.origin);
      }
    } catch {
      // Ignore malformed origin strings and fall back to default.
    }
  }
  return DEFAULT_SITE_ORIGIN;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildAbsoluteUrl(origin: string, routePath: string): string {
  const normalizedOrigin = stripTrailingSlashes(origin);
  const normalizedPath = routePath.startsWith("/") ? routePath : `/${routePath}`;
  return `${normalizedOrigin}${normalizedPath}`;
}

function formatSitemapLastMod(timestampMs: number): string | undefined {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return undefined;
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

function buildTreatmentSitemapRoutes(treatments: readonly PublicTreatment[]): SitemapRoutePair[] {
  const routes: SitemapRoutePair[] = [];
  const seenCategories = new Set<string>();

  for (const treatment of treatments) {
    const esSlug = getTreatmentCategorySlug(treatment, "es");
    const enSlug = getTreatmentCategorySlug(treatment, "en");
    if (!esSlug || !enSlug || seenCategories.has(esSlug)) continue;
    seenCategories.add(esSlug);
    routes.push({
      es: `${getCatalogTreatmentsBasePath("es")}/${esSlug}`,
      en: `${getCatalogTreatmentsBasePath("en")}/${enSlug}`,
      changefreq: "weekly",
      priority: "0.8",
    });
  }

  for (const treatment of treatments) {
    routes.push({
      es: getCatalogTreatmentHref(treatment, treatments, "es"),
      en: getCatalogTreatmentHref(treatment, treatments, "en"),
      changefreq: "weekly",
      priority: "0.7",
    });
  }

  return routes;
}

function buildProductSitemapRoutes(products: readonly PublicProduct[]): SitemapRoutePair[] {
  const routes: SitemapRoutePair[] = [];
  const seenBrands = new Set<string>();

  for (const product of products) {
    const esSlug = getCatalogProductBrandSlug(product, "es");
    const enSlug = getCatalogProductBrandSlug(product, "en");
    if (!esSlug || !enSlug || seenBrands.has(esSlug)) continue;
    seenBrands.add(esSlug);
    routes.push({
      es: `${getCatalogProductsBasePath("es")}/${esSlug}`,
      en: `${getCatalogProductsBasePath("en")}/${enSlug}`,
      changefreq: "weekly",
      priority: "0.8",
    });
  }

  for (const product of products) {
    routes.push({
      es: getCatalogProductHref(product, products, "es"),
      en: getCatalogProductHref(product, products, "en"),
      changefreq: "weekly",
      priority: "0.7",
    });
  }

  return routes;
}

function buildBonusSitemapRoutes(bonuses: readonly PublicBonus[]): SitemapRoutePair[] {
  return bonuses.map((bonus) => ({
    es: getCatalogBonusHref(bonus, bonuses, "es"),
    en: getCatalogBonusHref(bonus, bonuses, "en"),
    changefreq: "weekly",
    priority: "0.7",
  }));
}

function buildBeautyPartySitemapRoutes(
  beautyParties: readonly PublicBeautyParty[],
): SitemapRoutePair[] {
  return beautyParties.map((party) => ({
    es: getCatalogBeautyPartyHref(party, beautyParties, "es"),
    en: getCatalogBeautyPartyHref(party, beautyParties, "en"),
    changefreq: "monthly",
    priority: "0.7",
  }));
}

function buildNewsSitemapRoutes(news: readonly PublicNews[]): SitemapRoutePair[] {
  return news.map((item) => ({
    es: getCatalogNewsHref(item, news, "es"),
    en: getCatalogNewsHref(item, news, "en"),
    changefreq: "monthly",
    priority: "0.6",
    lastmod: formatSitemapLastMod(item.date),
  }));
}

/** Builds localized ES/EN sitemap pairs for dynamic catalog categories, products, treatments, parties, and news. */
export function buildDynamicSitemapRoutes(catalog: SitemapCatalogInput): SitemapRoutePair[] {
  return [
    ...buildTreatmentSitemapRoutes(catalog.treatments ?? []),
    ...buildProductSitemapRoutes(catalog.products ?? []),
    ...buildBonusSitemapRoutes(catalog.bonuses ?? []),
    ...buildBeautyPartySitemapRoutes(catalog.beautyParties ?? []),
    ...buildNewsSitemapRoutes(catalog.news ?? []),
  ];
}

/** Renders an XML sitemap with `xhtml:link` hreflang alternates for every localized route pair. */
export function renderSitemapXml(
  routes: readonly SitemapRoutePair[] = STATIC_SITEMAP_ROUTES,
  siteOrigin = DEFAULT_SITE_ORIGIN,
): string {
  const entries: string[] = [];
  const seenLocations = new Set<string>();

  for (const pair of routes) {
    const esUrl = buildAbsoluteUrl(siteOrigin, pair.es);
    const enUrl = buildAbsoluteUrl(siteOrigin, pair.en);

    for (const loc of [esUrl, enUrl]) {
      if (seenLocations.has(loc)) continue;
      seenLocations.add(loc);

      const lines = [
        "  <url>",
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <xhtml:link rel="alternate" hreflang="es" href="${escapeXml(esUrl)}" />`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(esUrl)}" />`,
      ];
      if (pair.lastmod) {
        lines.push(`    <lastmod>${escapeXml(pair.lastmod)}</lastmod>`);
      }
      if (pair.changefreq) {
        lines.push(`    <changefreq>${pair.changefreq}</changefreq>`);
      }
      if (pair.priority) {
        lines.push(`    <priority>${escapeXml(pair.priority)}</priority>`);
      }
      lines.push("  </url>");
      entries.push(lines.join("\n"));
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}
