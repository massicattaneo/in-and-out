import { stripTrailingSlashes } from "@in-and-out/domain";
import type { Locale } from "../i18n";

const ENGLISH_ROUTE_PREFIXES: readonly string[] = [
  "/en",
  "/studios",
  "/treatments",
  "/products",
  "/packs",
  "/bonuses",
  "/gift-beauty",
  "/gift",
  "/my-gift-card",
  "/login",
  "/book",
  "/booking",
  "/account",
  "/news",
  "/work-with-us",
  "/careers",
  "/privacy",
  "/privacy-policy",
  "/terms",
  "/terms-and-conditions",
  "/comments",
  "/reviews",
  "/checkout",
  "/bag",
  "/cart",
];

function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Detects the active locale from a URL pathname (`/en...` vs `/es...`). */
export function detectLocaleFromPath(pathname: string): Locale {
  return ENGLISH_ROUTE_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix)) ? "en" : "es";
}

/** Returns the localized home base path (`/es` or `/en`). */
export function getLocaleBasePath(locale: Locale): string {
  return `/${locale}`;
}

/** Normalizes a center ID into a clean public URL slug (`portanueva` -> `puertanueva`). */
export function getCenterSlug(centerId: string): string {
  const normalized = centerId.trim().toLowerCase();
  if (normalized === "portanueva") return "puertanueva";
  return normalized;
}

/** Returns the localized studios base path (`/es/centros` or `/en/studios`). */
export function getCentersBasePath(locale: Locale): string {
  return locale === "en" ? "/en/studios" : "/es/centros";
}

/** Returns the localized dedicated studio page URL (e.g. `/es/centros/salitre`, `/en/studios/salitre`). */
export function getCenterDetailHref(centerId: string, locale: Locale = "es"): string {
  return `${getCentersBasePath(locale)}/${encodeURIComponent(getCenterSlug(centerId))}`;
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
