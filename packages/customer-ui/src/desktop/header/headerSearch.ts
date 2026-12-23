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
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductTitle,
  getProductHref,
  isProductPriceVisible,
  resolveProductImage,
} from "../productHelpers";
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

function matchesQuery(query: string, candidates: readonly string[]): boolean {
  return candidates.some((candidate) => candidate.toLowerCase().includes(query));
}

function searchTreatmentHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, treatments } = params;
  return treatments
    .filter((tr) =>
      matchesQuery(query, [
        getLocalizedTreatmentTitle(tr, locale),
        getLocalizedTreatmentType(tr, locale),
        getLocalizedTreatmentDescription(tr, locale),
        tr.title,
        tr.type,
      ]),
    )
    .map((tr) => ({
      id: tr.id,
      title: getLocalizedTreatmentTitle(tr, locale),
      meta: `${getLocalizedTreatmentType(tr, locale)} · ${tr.averageDuration} ${t(COPY.categories.durationMin)}`,
      price: tr.promoPrice ?? tr.price,
      image: resolveTreatmentImage(tr),
      href: getTreatmentHref(tr, treatments, locale),
      action: "navigate",
    }));
}

function searchLivePromotionHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, highlights, apiBaseUrl } = params;
  return highlights.promotions
    .filter((promo) => {
      const title = getLocalizedPromotionTitle(promo, locale);
      const excerpt = formatHighlightExcerpt(
        getLocalizedPromotionDescription(promo, locale),
        title,
      );
      const esExcerpt = formatHighlightExcerpt(promo.description, promo.title);
      return matchesQuery(query, [title, promo.title, excerpt, esExcerpt]);
    })
    .map((promo) => ({
      id: promo.id,
      title: getLocalizedPromotionTitle(promo, locale),
      meta: promo.discountPercent
        ? `${t(COPY.promos.promoBadge)} · -${promo.discountPercent}%`
        : t(COPY.promos.promoMonthlyBadge),
      price: promo.price,
      image: resolveHighlightImage(promo.photo, "promotion", 0, apiBaseUrl),
      href: `${getLocaleBasePath(locale)}#promotions`,
      action: "navigate",
    }));
}

function searchLiveNewsHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, highlights, apiBaseUrl } = params;
  return highlights.news
    .filter((item) => {
      const title = getLocalizedNewsTitle(item, locale);
      const excerpt = formatHighlightExcerpt(getLocalizedNewsDescription(item, locale), title);
      const esExcerpt = formatHighlightExcerpt(item.description, item.title);
      return matchesQuery(query, [title, item.title, excerpt, esExcerpt]);
    })
    .map((item, idx) => ({
      id: item.id,
      title: getLocalizedNewsTitle(item, locale),
      meta: t(COPY.promos.newsBadge),
      image: resolveHighlightImage(item.photo, "news", idx, apiBaseUrl),
      href: getNewsHref(item, locale, highlights.news),
      action: "navigate",
    }));
}

function searchHighlightHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { highlights, t } = params;
  const hasLiveHighlights = highlights.promotions.length > 0 || highlights.news.length > 0;
  if (hasLiveHighlights) {
    return [...searchLivePromotionHits(params, query), ...searchLiveNewsHits(params, query)];
  }
  return PROMO_ITEMS.filter((promo) =>
    matchesQuery(query, [t(promo.title), t(promo.subtitle)]),
  ).map((promo) => ({
    id: promo.id,
    title: t(promo.title),
    meta: t(promo.tag),
    price: promo.price,
    image: promo.image,
    action: "add",
  }));
}

function searchProductHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, products, authenticated, apiBaseUrl } = params;
  if (products.length === 0) {
    return SHOP_PRODUCTS.filter((product) =>
      matchesQuery(query, [t(product.title), product.brand]),
    ).map((product) => ({
      id: product.id,
      title: t(product.title),
      meta: product.brand,
      price: product.price,
      image: product.image,
      action: "add",
    }));
  }
  return products
    .filter((product) =>
      matchesQuery(query, [
        getLocalizedProductTitle(product, locale),
        getLocalizedProductBrand(product, locale),
        getLocalizedProductCategory(product, locale),
        product.title,
        product.brand,
      ]),
    )
    .map((product) => {
      const canSeePrice = isProductPriceVisible(product, authenticated);
      const brand = getLocalizedProductBrand(product, locale);
      return {
        id: product.id,
        title: getLocalizedProductTitle(product, locale),
        meta: canSeePrice ? brand : `${brand} · ${t(COPY.productsPage.membersOnlyBadge)}`,
        price: canSeePrice ? (product.promoPrice ?? product.price) : undefined,
        image: resolveProductImage(product, apiBaseUrl),
        href: getProductHref(product, products, locale),
        action: "navigate",
      };
    });
}

function searchBonusHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, bonuses } = params;
  return bonuses
    .filter((bonus) => {
      const treatmentTitles = bonus.treatments.map((tr) =>
        getLocalizedBonusTreatmentTitle(tr, locale),
      );
      return matchesQuery(query, [
        getLocalizedBonusTitle(bonus, locale),
        bonus.title,
        getLocalizedBonusDescription(bonus, locale),
        bonus.description,
        ...treatmentTitles,
      ]);
    })
    .map((bonus) => ({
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
    }));
}

function searchBeautyPartyHits(params: HeaderSearchParams, query: string): HeaderSearchHit[] {
  const { locale, t, beautyParties, apiBaseUrl } = params;
  return beautyParties
    .filter((party) =>
      matchesQuery(query, [
        getLocalizedBeautyPartyTitle(party, locale),
        party.title,
        getLocalizedBeautyPartyDescription(party, locale),
        party.description,
        "beauty party",
      ]),
    )
    .map((party) => ({
      id: party.id,
      title: getLocalizedBeautyPartyTitle(party, locale),
      meta: `Beauty Party · ${t(COPY.partiesPage.perGuest)}`,
      price: party.price,
      image: resolveBeautyPartyImage(party, apiBaseUrl),
      href: getBeautyPartyHref(party, beautyParties, locale),
      action: "navigate",
    }));
}

/** Computes up to six ranked catalog search results across treatments, bonuses, parties, highlights, and products. */
export function buildHeaderSearchHits(params: HeaderSearchParams): HeaderSearchHit[] {
  const query = params.query.trim().toLowerCase();
  if (!query) return [];
  return [
    ...searchTreatmentHits(params, query),
    ...searchBonusHits(params, query),
    ...searchBeautyPartyHits(params, query),
    ...searchHighlightHits(params, query),
    ...searchProductHits(params, query),
  ].slice(0, MAX_HEADER_SEARCH_HITS);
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
