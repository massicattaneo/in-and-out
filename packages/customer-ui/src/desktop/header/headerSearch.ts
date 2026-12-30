import type {
  HomeHighlights,
  PublicBeautyParty,
  PublicBonus,
  PublicProduct,
  PublicTreatment,
} from "@in-and-out/domain";
import {
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "../beautyPartyHelpers";
import type { CartItem } from "../cartStore";
import {
  formatHighlightExcerpt,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getLocalizedPromotionDescription,
  getLocalizedPromotionTitle,
  getNewsHref,
  resolveHighlightImage,
} from "../highlightHelpers";
import { COPY, type Locale, type LocalizedText } from "../i18n";
import { PROMO_ITEMS, SHOP_PRODUCTS } from "../mockCatalog";
import {
  getProductHref,
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductTitle,
  isProductPriceVisible,
  resolveProductImage,
} from "../productHelpers";
import {
  evaluateSmartSearchFields,
  tokenizeSearchQuery,
  type WeightedSearchField,
} from "../smartSearch";
import {
  getBonusHref,
  getLocaleBasePath,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
  resolveBonusImage,
  resolveTreatmentImage,
} from "../treatmentHelpers";

export interface HeaderSearchHit {
  id: string;
  title: string;
  meta: string;
  price?: number;
  image: string;
  href?: string;
  action: "navigate" | "add";
}

export interface HeaderSearchParams {
  query: string;
  locale: Locale;
  t: (text: LocalizedText) => string;
  treatments: PublicTreatment[];
  highlights: HomeHighlights;
  products: PublicProduct[];
  bonuses: PublicBonus[];
  beautyParties: PublicBeautyParty[];
  authenticated: boolean;
  apiBaseUrl?: string;
}

export const HEADER_SEARCH_QUICK_TAGS = [
  { es: "Hilo", en: "Threading" },
  { es: "Indiba", en: "Indiba" },
  { es: "Faciales", en: "Facials" },
  { es: "Natura Bissé", en: "Natura Bissé" },
] as const;

const MAX_HEADER_SEARCH_HITS = 6;

interface ScoredHeaderHit {
  hit: HeaderSearchHit;
  score: number;
  directMatch: boolean;
}

interface SearchQueryContext {
  rawQuery: string;
  tokens: readonly string[];
}

const w = (text: string | undefined, weight: number): WeightedSearchField => ({ text, weight });

function collectScoredHits<T>(
  items: readonly T[],
  ctx: SearchQueryContext,
  getFields: (item: T) => readonly WeightedSearchField[],
  toHit: (item: T, index: number) => HeaderSearchHit,
): ScoredHeaderHit[] {
  const results: ScoredHeaderHit[] = [];
  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx]!;
    const match = evaluateSmartSearchFields({
      query: ctx.rawQuery,
      tokens: ctx.tokens,
      fields: getFields(item),
    });
    if (match.score > 0) {
      results.push({ score: match.score, directMatch: match.directMatch, hit: toHit(item, idx) });
    }
  }
  return results;
}

function searchTreatmentHits(
  params: HeaderSearchParams,
  ctx: SearchQueryContext,
): ScoredHeaderHit[] {
  const { locale, t, treatments } = params;
  return collectScoredHits(
    treatments,
    ctx,
    (tr) => [
      w(getLocalizedTreatmentTitle(tr, locale), 3),
      w(tr.title, 2.8),
      w(tr.translations?.en.title, 2.4),
      w(getLocalizedTreatmentType(tr, locale), 1.8),
      w(tr.type, 1.6),
      w(getLocalizedTreatmentDescription(tr, locale), 1),
    ],
    (tr) => ({
      id: tr.id,
      title: getLocalizedTreatmentTitle(tr, locale),
      meta: `${getLocalizedTreatmentType(tr, locale)} · ${tr.averageDuration} ${t(COPY.categories.durationMin)}`,
      price: tr.promoPrice ?? tr.price,
      image: resolveTreatmentImage(tr),
      href: getTreatmentHref(tr, treatments, locale),
      action: "navigate",
    }),
  );
}

function searchLiveHighlightHits(
  params: HeaderSearchParams,
  ctx: SearchQueryContext,
): ScoredHeaderHit[] {
  const { locale, t, highlights, apiBaseUrl } = params;
  const promos = collectScoredHits(
    highlights.promotions,
    ctx,
    (p) => [
      w(getLocalizedPromotionTitle(p, locale), 3),
      w(p.title, 2.8),
      w(formatHighlightExcerpt(getLocalizedPromotionDescription(p, locale), p.title), 1),
      w(formatHighlightExcerpt(p.description, p.title), 0.9),
    ],
    (p) => ({
      id: p.id,
      title: getLocalizedPromotionTitle(p, locale),
      meta: p.discountPercent
        ? `${t(COPY.promos.promoBadge)} · -${p.discountPercent}%`
        : t(COPY.promos.promoMonthlyBadge),
      price: p.price,
      image: resolveHighlightImage(p.photo, "promotion", 0, apiBaseUrl),
      href: `${getLocaleBasePath(locale)}#promotions`,
      action: "navigate",
    }),
  );
  const news = collectScoredHits(
    highlights.news,
    ctx,
    (item) => [
      w(getLocalizedNewsTitle(item, locale), 3),
      w(item.title, 2.8),
      w(formatHighlightExcerpt(getLocalizedNewsDescription(item, locale), item.title), 1),
      w(formatHighlightExcerpt(item.description, item.title), 0.9),
    ],
    (item, idx) => ({
      id: item.id,
      title: getLocalizedNewsTitle(item, locale),
      meta: t(COPY.promos.newsBadge),
      image: resolveHighlightImage(item.photo, "news", idx, apiBaseUrl),
      href: getNewsHref(item, locale, highlights.news),
      action: "navigate",
    }),
  );
  return [...promos, ...news];
}

function searchHighlightHits(
  params: HeaderSearchParams,
  ctx: SearchQueryContext,
): ScoredHeaderHit[] {
  const { highlights, t } = params;
  if (highlights.promotions.length > 0 || highlights.news.length > 0) {
    return searchLiveHighlightHits(params, ctx);
  }
  return collectScoredHits(
    PROMO_ITEMS,
    ctx,
    (p) => [w(t(p.title), 3), w(t(p.subtitle), 1.5)],
    (p) => ({
      id: p.id,
      title: t(p.title),
      meta: t(p.tag),
      price: p.price,
      image: p.image,
      action: "add",
    }),
  );
}

function searchProductHits(params: HeaderSearchParams, ctx: SearchQueryContext): ScoredHeaderHit[] {
  const { locale, t, products, authenticated, apiBaseUrl } = params;
  if (products.length === 0) {
    return collectScoredHits(
      SHOP_PRODUCTS,
      ctx,
      (p) => [w(t(p.title), 3), w(p.brand, 2)],
      (p) => ({
        id: p.id,
        title: t(p.title),
        meta: p.brand,
        price: p.price,
        image: p.image,
        action: "add",
      }),
    );
  }
  return collectScoredHits(
    products,
    ctx,
    (p) => [
      w(getLocalizedProductTitle(p, locale), 3),
      w(p.title, 2.8),
      w(getLocalizedProductBrand(p, locale), 2),
      w(p.brand, 1.9),
      w(getLocalizedProductCategory(p, locale), 1.6),
    ],
    (p) => {
      const canSee = isProductPriceVisible(p, authenticated);
      const brand = getLocalizedProductBrand(p, locale);
      return {
        id: p.id,
        title: getLocalizedProductTitle(p, locale),
        meta: canSee ? brand : `${brand} · ${t(COPY.productsPage.membersOnlyBadge)}`,
        price: canSee ? (p.promoPrice ?? p.price) : undefined,
        image: resolveProductImage(p, apiBaseUrl),
        href: getProductHref(p, products, locale),
        action: "navigate",
      };
    },
  );
}

function searchBonusHits(params: HeaderSearchParams, ctx: SearchQueryContext): ScoredHeaderHit[] {
  const { locale, t, bonuses } = params;
  return collectScoredHits(
    bonuses,
    ctx,
    (bonus) => [
      w(getLocalizedBonusTitle(bonus, locale), 3),
      w(bonus.title, 2.8),
      w(getLocalizedBonusDescription(bonus, locale), 1),
      w(bonus.description, 0.9),
      w("bono bonos pack packs", 1.2),
      ...bonus.treatments.map((tr) => w(getLocalizedBonusTreatmentTitle(tr, locale), 1.8)),
    ],
    (bonus) => ({
      id: bonus.id,
      title: getLocalizedBonusTitle(bonus, locale),
      meta: `${t(COPY.nav.bonuses)} · ${bonus.totalSessions} ${
        bonus.totalSessions === 1
          ? t(COPY.bonusesPage.sessionSingle)
          : t(COPY.bonusesPage.sessionPlural)
      }`,
      price: bonus.price,
      image: resolveBonusImage(bonus),
      href: getBonusHref(bonus, bonuses, locale),
      action: "navigate",
    }),
  );
}

function searchBeautyPartyHits(
  params: HeaderSearchParams,
  ctx: SearchQueryContext,
): ScoredHeaderHit[] {
  const { locale, t, beautyParties, apiBaseUrl } = params;
  return collectScoredHits(
    beautyParties,
    ctx,
    (party) => [
      w(getLocalizedBeautyPartyTitle(party, locale), 3),
      w(party.title, 2.8),
      w(getLocalizedBeautyPartyDescription(party, locale), 1),
      w(party.description, 0.9),
      w("beauty party parties", 1.5),
    ],
    (party) => ({
      id: party.id,
      title: getLocalizedBeautyPartyTitle(party, locale),
      meta: `Beauty Party · ${t(COPY.partiesPage.perGuest)}`,
      price: party.price,
      image: resolveBeautyPartyImage(party, apiBaseUrl),
      href: getBeautyPartyHref(party, beautyParties, locale),
      action: "navigate",
    }),
  );
}

/** Computes up to six ranked catalog search results across treatments, bonuses, parties, highlights, and products. */
export function buildHeaderSearchHits(params: HeaderSearchParams): HeaderSearchHit[] {
  const tokens = tokenizeSearchQuery(params.query);
  if (tokens.length === 0) return [];
  const ctx: SearchQueryContext = { rawQuery: params.query, tokens };
  const allScored = [
    ...searchTreatmentHits(params, ctx),
    ...searchBonusHits(params, ctx),
    ...searchBeautyPartyHits(params, ctx),
    ...searchHighlightHits(params, ctx),
    ...searchProductHits(params, ctx),
  ];
  const hasDirectMatch = allScored.some((entry) => entry.directMatch);
  const candidates = hasDirectMatch ? allScored.filter((entry) => entry.directMatch) : allScored;
  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, MAX_HEADER_SEARCH_HITS).map((entry) => entry.hit);
}

/** Resolves a fallback catalog search selection into a cart item when no direct route exists. */
export function findFallbackCartItem(hitId: string): Omit<CartItem, "quantity"> | null {
  const promo = PROMO_ITEMS.find((p) => p.id === hitId);
  if (promo) {
    return {
      id: promo.id,
      kind: "treatment",
      title: promo.title,
      subtitle: promo.tag,
      price: promo.price,
      image: promo.image,
    };
  }
  const product = SHOP_PRODUCTS.find((p) => p.id === hitId);
  if (product) {
    return {
      id: product.id,
      kind: "product",
      title: product.title,
      subtitle: { es: product.brand, en: product.brand },
      price: product.price,
      image: product.image,
    };
  }
  return null;
}
