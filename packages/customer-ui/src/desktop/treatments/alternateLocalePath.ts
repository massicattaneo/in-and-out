import {
  stripTrailingSlashes,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicProduct,
  type PublicTreatment,
} from "@in-and-out/domain";
import {
  findBeautyPartyBySlug,
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
} from "../beautyPartyHelpers";
import type { Locale } from "../i18n";
import {
  findProductBrandBySlug,
  findProductBySlugs,
  getProductBrandHref,
  getProductHref,
  getProductsBasePath,
} from "../productHelpers";
import { findBonusBySlug, getBonusesBasePath, getBonusHref } from "./bonusCatalogPaths";
import {
  detectLocaleFromPath,
  getAccountBasePath,
  getBookingBasePath,
  getCareersBasePath,
  getCenterDetailHref,
  getCheckoutBasePath,
  getCommentsBasePath,
  getGiftBasePath,
  getGiftCardHref,
  getLocaleBasePath,
  getLoginBasePath,
  getNewsBasePath,
  getNewsletterBasePath,
  getPhotosBasePath,
  getPriceListBasePath,
  getPrivacyBasePath,
  getTermsBasePath,
} from "./customerSitePaths";
import {
  findTreatmentBySlugs,
  getCategoryHref,
  getTreatmentHref,
  getTreatmentsBasePath,
} from "./treatmentCatalogPaths";
import { findCategoryBySlug } from "./treatmentSpecialties";

export interface AlternateLocalePathParams {
  pathname: string;
  search: string;
  hash: string;
  targetLocale: Locale;
  treatments: readonly PublicTreatment[];
  products?: readonly PublicProduct[];
  beautyParties?: readonly PublicBeautyParty[];
  bonuses?: readonly PublicBonus[];
}

type PositionalAlternateLocaleArgs = [
  pathname: string,
  search: string,
  hash: string,
  targetLocale: Locale,
  treatments: readonly PublicTreatment[],
  products?: readonly PublicProduct[],
  beautyParties?: readonly PublicBeautyParty[],
  bonuses?: readonly PublicBonus[],
];

interface ResolvedAlternateLocaleContext {
  segments: readonly string[];
  currentLocale: Locale;
  targetLocale: Locale;
  treatments: readonly PublicTreatment[];
  products: readonly PublicProduct[];
  beautyParties: readonly PublicBeautyParty[];
  bonuses: readonly PublicBonus[];
}

const STATIC_SECTION_PATH_BUILDERS = new Map<string, (locale: Locale) => string>([
  ["regala-belleza", getGiftBasePath],
  ["regala", getGiftBasePath],
  ["gift-beauty", getGiftBasePath],
  ["gift", getGiftBasePath],
  ["acceso", getLoginBasePath],
  ["login", getLoginBasePath],
  ["registro", getLoginBasePath],
  ["register", getLoginBasePath],
  ["mi-cuenta", getAccountBasePath],
  ["account", getAccountBasePath],
  ["cesta", getCheckoutBasePath],
  ["checkout", getCheckoutBasePath],
  ["bag", getCheckoutBasePath],
  ["cart", getCheckoutBasePath],
  ["reservar", getBookingBasePath],
  ["book", getBookingBasePath],
  ["cita", getBookingBasePath],
  ["booking", getBookingBasePath],
  ["comentarios", getCommentsBasePath],
  ["opiniones", getCommentsBasePath],
  ["comments", getCommentsBasePath],
  ["reviews", getCommentsBasePath],
  ["fotos", getPhotosBasePath],
  ["galeria", getPhotosBasePath],
  ["photos", getPhotosBasePath],
  ["gallery", getPhotosBasePath],
  ["tarifa-de-precios", getPriceListBasePath],
  ["tarifas", getPriceListBasePath],
  ["precios", getPriceListBasePath],
  ["price-list", getPriceListBasePath],
  ["prices", getPriceListBasePath],
  ["trabaja-con-nosotros", getCareersBasePath],
  ["work-with-us", getCareersBasePath],
  ["careers", getCareersBasePath],
  ["privacidad", getPrivacyBasePath],
  ["privacy", getPrivacyBasePath],
  ["politica-de-privacidad", getPrivacyBasePath],
  ["privacy-policy", getPrivacyBasePath],
  ["terminos-y-condiciones", getTermsBasePath],
  ["terminos", getTermsBasePath],
  ["condiciones", getTermsBasePath],
  ["terms", getTermsBasePath],
  ["terms-and-conditions", getTermsBasePath],
  ["newsletter", getNewsletterBasePath],
]);

function resolveBonusAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const bonusSlug = ctx.segments[1];
  if (!bonusSlug) {
    return getBonusesBasePath(ctx.targetLocale);
  }
  const matched = findBonusBySlug(ctx.bonuses, bonusSlug, ctx.currentLocale);
  if (matched) {
    return getBonusHref(matched, ctx.bonuses, ctx.targetLocale);
  }
  return `${getBonusesBasePath(ctx.targetLocale)}/${bonusSlug}`;
}

function resolveGiftCardAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const giftId = ctx.segments[1];
  return giftId ? getGiftCardHref(giftId, ctx.targetLocale) : getGiftBasePath(ctx.targetLocale);
}

function resolveNewsAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const newsSlug = ctx.segments[1];
  const base = getNewsBasePath(ctx.targetLocale);
  return newsSlug ? `${base}/${newsSlug}` : base;
}

function resolveCenterAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const centerSlug = ctx.segments[1];
  if (!centerSlug) {
    return `${getLocaleBasePath(ctx.targetLocale)}#centers`;
  }
  return getCenterDetailHref(centerSlug, ctx.targetLocale);
}

function resolveTreatmentAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const categorySlug = ctx.segments[1];
  const treatmentSlug = ctx.segments[2];
  if (!categorySlug) {
    return getTreatmentsBasePath(ctx.targetLocale);
  }
  if (treatmentSlug) {
    const matched = findTreatmentBySlugs(
      ctx.treatments,
      categorySlug,
      treatmentSlug,
      ctx.currentLocale,
    );
    if (matched) {
      return getTreatmentHref(matched, ctx.treatments, ctx.targetLocale);
    }
  }
  const matchedCategory = findCategoryBySlug(ctx.treatments, categorySlug, ctx.currentLocale);
  if (!matchedCategory) {
    return getTreatmentsBasePath(ctx.targetLocale);
  }
  const categoryHref = getCategoryHref(matchedCategory, ctx.targetLocale);
  return treatmentSlug ? `${categoryHref}/${treatmentSlug}` : categoryHref;
}

function resolveProductAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const brandSlug = ctx.segments[1];
  const productSlug = ctx.segments[2];
  if (!brandSlug) {
    return getProductsBasePath(ctx.targetLocale);
  }
  if (productSlug) {
    const matched = findProductBySlugs(ctx.products, brandSlug, productSlug, ctx.currentLocale);
    if (matched) {
      return getProductHref(matched, ctx.products, ctx.targetLocale);
    }
  }
  const matchedBrand = findProductBrandBySlug(ctx.products, brandSlug, ctx.currentLocale);
  if (!matchedBrand) {
    return getProductsBasePath(ctx.targetLocale);
  }
  const brandHref = getProductBrandHref(matchedBrand, ctx.targetLocale);
  return productSlug ? `${brandHref}/${productSlug}` : brandHref;
}

function resolveBeautyPartyAlternatePath(ctx: ResolvedAlternateLocaleContext): string {
  const partySlug = ctx.segments[1];
  if (!partySlug) {
    return getBeautyPartiesBasePath(ctx.targetLocale);
  }
  const matched = findBeautyPartyBySlug(ctx.beautyParties, partySlug, ctx.currentLocale);
  if (matched) {
    return getBeautyPartyHref(matched, ctx.beautyParties, ctx.targetLocale);
  }
  return `${getBeautyPartiesBasePath(ctx.targetLocale)}/${partySlug}`;
}

const DYNAMIC_SECTION_PATH_RESOLVERS = new Map<
  string,
  (ctx: ResolvedAlternateLocaleContext) => string
>([
  ["bonos", resolveBonusAlternatePath],
  ["packs", resolveBonusAlternatePath],
  ["bonuses", resolveBonusAlternatePath],
  ["mi-tarjeta-regalo", resolveGiftCardAlternatePath],
  ["my-gift-card", resolveGiftCardAlternatePath],
  ["novedades", resolveNewsAlternatePath],
  ["news", resolveNewsAlternatePath],
  ["centros", resolveCenterAlternatePath],
  ["studios", resolveCenterAlternatePath],
  ["tratamientos", resolveTreatmentAlternatePath],
  ["treatments", resolveTreatmentAlternatePath],
  ["productos", resolveProductAlternatePath],
  ["products", resolveProductAlternatePath],
  ["beauty-parties", resolveBeautyPartyAlternatePath],
]);

function normalizeAlternateLocaleParams(
  args: [params: AlternateLocalePathParams] | PositionalAlternateLocaleArgs,
): AlternateLocalePathParams {
  if (args.length === 1) {
    return args[0];
  }
  const [pathname, search, hash, targetLocale, treatments, products, beautyParties, bonuses] = args;
  return { pathname, search, hash, targetLocale, treatments, products, beautyParties, bonuses };
}

function resolveAlternateBasePath(ctx: ResolvedAlternateLocaleContext): string {
  const section = ctx.segments[0];
  if (!section) {
    return getLocaleBasePath(ctx.targetLocale);
  }
  const staticBuilder = STATIC_SECTION_PATH_BUILDERS.get(section);
  if (staticBuilder) {
    return staticBuilder(ctx.targetLocale);
  }
  const dynamicResolver = DYNAMIC_SECTION_PATH_RESOLVERS.get(section);
  if (dynamicResolver) {
    return dynamicResolver(ctx);
  }
  return getLocaleBasePath(ctx.targetLocale);
}

/** Maps a current path (home, treatments, products, beauty parties, category, or detail) to its equivalent URL in `targetLocale`. */
export function buildAlternateLocalePath(
  ...args: [params: AlternateLocalePathParams] | PositionalAlternateLocaleArgs
): string {
  const params = normalizeAlternateLocaleParams(args);
  const cleanPath = stripTrailingSlashes(params.pathname) || "/";
  const segments = cleanPath.split("/").filter(Boolean);
  const currentLocale = detectLocaleFromPath(cleanPath);
  const withoutLocale = segments[0] === "es" || segments[0] === "en" ? segments.slice(1) : segments;

  const basePath = resolveAlternateBasePath({
    segments: withoutLocale,
    currentLocale,
    targetLocale: params.targetLocale,
    treatments: params.treatments,
    products: params.products ?? [],
    beautyParties: params.beautyParties ?? [],
    bonuses: params.bonuses ?? [],
  });

  return `${basePath}${params.search}${params.hash}`;
}
