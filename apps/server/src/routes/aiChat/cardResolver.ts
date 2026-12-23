import {
  getCatalogBeautyPartyHref,
  getCatalogBonusHref,
  getCatalogProductHref,
  getCatalogTreatmentHref,
  type AppLocale,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicCenter,
  type PublicProduct,
  type PublicTreatment,
} from "@in-and-out/domain";
import {
  pickLocalized,
  type AiChatCard,
  type CatalogSnapshot,
  type LlmMetaOutput,
} from "./contracts.js";

function buildBookingHref(
  locale: AppLocale,
  options: { treatmentId?: string; centerId?: string } = {},
): string {
  const base = locale === "en" ? "/en/book" : "/es/reservar";
  const params = new URLSearchParams();
  if (options.treatmentId) params.set("tratamiento", options.treatmentId);
  if (options.centerId) params.set("centro", options.centerId);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

interface CardCollectionParams<T> {
  ids: readonly string[] | undefined;
  items: readonly T[];
  getId: (item: T) => string;
  prefix: string;
  seen: Set<string>;
  cards: AiChatCard[];
  toCard: (item: T) => AiChatCard;
}

function appendUniqueCards<T>(params: CardCollectionParams<T>): void {
  if (!params.ids?.length) return;
  const itemById = new Map<string, T>(params.items.map((item) => [params.getId(item), item]));
  for (const id of params.ids) {
    const key = `${params.prefix}:${id}`;
    if (params.seen.has(key)) continue;
    const item = itemById.get(id);
    if (!item) continue;
    params.seen.add(key);
    params.cards.push(params.toCard(item));
  }
}

function buildTreatmentCard(
  item: PublicTreatment,
  allTreatments: readonly PublicTreatment[],
  locale: AppLocale,
): AiChatCard {
  const title = pickLocalized(item.title, item.translations?.en.title, locale);
  const type = pickLocalized(item.type, item.translations?.en.type, locale);
  return {
    id: item.id,
    kind: "treatment",
    title,
    subtitle: type,
    price: item.promoPrice ?? item.price,
    originalPrice: item.promoPrice != null ? item.price : undefined,
    durationMinutes: item.averageDuration,
    canBookOnline: item.canBookOnline,
    photo: item.photo,
    href: getCatalogTreatmentHref(item, allTreatments, locale),
    bookingHref: item.canBookOnline
      ? buildBookingHref(locale, { treatmentId: item.id })
      : undefined,
  };
}

function buildBonusCard(
  item: PublicBonus,
  allBonuses: readonly PublicBonus[],
  locale: AppLocale,
): AiChatCard {
  const title = pickLocalized(item.title, item.translations?.en.title, locale);
  const subtitle =
    locale === "en" ? `${item.totalSessions} sessions` : `${item.totalSessions} sesiones`;
  const firstPhoto = item.treatments.find((tr) => tr.photo)?.photo ?? "";
  return {
    id: item.id,
    kind: "bonus",
    title,
    subtitle,
    price: item.price,
    originalPrice:
      item.regularPrice && item.regularPrice > item.price ? item.regularPrice : undefined,
    photo: firstPhoto || undefined,
    href: getCatalogBonusHref(item, allBonuses, locale),
    canAddToCart: true,
    cartItem: {
      id: item.id,
      kind: "bonus",
      title: { es: item.title, en: item.translations?.en.title ?? item.title },
      subtitle: {
        es: `${item.totalSessions} sesiones`,
        en: `${item.totalSessions} sessions`,
      },
      price: item.price,
      photo: firstPhoto,
    },
  };
}

function buildProductCartItem(
  item: PublicProduct,
  effectivePrice: number | undefined,
  canAddToCart: boolean,
): AiChatCard["cartItem"] {
  if (!canAddToCart || effectivePrice == null) return undefined;
  return {
    id: item.id,
    kind: "product",
    title: { es: item.title, en: item.translations?.en.title ?? item.title },
    subtitle: { es: item.brand, en: item.translations?.en.brand ?? item.brand },
    price: effectivePrice,
    photo: item.photo,
  };
}

function buildProductCard(
  item: PublicProduct,
  allProducts: readonly PublicProduct[],
  locale: AppLocale,
): AiChatCard {
  const title = pickLocalized(item.title, item.translations?.en.title, locale);
  const brand = pickLocalized(item.brand, item.translations?.en.brand, locale);
  const effectivePrice = item.promoPrice ?? item.price;
  const canAddToCart = effectivePrice != null && !item.priceRequiresAuth;
  return {
    id: item.id,
    kind: "product",
    title,
    subtitle: item.quantity ? `${brand} · ${item.quantity}` : brand,
    price: effectivePrice,
    originalPrice: item.promoPrice != null ? item.price : undefined,
    priceRequiresAuth: item.priceRequiresAuth && effectivePrice == null,
    photo: item.photo,
    href: getCatalogProductHref(item, allProducts, locale),
    canAddToCart,
    cartItem: buildProductCartItem(item, effectivePrice, canAddToCart),
  };
}

function buildCenterCard(item: PublicCenter, locale: AppLocale): AiChatCard {
  return {
    id: item.id,
    kind: "center",
    title: item.label,
    subtitle: item.address,
    phone: item.phone || item.mobile || undefined,
    address: item.address,
    href: `${locale === "en" ? "/en" : "/es"}#centers`,
    bookingHref: buildBookingHref(locale, { centerId: item.id }),
  };
}

function buildBeautyPartyCard(
  item: PublicBeautyParty,
  allParties: readonly PublicBeautyParty[],
  locale: AppLocale,
): AiChatCard {
  const title = pickLocalized(item.title, item.translations?.en.title, locale);
  return {
    id: item.id,
    kind: "beautyParty",
    title,
    subtitle: "Beauty Party",
    price: item.price,
    photo: item.photo,
    href: getCatalogBeautyPartyHref(item, allParties, locale),
  };
}

export function resolveCards(
  recommendedIds: LlmMetaOutput["recommendedIds"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  authenticated: boolean,
): AiChatCard[] {
  if (!recommendedIds) return [];
  const cards: AiChatCard[] = [];
  const seen = new Set<string>();
  const products = authenticated ? snapshot.productsAuthenticated : snapshot.productsPublic;

  appendUniqueCards({
    ids: recommendedIds.treatments,
    items: snapshot.treatments,
    getId: (t) => t.id,
    prefix: "treatment",
    seen,
    cards,
    toCard: (item) => buildTreatmentCard(item, snapshot.treatments, locale),
  });
  appendUniqueCards({
    ids: recommendedIds.bonuses,
    items: snapshot.bonuses,
    getId: (b) => b.id,
    prefix: "bonus",
    seen,
    cards,
    toCard: (item) => buildBonusCard(item, snapshot.bonuses, locale),
  });
  appendUniqueCards({
    ids: recommendedIds.products,
    items: products,
    getId: (p) => p.id,
    prefix: "product",
    seen,
    cards,
    toCard: (item) => buildProductCard(item, products, locale),
  });
  appendUniqueCards({
    ids: recommendedIds.centers,
    items: snapshot.centers,
    getId: (c) => c.id,
    prefix: "center",
    seen,
    cards,
    toCard: (item) => buildCenterCard(item, locale),
  });
  appendUniqueCards({
    ids: recommendedIds.beautyParties,
    items: snapshot.beautyParties,
    getId: (bp) => bp.id,
    prefix: "beautyParty",
    seen,
    cards,
    toCard: (item) => buildBeautyPartyCard(item, snapshot.beautyParties, locale),
  });

  return cards.slice(0, 6);
}
