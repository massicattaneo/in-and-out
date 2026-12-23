import {
  calculateBonusBundlePricing,
  checkoutGiftInputSchema,
  checkoutQuoteResponseSchema,
  eurToCents,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  requiresAuthForProductPrice,
  roundCurrency,
  type CheckoutGiftInput,
  type CheckoutItemInput,
  type CheckoutQuoteGift,
  type CheckoutQuoteLineItem,
  type CheckoutQuoteResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { CheckoutError } from "./checkoutError.js";
import { fetchQuoteCatalogSnapshot, type QuoteCatalogSnapshot } from "./quoteCatalogSnapshot.js";

type BundleTreatmentEntry = { id: string; unitPrice: number; quantity: number };

interface QuotedItemOutcome {
  quotedItem: CheckoutQuoteLineItem;
  standaloneTreatment?: BundleTreatmentEntry;
  isProduct: boolean;
  requiresAuth: boolean;
}

interface QuotedCartSummary {
  quotedItems: CheckoutQuoteLineItem[];
  standaloneTreatmentsForBundles: BundleTreatmentEntry[];
  hasProducts: boolean;
  requiresAuth: boolean;
  productsSubtotalCents: number;
  itemsSubtotalCents: number;
}

function quoteProductItem(
  item: CheckoutItemInput,
  catalog: QuoteCatalogSnapshot,
  authenticated: boolean,
): QuotedItemOutcome {
  const product = catalog.productById.get(item.id);
  if (!product) {
    throw new CheckoutError("INVALID_CART_ITEM", `Product ${item.id} is unavailable`, 400);
  }

  const brand = product.brand.trim() || product.brand;
  const requiresAuth =
    !authenticated && requiresAuthForProductPrice({ brand }, PRODUCT_PRICE_VISIBILITY_CONFIG);
  const multiplier = catalog.bestProductMultiplier.get(product.id);
  const unitPriceEur =
    multiplier !== undefined ? roundCurrency(product.price * multiplier) : product.price;
  const unitPriceCents = eurToCents(unitPriceEur);

  return {
    quotedItem: {
      id: product.id,
      kind: "product",
      title: product.title.trim(),
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
    },
    isProduct: true,
    requiresAuth,
  };
}

function quoteTreatmentItem(
  item: CheckoutItemInput,
  catalog: QuoteCatalogSnapshot,
): QuotedItemOutcome {
  const treatment = catalog.treatmentById.get(item.id);
  if (!treatment) {
    throw new CheckoutError("INVALID_CART_ITEM", `Treatment ${item.id} is unavailable`, 400);
  }

  const unitPriceEur = treatment.promoPrice ?? treatment.price;
  const unitPriceCents = eurToCents(unitPriceEur);

  return {
    quotedItem: {
      id: treatment.id,
      kind: "treatment",
      title: treatment.title.trim(),
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
    },
    standaloneTreatment: {
      id: treatment.id,
      unitPrice: unitPriceEur,
      quantity: item.quantity,
    },
    isProduct: false,
    requiresAuth: false,
  };
}

function quoteBonusItem(item: CheckoutItemInput, catalog: QuoteCatalogSnapshot): QuotedItemOutcome {
  const bonus = catalog.bonusById.get(item.id);
  if (!bonus) {
    throw new CheckoutError("INVALID_CART_ITEM", `Bonus pack ${item.id} is unavailable`, 400);
  }

  const unitPriceCents = eurToCents(bonus.price);
  return {
    quotedItem: {
      id: bonus.id,
      kind: "bonus",
      title: bonus.title.trim(),
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
    },
    isProduct: false,
    requiresAuth: false,
  };
}

function quoteBeautyPartyItem(
  item: CheckoutItemInput,
  catalog: QuoteCatalogSnapshot,
): QuotedItemOutcome {
  const party = catalog.partyById.get(item.id);
  if (!party) {
    throw new CheckoutError("INVALID_CART_ITEM", `Beauty party ${item.id} is unavailable`, 400);
  }

  const unitPriceCents = eurToCents(party.price);
  return {
    quotedItem: {
      id: party.id,
      kind: "beautyParty",
      title: party.title.trim(),
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
    },
    isProduct: false,
    requiresAuth: false,
  };
}

function quoteSingleCartItem(
  item: CheckoutItemInput,
  catalog: QuoteCatalogSnapshot,
  authenticated: boolean,
): QuotedItemOutcome {
  switch (item.kind) {
    case "product":
      return quoteProductItem(item, catalog, authenticated);
    case "treatment":
      return quoteTreatmentItem(item, catalog);
    case "bonus":
      return quoteBonusItem(item, catalog);
    case "beautyParty":
      return quoteBeautyPartyItem(item, catalog);
  }
}

function quoteCartItems(
  items: readonly CheckoutItemInput[],
  catalog: QuoteCatalogSnapshot,
  authenticated: boolean,
): QuotedCartSummary {
  const quotedItems: CheckoutQuoteLineItem[] = [];
  const standaloneTreatmentsForBundles: BundleTreatmentEntry[] = [];
  let hasProducts = false;
  let requiresAuth = false;
  let productsSubtotalCents = 0;
  let itemsSubtotalCents = 0;

  for (const item of items) {
    const outcome = quoteSingleCartItem(item, catalog, authenticated);
    quotedItems.push(outcome.quotedItem);
    itemsSubtotalCents += outcome.quotedItem.lineTotalCents;

    if (outcome.isProduct) {
      hasProducts = true;
      productsSubtotalCents += outcome.quotedItem.lineTotalCents;
    }
    if (outcome.requiresAuth) {
      requiresAuth = true;
    }
    if (outcome.standaloneTreatment) {
      standaloneTreatmentsForBundles.push(outcome.standaloneTreatment);
    }
  }

  return {
    quotedItems,
    standaloneTreatmentsForBundles,
    hasProducts,
    requiresAuth,
    productsSubtotalCents,
    itemsSubtotalCents,
  };
}

function quoteSingleGiftCard(
  rawGift: CheckoutGiftInput,
  index: number,
  catalog: QuoteCatalogSnapshot,
): CheckoutQuoteGift {
  const parsedGift = checkoutGiftInputSchema.safeParse(rawGift);
  if (!parsedGift.success) {
    throw new CheckoutError("INVALID_CART_ITEM", "Invalid gift card configuration", 400);
  }
  const gift = parsedGift.data;

  const bundleEntries: BundleTreatmentEntry[] = [];
  let giftTreatmentsCents = 0;

  for (const treatmentId of gift.treatmentIds) {
    const treatment = catalog.treatmentById.get(treatmentId);
    if (!treatment) {
      throw new CheckoutError(
        "INVALID_CART_ITEM",
        `Gift treatment ${treatmentId} is unavailable`,
        400,
      );
    }
    const unitPriceEur = treatment.promoPrice ?? treatment.price;
    giftTreatmentsCents += eurToCents(unitPriceEur);
    bundleEntries.push({ id: treatment.id, unitPrice: unitPriceEur, quantity: 1 });
  }

  const giftBundle = calculateBonusBundlePricing(bundleEntries, catalog.publicBonuses);
  const giftDiscountCents = eurToCents(giftBundle.discount);
  const creditCents = eurToCents(gift.credit);
  const giftTotalCents = Math.max(0, giftTreatmentsCents - giftDiscountCents) + creditCents;
  if (giftTotalCents <= 0) {
    throw new CheckoutError("INVALID_CART_ITEM", "Gift card total must be positive", 400);
  }

  return {
    index,
    name: gift.name,
    treatmentIds: gift.treatmentIds,
    creditEur: roundCurrency(gift.credit),
    treatmentsTotalCents: giftTreatmentsCents,
    discountCents: giftDiscountCents,
    totalCents: giftTotalCents,
    ...(gift.message ? { message: gift.message } : {}),
  };
}

function quoteGiftCards(
  gifts: readonly CheckoutGiftInput[],
  catalog: QuoteCatalogSnapshot,
): { quotedGifts: CheckoutQuoteGift[]; giftsTotalCents: number } {
  const quotedGifts: CheckoutQuoteGift[] = [];
  let giftsTotalCents = 0;

  for (const [index, rawGift] of gifts.entries()) {
    const quotedGift = quoteSingleGiftCard(rawGift, index, catalog);
    quotedGifts.push(quotedGift);
    giftsTotalCents += quotedGift.totalCents;
  }

  return { quotedGifts, giftsTotalCents };
}

/** Computes authoritative server-side pricing, promotions, bonus pack discounts, and shipping. */
export async function computeAuthoritativeOrderQuote(
  db: Db,
  input: {
    items: readonly CheckoutItemInput[];
    gifts: readonly CheckoutGiftInput[];
  },
  options?: { authenticated: boolean; nowMs?: number },
): Promise<CheckoutQuoteResponse> {
  const resolvedOptions = options ?? { authenticated: false };
  const nowMs = resolvedOptions.nowMs ?? Date.now();
  const catalog = await fetchQuoteCatalogSnapshot(db, nowMs);

  const cartSummary = quoteCartItems(input.items, catalog, resolvedOptions.authenticated);
  const treatmentBundle = calculateBonusBundlePricing(
    cartSummary.standaloneTreatmentsForBundles,
    catalog.publicBonuses,
  );
  const bundleDiscountCents = eurToCents(treatmentBundle.discount);
  const { quotedGifts, giftsTotalCents } = quoteGiftCards(input.gifts, catalog);

  const subtotalCents = cartSummary.itemsSubtotalCents + giftsTotalCents;
  const freeShippingThresholdCents = eurToCents(catalog.settings.freeChargeLimitEur);
  const shippingCents =
    cartSummary.hasProducts && cartSummary.productsSubtotalCents < freeShippingThresholdCents
      ? eurToCents(catalog.settings.sendingChargeEur)
      : 0;
  const totalCents = Math.max(0, subtotalCents - bundleDiscountCents + shippingCents);

  return checkoutQuoteResponseSchema.parse({
    items: cartSummary.quotedItems,
    gifts: quotedGifts,
    hasProducts: cartSummary.hasProducts,
    requiresAuth: cartSummary.requiresAuth,
    productsSubtotalCents: cartSummary.productsSubtotalCents,
    subtotalCents,
    bundleDiscountCents,
    shippingCents,
    freeShippingThresholdCents,
    totalCents,
    currency: "EUR",
  });
}
