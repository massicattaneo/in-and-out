import type {
  PublicBeautyParty,
  PublicBonus,
  PublicProduct,
  PublicTreatment,
} from "@in-and-out/domain";
import {
  extractBeautyPartyInclusions,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "./beautyPartyHelpers";
import type { CartItem } from "./cartStore";
import { COPY } from "./i18n";
import {
  getLocalizedProductBrand,
  getLocalizedProductQuantity,
  getLocalizedProductTitle,
  isProductPriceVisible,
  resolveProductImage,
} from "./productHelpers";
import {
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentType,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  resolveBonusImage,
  resolveTreatmentImage,
} from "./treatmentHelpers";

export interface AddCartCatalog {
  treatments?: readonly PublicTreatment[];
  products?: readonly PublicProduct[];
  bonuses?: readonly PublicBonus[];
  beautyParties?: readonly PublicBeautyParty[];
  apiBaseUrl?: string;
  authenticated?: boolean;
}

/** Returns a localized category badge label for a treatment bonus pack. */
export function getBonusCategoryLabel(bonus: PublicBonus, locale: "es" | "en"): string {
  const firstWithType = bonus.treatments.find((tr) => tr.type);
  if (!firstWithType) return locale === "en" ? "Other" : "Otros";
  return getLocalizedBonusTreatmentType(firstWithType, locale) || firstWithType.type || "Otros";
}

/** Maps a public treatment entity to a cart item payload without quantity. */
export function treatmentToCartItem(treatment: PublicTreatment): Omit<CartItem, "quantity"> {
  const enTitle = getLocalizedTreatmentTitle(treatment, "en");
  const enType = getLocalizedTreatmentType(treatment, "en");
  return {
    id: treatment.id,
    kind: "treatment",
    title: { es: treatment.title, en: enTitle },
    subtitle: {
      es: `${treatment.type} · ${treatment.averageDuration} ${COPY.categories.durationMin.es}`,
      en: `${enType} · ${treatment.averageDuration} ${COPY.categories.durationMin.en}`,
    },
    price: treatment.promoPrice ?? treatment.price,
    image: resolveTreatmentImage(treatment),
  };
}

/** Maps a public product entity to a cart item payload without quantity. */
export function productToCartItem(
  product: PublicProduct,
  apiBaseUrl?: string,
  authenticated = false,
  imageOverride?: string,
): Omit<CartItem, "quantity"> {
  const showPrice = isProductPriceVisible(product, authenticated);
  const price = product.promoPrice ?? product.price ?? 0;
  const hasPromo =
    showPrice &&
    product.price !== undefined &&
    product.promoPrice !== undefined &&
    product.promoPrice < product.price;

  return {
    id: product.id,
    kind: "product",
    title: { es: product.title, en: getLocalizedProductTitle(product, "en") },
    subtitle: {
      es: [product.brand, product.quantity].filter(Boolean).join(" · "),
      en: [getLocalizedProductBrand(product, "en"), getLocalizedProductQuantity(product, "en")]
        .filter(Boolean)
        .join(" · "),
    },
    price,
    originalPrice: hasPromo ? product.price : undefined,
    image: imageOverride ?? resolveProductImage(product, apiBaseUrl),
  };
}

/** Maps a public bonus pack entity to a cart item payload without quantity. */
export function bonusToCartItem(bonus: PublicBonus): Omit<CartItem, "quantity"> {
  const esType = getBonusCategoryLabel(bonus, "es");
  const enType = getBonusCategoryLabel(bonus, "en");
  const total = bonus.totalSessions;
  return {
    id: bonus.id,
    kind: "bonus",
    title: { es: bonus.title, en: getLocalizedBonusTitle(bonus, "en") },
    subtitle: {
      es: `${esType} · ${total} ${total === 1 ? COPY.bonusesPage.sessionSingle.es : COPY.bonusesPage.sessionPlural.es}`,
      en: `${enType} · ${total} ${total === 1 ? COPY.bonusesPage.sessionSingle.en : COPY.bonusesPage.sessionPlural.en}`,
    },
    price: bonus.price,
    image: resolveBonusImage(bonus),
  };
}

/** Maps a beauty party entity to a cart item payload without quantity. */
export function beautyPartyToCartItem(
  party: PublicBeautyParty,
  apiBaseUrl?: string,
  imageOverride?: string,
): Omit<CartItem, "quantity"> {
  const countEs = extractBeautyPartyInclusions(
    getLocalizedBeautyPartyDescription(party, "es"),
  ).length;
  const countEn = extractBeautyPartyInclusions(
    getLocalizedBeautyPartyDescription(party, "en"),
  ).length;
  return {
    id: party.id,
    kind: "beautyParty",
    title: { es: party.title, en: getLocalizedBeautyPartyTitle(party, "en") },
    subtitle: {
      es: `Beauty Party · ${countEs} ${countEs === 1 ? COPY.partiesPage.includedSingle.es : COPY.partiesPage.includedPlural.es}`,
      en: `Beauty Party · ${countEn} ${countEn === 1 ? COPY.partiesPage.includedSingle.en : COPY.partiesPage.includedPlural.en}`,
    },
    price: party.price,
    image: imageOverride ?? resolveBeautyPartyImage(party, apiBaseUrl),
  };
}

/** Splits a raw `?addCart=` query value (`ID1|ID2` or `ID1,ID2`) into trimmed catalog IDs. */
export function parseAddCartParam(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[|,]/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** Resolves catalog IDs from `?addCart=` into cart items, preserving duplicate entries for quantity stacking. */
export function resolveAddCartItems(
  raw: string | null | undefined,
  catalog: AddCartCatalog,
): Omit<CartItem, "quantity">[] {
  const ids = parseAddCartParam(raw);
  if (ids.length === 0) return [];

  const treatmentsById = new Map<string, PublicTreatment>(
    (catalog.treatments ?? []).map((item) => [item.id, item]),
  );
  const productsById = new Map<string, PublicProduct>(
    (catalog.products ?? []).map((item) => [item.id, item]),
  );
  const bonusesById = new Map<string, PublicBonus>(
    (catalog.bonuses ?? []).map((item) => [item.id, item]),
  );
  const partiesById = new Map<string, PublicBeautyParty>(
    (catalog.beautyParties ?? []).map((item) => [item.id, item]),
  );

  const resolved: Omit<CartItem, "quantity">[] = [];
  for (const id of ids) {
    const treatment = treatmentsById.get(id);
    if (treatment) {
      resolved.push(treatmentToCartItem(treatment));
      continue;
    }
    const product = productsById.get(id);
    if (product) {
      resolved.push(productToCartItem(product, catalog.apiBaseUrl, catalog.authenticated ?? false));
      continue;
    }
    const bonus = bonusesById.get(id);
    if (bonus) {
      resolved.push(bonusToCartItem(bonus));
      continue;
    }
    const party = partiesById.get(id);
    if (party) {
      resolved.push(beautyPartyToCartItem(party, catalog.apiBaseUrl));
    }
  }
  return resolved;
}
