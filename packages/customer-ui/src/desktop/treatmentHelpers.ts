import {
  formatEur,
  stripHtmlTags,
  stripTrailingSlashes,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicBonusTreatment,
  type PublicProduct,
  type PublicTreatment,
} from "@in-and-out/domain";
import {
  getCatalogBonusHref,
  getCatalogBonusSlug,
  getCatalogTreatmentsBasePath,
  getCatalogTreatmentHref,
  getCatalogTreatmentSlug,
  getTreatmentCategorySlug,
  slugifyCatalogText,
} from "@in-and-out/domain/catalogPaths";
import {
  findBeautyPartyBySlug,
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
} from "./beautyPartyHelpers";
import type { Locale, LocalizedText } from "./i18n";
import {
  findProductBrandBySlug,
  findProductBySlugs,
  getProductBrandHref,
  getProductHref,
  getProductsBasePath,
} from "./productHelpers";

export type TreatmentSpecialtyId = "threading" | "indiba" | "facials" | "body";

export interface TreatmentSpecialtySummary {
  id: TreatmentSpecialtyId;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  types: string[];
  count: number;
  promoCount: number;
}

export interface TreatmentTypeTab {
  type: string;
  displayType: string;
  slug: string;
  esSlug: string;
  enSlug: string;
  count: number;
  promoCount: number;
  image: string;
  fallbackImage: string;
  specialtyId: TreatmentSpecialtyId;
}

interface SpecialtyDefinition {
  id: TreatmentSpecialtyId;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  exactTypes: readonly string[];
}

const SPECIALTY_DEFINITIONS: readonly SpecialtyDefinition[] = [
  {
    id: "threading",
    title: { es: "Depilación con Hilo & Mirada", en: "Threading, Brows & Hair Removal" },
    description: {
      es: "Precisión milimétrica con hilo, nanobrows, microblading y depilación suave.",
      en: "Millimetric threading, nanobrows, microblading, and gentle hair removal.",
    },
    image: "/assets/images/treatment-threading.jpg",
    exactTypes: [
      "depilacion con hilo",
      "depilacion con cera",
      "depilacion electrica",
      "nanobrows",
      "microblading",
    ],
  },
  {
    id: "indiba",
    title: { es: "Indiba & Aparatología", en: "Indiba & Advanced Tech" },
    description: {
      es: "Radiofrecuencia regenerativa Indiba y LPG para firmeza y remodelación.",
      en: "Pro-ionic Indiba radiofrequency and LPG for firming and body sculpting.",
    },
    image: "/assets/images/treatment-indiba.jpg",
    exactTypes: ["radiofrecuencia indiba", "lpg"],
  },
  {
    id: "facials",
    title: { es: "Faciales de Autor", en: "Signature Facials" },
    description: {
      es: "Higiene profunda, Biologique Recherche y protocolos Natura Bissé.",
      en: "Deep cleansing, Biologique Recherche, and Natura Bissé rituals.",
    },
    image: "/assets/images/treatment-facial.jpg",
    exactTypes: ["faciales", "natura bisse", "biologique recherche"],
  },
  {
    id: "body",
    title: { es: "Corporales, Masajes & Beauty", en: "Body, Massage & Beauty" },
    description: {
      es: "Masajes relajantes, tratamientos corporales, belleza y rituales Beauty Day.",
      en: "Relaxing massages, body rituals, beauty treatments, and Beauty Day packs.",
    },
    image: "/assets/images/treatment-body.jpg",
    exactTypes: ["corporales", "masajes", "beauty", "beauty day"],
  },
];

function normalizeType(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

/** Maps a MongoDB treatment `type` to one of the four editorial specialty pillars. */
export function resolveTreatmentSpecialty(type: string): TreatmentSpecialtyId {
  const normalized = normalizeType(type);
  const direct = SPECIALTY_DEFINITIONS.find((def) => def.exactTypes.includes(normalized));
  if (direct) return direct.id;

  if (
    normalized.includes("hilo") ||
    normalized.includes("cera") ||
    normalized.includes("brow") ||
    normalized.includes("micro") ||
    normalized.includes("depil")
  ) {
    return "threading";
  }
  if (normalized.includes("indiba") || normalized.includes("lpg")) {
    return "indiba";
  }
  if (
    normalized.includes("facial") ||
    normalized.includes("natura") ||
    normalized.includes("biologique")
  ) {
    return "facials";
  }
  return "body";
}

/** Builds the four specialty cards with live counts derived from database treatments. */
export function buildTreatmentSpecialties(
  treatments: readonly PublicTreatment[],
): TreatmentSpecialtySummary[] {
  const grouped = new Map<
    TreatmentSpecialtyId,
    { count: number; promoCount: number; types: Set<string> }
  >();

  for (const def of SPECIALTY_DEFINITIONS) {
    grouped.set(def.id, { count: 0, promoCount: 0, types: new Set() });
  }

  for (const treatment of treatments) {
    const specialtyId = resolveTreatmentSpecialty(treatment.type);
    const bucket = grouped.get(specialtyId);
    if (!bucket) continue;
    bucket.count += 1;
    if (treatment.promoPrice !== undefined && treatment.promoPrice < treatment.price) {
      bucket.promoCount += 1;
    }
    bucket.types.add(treatment.type);
  }

  return SPECIALTY_DEFINITIONS.map((def) => {
    const bucket = grouped.get(def.id);
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      image: def.image,
      types: Array.from(bucket?.types ?? []),
      count: bucket?.count ?? 0,
      promoCount: bucket?.promoCount ?? 0,
    };
  });
}

/** Normalizes arbitrary text into a clean URL-safe slug. */
export function slugifyText(value: string): string {
  return slugifyCatalogText(value);
}

/** Detects the active locale from a URL pathname (`/en...` vs `/es...`). */
export function detectLocaleFromPath(pathname: string): Locale {
  if (
    pathname === "/en" ||
    pathname.startsWith("/en/") ||
    pathname === "/treatments" ||
    pathname.startsWith("/treatments/") ||
    pathname === "/products" ||
    pathname.startsWith("/products/") ||
    pathname === "/packs" ||
    pathname.startsWith("/packs/") ||
    pathname === "/bonuses" ||
    pathname.startsWith("/bonuses/") ||
    pathname === "/gift-beauty" ||
    pathname.startsWith("/gift-beauty/") ||
    pathname === "/gift" ||
    pathname.startsWith("/gift/") ||
    pathname === "/my-gift-card" ||
    pathname.startsWith("/my-gift-card/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/book" ||
    pathname.startsWith("/book/") ||
    pathname === "/booking" ||
    pathname.startsWith("/booking/") ||
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname === "/news" ||
    pathname.startsWith("/news/") ||
    pathname === "/work-with-us" ||
    pathname.startsWith("/work-with-us/") ||
    pathname === "/careers" ||
    pathname.startsWith("/careers/") ||
    pathname === "/privacy" ||
    pathname.startsWith("/privacy/") ||
    pathname === "/privacy-policy" ||
    pathname.startsWith("/privacy-policy/") ||
    pathname === "/terms" ||
    pathname.startsWith("/terms/") ||
    pathname === "/terms-and-conditions" ||
    pathname.startsWith("/terms-and-conditions/") ||
    pathname === "/comments" ||
    pathname.startsWith("/comments/") ||
    pathname === "/reviews" ||
    pathname.startsWith("/reviews/") ||
    pathname === "/checkout" ||
    pathname.startsWith("/checkout/") ||
    pathname === "/bag" ||
    pathname.startsWith("/bag/") ||
    pathname === "/cart" ||
    pathname.startsWith("/cart/")
  ) {
    return "en";
  }
  return "es";
}

/** Returns the localized home base path (`/es` or `/en`). */
export function getLocaleBasePath(locale: Locale): string {
  return `/${locale}`;
}

/** Returns the localized careers ("Trabaja con nosotros") path. */
export function getCareersBasePath(locale: Locale): string {
  return locale === "en" ? "/en/work-with-us" : "/es/trabaja-con-nosotros";
}

/** Returns the localized privacy policy path (`/es/privacidad` or `/en/privacy`). */
export function getPrivacyBasePath(locale: Locale): string {
  return locale === "en" ? "/en/privacy" : "/es/privacidad";
}

/** Returns the localized newsletter management path (`/es/newsletter` or `/en/newsletter`). */
export function getNewsletterBasePath(locale: Locale): string {
  return locale === "en" ? "/en/newsletter" : "/es/newsletter";
}

/** Returns the localized terms & conditions path (`/es/terminos-y-condiciones` or `/en/terms`). */
export function getTermsBasePath(locale: Locale): string {
  return locale === "en" ? "/en/terms" : "/es/terminos-y-condiciones";
}

/** Returns the localized news listing path (`/es/novedades` or `/en/news`). */
export function getNewsBasePath(locale: Locale): string {
  return locale === "en" ? "/en/news" : "/es/novedades";
}

/** Custom window event dispatched after a new customer review is submitted. */
export const REVIEW_SUBMITTED_EVENT = "inout:review-submitted";

/** Returns the localized client comments/reviews path (`/es/comentarios` or `/en/comments`). */
export function getCommentsBasePath(locale: Locale): string {
  return locale === "en" ? "/en/comments" : "/es/comentarios";
}

/** Returns the localized photo gallery path (`/es/fotos` or `/en/photos`). */
export function getPhotosBasePath(locale: Locale): string {
  return locale === "en" ? "/en/photos" : "/es/fotos";
}

/** Returns the localized live price list path (`/es/tarifa-de-precios` or `/en/price-list`). */
export function getPriceListBasePath(locale: Locale): string {
  return locale === "en" ? "/en/price-list" : "/es/tarifa-de-precios";
}

/** Returns the localized gift card creator path (`/es/regala-belleza` or `/en/gift-beauty`). */
export function getGiftBasePath(locale: Locale): string {
  return locale === "en" ? "/en/gift-beauty" : "/es/regala-belleza";
}

/** Returns the localized bonus packs catalog path (`/es/bonos` or `/en/packs`). */
export function getBonusesBasePath(locale: Locale): string {
  return locale === "en" ? "/en/packs" : "/es/bonos";
}

/** Returns a collision-safe SEO slug for a bonus pack in the given locale. */
export function getBonusSlug(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogBonusSlug(bonus, allBonuses, locale);
}

/** Returns the localized bonus detail path (`/es/bonos/:slug` or `/en/packs/:slug`). */
export function getBonusHref(
  bonus: Pick<PublicBonus, "id" | "title" | "translations">,
  allBonuses: readonly Pick<PublicBonus, "id" | "title" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogBonusHref(bonus, allBonuses, locale);
}

/** Resolves a bonus pack from its URL slug (in either locale) or raw bonus ID. */
export function findBonusBySlug(
  bonuses: readonly PublicBonus[],
  slug: string,
  locale: Locale = "es",
): PublicBonus | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return undefined;
  const altLocale: Locale = locale === "en" ? "es" : "en";
  return (
    bonuses.find((b) => getBonusSlug(b, bonuses, locale).toLowerCase() === normalized) ??
    bonuses.find((b) => getBonusSlug(b, bonuses, altLocale).toLowerCase() === normalized) ??
    bonuses.find((b) => b.id.toLowerCase() === normalized)
  );
}

/** Returns the localized gift card viewer base path (`/es/mi-tarjeta-regalo` or `/en/my-gift-card`). */
export function getGiftCardBasePath(locale: Locale): string {
  return locale === "en" ? "/en/my-gift-card" : "/es/mi-tarjeta-regalo";
}

/** Returns the localized gift card viewer URL for a specific gift ID. */
export function getGiftCardHref(giftId: string, locale: Locale): string {
  return `${getGiftCardBasePath(locale)}/${encodeURIComponent(giftId)}`;
}

/** Returns the localized login/auth path (`/es/acceso` or `/en/login`). */
export function getLoginBasePath(locale: Locale): string {
  return locale === "en" ? "/en/login" : "/es/acceso";
}

/** Returns the localized Sabadell checkout path (`/es/cesta` or `/en/checkout`). */
export function getCheckoutBasePath(locale: Locale): string {
  return locale === "en" ? "/en/checkout" : "/es/cesta";
}

/** Returns the localized online booking path (`/es/reservar` or `/en/book`). */
export function getBookingBasePath(locale: Locale): string {
  return locale === "en" ? "/en/book" : "/es/reservar";
}

/** Builds a localized online booking URL with optional preselected treatments or center. */
export function getBookingHref(
  locale: Locale,
  options: {
    treatmentIds?: readonly string[];
    centerId?: string | null;
    date?: string | null;
  } = {},
): string {
  const base = getBookingBasePath(locale);
  const params = new URLSearchParams();
  const cleanIds = (options.treatmentIds ?? []).map((id) => id.trim()).filter(Boolean);
  if (cleanIds.length === 1) {
    params.set("tratamiento", cleanIds[0]!);
  } else if (cleanIds.length > 1) {
    params.set("tratamientos", cleanIds.join(","));
  }
  if (options.centerId?.trim()) {
    params.set("centro", options.centerId.trim());
  }
  if (options.date?.trim()) {
    params.set("fecha", options.date.trim());
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Returns the localized customer account path (`/es/mi-cuenta` or `/en/account`). */
export function getAccountBasePath(locale: Locale): string {
  return locale === "en" ? "/en/account" : "/es/mi-cuenta";
}

/** Prevents open redirects by allowing only internal relative paths starting with a single `/`. */
export function sanitizeInternalRedirect(
  rawRedirect: string | null | undefined,
  fallback: string,
): string {
  if (!rawRedirect) return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

export interface GiftPdfPreviewParams {
  giftId?: string;
  name: string;
  treatmentIds: readonly string[];
  credit: number;
  locale: Locale;
  message?: string;
  download?: boolean;
}

/** Builds the backend PDF preview/download URL for a gift card configuration. */
export function buildGiftPdfPreviewUrl(
  apiBaseUrl: string | undefined,
  params: GiftPdfPreviewParams,
): string {
  const base = stripTrailingSlashes(apiBaseUrl ?? "");
  const search = new URLSearchParams();
  search.set("name", params.name.trim());
  search.set("credit", String(params.credit));
  search.set("lang", params.locale);
  for (const id of params.treatmentIds) {
    if (id.trim()) {
      search.append("cart", id.trim());
    }
  }
  if (params.message?.trim()) {
    search.set("message", params.message.trim());
  }
  if (params.download) {
    search.set("download", "1");
  }
  const giftId = encodeURIComponent(params.giftId ?? "preview");
  return `${base}/api/gift-pdf/${giftId}?${search.toString()}`;
}

export interface OrderPdfUrlParams {
  locale: Locale;
  download?: boolean;
  token?: string;
}

/** Builds the authenticated or token-signed order receipt PDF URL (`/api/order-pdf/:orderId`). */
export function buildOrderPdfUrl(
  apiBaseUrl: string | undefined,
  orderId: string,
  params: OrderPdfUrlParams,
): string {
  const base = stripTrailingSlashes(apiBaseUrl ?? "");
  const search = new URLSearchParams();
  search.set("lang", params.locale);
  if (params.download) {
    search.set("download", "1");
  }
  if (params.token?.trim()) {
    search.set("token", params.token.trim());
  }
  return `${base}/api/order-pdf/${encodeURIComponent(orderId)}?${search.toString()}`;
}

/** Builds the PNG QR code endpoint URL (`/api/qr-code/:id`) for studio check-in or order verification. */
export function buildQrCodeUrl(
  apiBaseUrl: string | undefined,
  subjectId: string,
  token?: string,
): string {
  const base = stripTrailingSlashes(apiBaseUrl ?? "");
  const encodedId = encodeURIComponent(subjectId);
  if (token?.trim()) {
    return `${base}/api/qr-code/${encodedId}?token=${encodeURIComponent(token.trim())}`;
  }
  return `${base}/api/qr-code/${encodedId}`;
}

/** Returns the localized treatments catalog index path (`/es/tratamientos` or `/en/treatments`). */
export function getTreatmentsBasePath(locale: Locale): string {
  return getCatalogTreatmentsBasePath(locale);
}

/** Converts a treatment category name into a clean URL-safe slug. */
export function slugifyCategory(value: string): string {
  return slugifyCatalogText(value);
}

/** Returns the URL slug for a treatment's category in the specified locale. */
export function getCategorySlugForLocale(
  treatment: Pick<PublicTreatment, "type" | "translations">,
  locale: Locale = "es",
): string {
  return getTreatmentCategorySlug(treatment, locale);
}

/** Returns the canonical category subpage href for a treatment or category summary in the given locale. */
export function getCategoryHref(
  target:
    Pick<PublicTreatment, "type" | "translations"> | Pick<TreatmentTypeTab, "esSlug" | "enSlug">,
  locale: Locale = "es",
): string {
  const slug =
    "esSlug" in target
      ? locale === "en"
        ? target.enSlug
        : target.esSlug
      : getCategorySlugForLocale(target, locale);
  return `${getTreatmentsBasePath(locale)}/${slug}`;
}

/** Returns a deterministic, collision-safe SEO slug for a treatment within its catalog for the given locale. */
export function getTreatmentSlug(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogTreatmentSlug(treatment, allTreatments, locale);
}

/** Returns the canonical SEO path for a treatment detail page in the given locale. */
export function getTreatmentHref(
  treatment: Pick<PublicTreatment, "id" | "title" | "type" | "translations">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return getCatalogTreatmentHref(treatment, allTreatments, locale);
}

/** Finds a treatment matching category and treatment URL slugs (checking active locale first, then alternate locale and ID). */
export function findTreatmentBySlugs(
  treatments: readonly PublicTreatment[],
  categorySlug: string,
  treatmentSlug: string,
  locale: Locale = "es",
): PublicTreatment | undefined {
  const normalizedCategory = categorySlug.trim().toLowerCase();
  const normalizedTreatment = treatmentSlug.trim().toLowerCase();
  if (!normalizedCategory || !normalizedTreatment) return undefined;

  const altLocale: Locale = locale === "en" ? "es" : "en";

  const matchInLocale = (targetLocale: Locale) =>
    treatments.find((treatment) => {
      if (getCategorySlugForLocale(treatment, targetLocale) !== normalizedCategory) return false;
      return (
        getTreatmentSlug(treatment, treatments, targetLocale) === normalizedTreatment ||
        slugifyText(treatment.id) === normalizedTreatment
      );
    });

  return matchInLocale(locale) ?? matchInLocale(altLocale);
}

/** Strips legacy HTML markup and entities from treatment descriptions. */
export function formatTreatmentDescription(raw: string): string {
  return stripHtmlTags(raw, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns the treatment title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentTitle(
  treatment: Pick<PublicTreatment, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.title) {
    return treatment.translations.en.title;
  }
  return treatment.title;
}

/** Returns the treatment category label in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentType(
  treatment: Pick<PublicTreatment, "type" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.type) {
    return treatment.translations.en.type;
  }
  return treatment.type;
}

/** Returns the treatment description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedTreatmentDescription(
  treatment: Pick<PublicTreatment, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && treatment.translations?.en.description !== undefined) {
    return treatment.translations.en.description;
  }
  return treatment.description;
}

/** Returns distinct treatment `type` categories sorted by treatment count descending. */
export function getTreatmentTypeTabs(
  treatments: readonly PublicTreatment[],
  locale: Locale = "es",
  apiBaseUrl?: string,
): TreatmentTypeTab[] {
  const buckets = new Map<
    string,
    { count: number; promoCount: number; enType?: string; photo?: string }
  >();
  for (const treatment of treatments) {
    const entry = buckets.get(treatment.type) ?? {
      count: 0,
      promoCount: 0,
      enType: treatment.translations?.en.type,
    };
    entry.count += 1;
    if (!entry.enType && treatment.translations?.en.type) {
      entry.enType = treatment.translations.en.type;
    }
    const candidatePhoto = treatment.photo.trim();
    if (!entry.photo && candidatePhoto) {
      entry.photo = candidatePhoto;
    }
    if (treatment.promoPrice !== undefined && treatment.promoPrice < treatment.price) {
      entry.promoCount += 1;
    }
    buckets.set(treatment.type, entry);
  }
  return Array.from(buckets.entries())
    .map(([type, info]) => {
      const specialtyId = resolveTreatmentSpecialty(type);
      const fallbackImage = getTreatmentFallbackImage(type);
      const image = info.photo
        ? resolveTreatmentImage({ photo: info.photo, type }, apiBaseUrl)
        : fallbackImage;
      const esSlug = slugifyCategory(type);
      const enSlug = slugifyCategory(info.enType ?? type);
      return {
        type,
        displayType: locale === "en" && info.enType ? info.enType : type,
        slug: locale === "en" ? enSlug : esSlug,
        esSlug,
        enSlug,
        count: info.count,
        promoCount: info.promoCount,
        image,
        fallbackImage,
        specialtyId,
      };
    })
    .sort((a, b) => b.count - a.count || a.displayType.localeCompare(b.displayType));
}

/** Finds the category tab metadata matching a URL slug in either locale. */
export function findCategoryBySlug(
  treatments: readonly PublicTreatment[],
  slug: string,
  locale: Locale = "es",
): TreatmentTypeTab | undefined {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return undefined;
  return getTreatmentTypeTabs(treatments, locale).find(
    (tab) =>
      tab.slug === normalizedSlug || tab.esSlug === normalizedSlug || tab.enSlug === normalizedSlug,
  );
}

/** Resolves the primary category URL slug for a given editorial specialty pillar. */
export function getPrimaryCategorySlugForSpecialty(
  treatments: readonly PublicTreatment[],
  specialtyId: TreatmentSpecialtyId,
  locale: Locale = "es",
): string | undefined {
  const tabs = getTreatmentTypeTabs(treatments, locale);
  const definition = SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId);
  if (definition) {
    for (const exactType of definition.exactTypes) {
      const match = tabs.find((tab) => normalizeType(tab.type) === exactType);
      if (match) return match.slug;
    }
  }
  return tabs.find((tab) => tab.specialtyId === specialtyId)?.slug;
}

/** Maps a current path (home, treatments, products, beauty parties, category, or detail) to its equivalent URL in `targetLocale`. */
export function buildAlternateLocalePath(
  pathname: string,
  search: string,
  hash: string,
  targetLocale: Locale,
  treatments: readonly PublicTreatment[],
  products: readonly PublicProduct[] = [],
  beautyParties: readonly PublicBeautyParty[] = [],
  bonuses: readonly PublicBonus[] = [],
): string {
  const cleanPath = stripTrailingSlashes(pathname) || "/";
  const segments = cleanPath.split("/").filter(Boolean);
  const currentLocale = detectLocaleFromPath(cleanPath);

  const withoutLocale = segments[0] === "es" || segments[0] === "en" ? segments.slice(1) : segments;

  if (withoutLocale.length === 0) {
    return `${getLocaleBasePath(targetLocale)}${search}${hash}`;
  }

  const section = withoutLocale[0];
  if (section === "bonos" || section === "packs" || section === "bonuses") {
    const bonusSlug = withoutLocale[1];
    if (bonusSlug) {
      const matched = findBonusBySlug(bonuses, bonusSlug, currentLocale);
      if (matched) {
        return `${getBonusHref(matched, bonuses, targetLocale)}${search}${hash}`;
      }
      return `${getBonusesBasePath(targetLocale)}/${bonusSlug}${search}${hash}`;
    }
    return `${getBonusesBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "regala-belleza" ||
    section === "regala" ||
    section === "gift-beauty" ||
    section === "gift"
  ) {
    return `${getGiftBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "mi-tarjeta-regalo" || section === "my-gift-card") {
    const giftId = withoutLocale[1];
    return giftId
      ? `${getGiftCardHref(giftId, targetLocale)}${search}${hash}`
      : `${getGiftBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "acceso" ||
    section === "login" ||
    section === "registro" ||
    section === "register"
  ) {
    return `${getLoginBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "mi-cuenta" || section === "account") {
    return `${getAccountBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "cesta" || section === "checkout" || section === "bag" || section === "cart") {
    return `${getCheckoutBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "reservar" || section === "book" || section === "cita" || section === "booking") {
    return `${getBookingBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "novedades" || section === "news") {
    const newsSlug = withoutLocale[1];
    return newsSlug
      ? `${getNewsBasePath(targetLocale)}/${newsSlug}${search}${hash}`
      : `${getNewsBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "comentarios" ||
    section === "opiniones" ||
    section === "comments" ||
    section === "reviews"
  ) {
    return `${getCommentsBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "fotos" ||
    section === "galeria" ||
    section === "photos" ||
    section === "gallery"
  ) {
    return `${getPhotosBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "tarifa-de-precios" ||
    section === "tarifas" ||
    section === "precios" ||
    section === "price-list" ||
    section === "prices"
  ) {
    return `${getPriceListBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "trabaja-con-nosotros" || section === "work-with-us" || section === "careers") {
    return `${getCareersBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "privacidad" ||
    section === "privacy" ||
    section === "politica-de-privacidad" ||
    section === "privacy-policy"
  ) {
    return `${getPrivacyBasePath(targetLocale)}${search}${hash}`;
  }

  if (
    section === "terminos-y-condiciones" ||
    section === "terminos" ||
    section === "condiciones" ||
    section === "terms" ||
    section === "terms-and-conditions"
  ) {
    return `${getTermsBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "newsletter") {
    return `${getNewsletterBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "tratamientos" || section === "treatments") {
    const categorySlug = withoutLocale[1];
    const treatmentSlug = withoutLocale[2];

    if (categorySlug && treatmentSlug) {
      const matched = findTreatmentBySlugs(treatments, categorySlug, treatmentSlug, currentLocale);
      if (matched) {
        return `${getTreatmentHref(matched, treatments, targetLocale)}${search}${hash}`;
      }
      const matchedCategory = findCategoryBySlug(treatments, categorySlug, currentLocale);
      if (matchedCategory) {
        return `${getCategoryHref(matchedCategory, targetLocale)}/${treatmentSlug}${search}${hash}`;
      }
    } else if (categorySlug) {
      const matchedCategory = findCategoryBySlug(treatments, categorySlug, currentLocale);
      if (matchedCategory) {
        return `${getCategoryHref(matchedCategory, targetLocale)}${search}${hash}`;
      }
    }

    return `${getTreatmentsBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "productos" || section === "products") {
    const brandSlug = withoutLocale[1];
    const productSlug = withoutLocale[2];

    if (brandSlug && productSlug) {
      const matched = findProductBySlugs(products, brandSlug, productSlug, currentLocale);
      if (matched) {
        return `${getProductHref(matched, products, targetLocale)}${search}${hash}`;
      }
      const matchedBrand = findProductBrandBySlug(products, brandSlug, currentLocale);
      if (matchedBrand) {
        return `${getProductBrandHref(matchedBrand, targetLocale)}/${productSlug}${search}${hash}`;
      }
    } else if (brandSlug) {
      const matchedBrand = findProductBrandBySlug(products, brandSlug, currentLocale);
      if (matchedBrand) {
        return `${getProductBrandHref(matchedBrand, targetLocale)}${search}${hash}`;
      }
    }

    return `${getProductsBasePath(targetLocale)}${search}${hash}`;
  }

  if (section === "beauty-parties") {
    const partySlug = withoutLocale[1];
    if (partySlug) {
      const matched = findBeautyPartyBySlug(beautyParties, partySlug, currentLocale);
      if (matched) {
        return `${getBeautyPartyHref(matched, beautyParties, targetLocale)}${search}${hash}`;
      }
      return `${getBeautyPartiesBasePath(targetLocale)}/${partySlug}${search}${hash}`;
    }
    return `${getBeautyPartiesBasePath(targetLocale)}${search}${hash}`;
  }

  return `${getLocaleBasePath(targetLocale)}${search}${hash}`;
}

/** Returns the local editorial fallback image for a treatment category `type`. */
export function getTreatmentFallbackImage(type: string): string {
  const specialtyId = resolveTreatmentSpecialty(type);
  return (
    SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId)?.image ??
    "/assets/images/treatment-facial.jpg"
  );
}

/** Returns a safe image URL for a treatment (supporting DB `/uploads/` and `/google/drive/` paths) with editorial fallback. */
export function resolveTreatmentImage(
  treatment: Pick<PublicTreatment, "photo" | "type">,
  apiBaseUrl?: string,
): string {
  const photo = treatment.photo.trim();
  if (photo) {
    if (
      photo.startsWith("http://") ||
      photo.startsWith("https://") ||
      photo.startsWith("/assets/")
    ) {
      return photo;
    }
    if (
      photo.startsWith("/google/drive/") ||
      photo.startsWith("/uploads/") ||
      photo.startsWith("/wp-uploads/")
    ) {
      const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
      return base ? `${base}${photo}` : photo;
    }
  }
  return getTreatmentFallbackImage(treatment.type);
}

/** Returns the bonus pack title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBonusTitle(
  bonus: Pick<PublicBonus, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && bonus.translations?.en.title) {
    return bonus.translations.en.title;
  }
  return bonus.title;
}

/** Returns the bonus pack description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedBonusDescription(
  bonus: Pick<PublicBonus, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && bonus.translations?.en.description !== undefined) {
    return bonus.translations.en.description;
  }
  return bonus.description;
}

/** Returns the localized title of a treatment included inside a bonus pack. */
export function getLocalizedBonusTreatmentTitle(
  item: PublicBonusTreatment,
  locale: Locale,
): string {
  if (locale === "en" && item.translations?.en.title) {
    return item.translations.en.title;
  }
  return item.title ?? item.id;
}

/** Returns the localized category type of a treatment included inside a bonus pack. */
export function getLocalizedBonusTreatmentType(item: PublicBonusTreatment, locale: Locale): string {
  if (locale === "en" && item.translations?.en.type) {
    return item.translations.en.type;
  }
  return item.type ?? "";
}

/** Resolves a safe editorial or remote image for a bonus pack based on its included treatments. */
export function resolveBonusImage(bonus: Pick<PublicBonus, "treatments">): string {
  for (const tr of bonus.treatments) {
    const photo = tr.photo?.trim() ?? "";
    if (
      photo.startsWith("http://") ||
      photo.startsWith("https://") ||
      photo.startsWith("/assets/")
    ) {
      return photo;
    }
  }
  const primaryType = bonus.treatments.find((tr) => tr.type)?.type ?? "";
  if (primaryType) {
    const specialtyId = resolveTreatmentSpecialty(primaryType);
    return (
      SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId)?.image ??
      "/assets/images/treatment-facial.jpg"
    );
  }
  return "/assets/images/treatment-facial.jpg";
}

/** Formats Euro price cleanly without trailing `,00` for whole numbers. */
export function formatEuroPrice(price: number): string {
  return formatEur(price, { decimals: "auto" });
}

/** Navigates to an internal SPA URL using Solid Router when available, falling back to `window.location.assign`. */
export function navigateInternalUrl(
  router: { navigatorFactory: () => (to: string) => void } | undefined,
  href: string,
): void {
  if (router) {
    router.navigatorFactory()(href);
    return;
  }
  if (typeof window !== "undefined") {
    window.location.assign(href);
  }
}
