import {
  calculateBonusBundlePricing,
  checkoutGiftInputSchema,
  checkoutOrderConfirmationSchema,
  checkoutQuoteResponseSchema,
  checkoutSubmitInputSchema,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  requiresAuthForProductPrice,
  stripTrailingSlashes,
  trimChar,
  type AuthSessionUser,
  type CheckoutGiftInput,
  type CheckoutItemInput,
  type CheckoutOrderConfirmation,
  type CheckoutQuoteGift,
  type CheckoutQuoteLineItem,
  type CheckoutQuoteResponse,
  type CheckoutSendToInput,
  type CheckoutSubmitInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document } from "mongodb";
import type { AuthMailer, EmailAttachment } from "../auth/mailer.js";
import { buildOrderConfirmationEmailMessage } from "../auth/mailer.js";
import { createGiftPdfBuffer } from "../pdf/createGiftPdf.js";
import {
  createOrderPdfBuffer,
  type CreateOrderPdfInput,
  type OrderPdfLineCategory,
} from "../pdf/createOrderPdf.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import type { SabadellClient } from "../payments/sabadell.js";
import { fetchActiveBeautyParties } from "./beautyParties.js";
import { fetchActiveBonusCards, fetchAllNonDeletedTreatments } from "./bonuses.js";
import { fetchActivePhysicalCenters } from "./centers.js";
import { findLegacyUserByEmail, normalizeEmail } from "./customerAccount.js";
import { groupGiftTreatments } from "./gifts.js";
import { fetchActiveProductPromotions, fetchActiveProducts } from "./products.js";
import {
  buildPublicTreatments,
  fetchActiveTreatmentPromotions,
  fetchActiveTreatments,
  listPublicTreatments,
} from "./treatments.js";

const DEFAULT_FREE_CHARGE_LIMIT_EUR = 60;
const DEFAULT_SENDING_CHARGE_EUR = 6;
const DUPLICATE_NONCE_WINDOW_MS = 10 * 60 * 1000;

export type CheckoutErrorCode =
  | "EMPTY_CART"
  | "INVALID_CART_ITEM"
  | "AUTH_REQUIRED"
  | "INVALID_SHIPPING"
  | "PRICE_CHANGED"
  | "DUPLICATE_SUBMISSION"
  | "ORDER_NOT_FOUND"
  | "FORBIDDEN"
  | "PAYMENT_NOT_COMPLETED"
  | "PAYMENT_AMOUNT_MISMATCH"
  | "GATEWAY_UNAVAILABLE";

export class CheckoutError extends Error {
  readonly code: CheckoutErrorCode;
  readonly status: number;

  constructor(code: CheckoutErrorCode, message: string, status = 400) {
    super(message);
    this.name = "CheckoutError";
    this.code = code;
    this.status = status;
  }
}

export interface CheckoutSettings {
  freeChargeLimitEur: number;
  sendingChargeEur: number;
}

function roundToCents(eurValue: number): number {
  return Math.round(eurValue * 100);
}

function buildOrderIdFilter(orderId: string): Record<string, unknown> {
  const clean = orderId.trim();
  if (ObjectId.isValid(clean)) {
    return { $or: [{ _id: new ObjectId(clean) }, { _id: clean as unknown as ObjectId }] };
  }
  return { _id: clean as unknown as ObjectId };
}

/** Reads shipping threshold and delivery fee from MongoDB `settings` with safe fallbacks. */
export async function fetchCheckoutSettings(db: Db): Promise<CheckoutSettings> {
  const doc = await db.collection("settings").findOne({});
  const freeChargeLimitEur =
    typeof doc?.freeChargeLimit === "number" &&
    Number.isFinite(doc.freeChargeLimit) &&
    doc.freeChargeLimit >= 0
      ? doc.freeChargeLimit
      : DEFAULT_FREE_CHARGE_LIMIT_EUR;

  const sendingChargeEur =
    typeof doc?.sendingCharge === "number" &&
    Number.isFinite(doc.sendingCharge) &&
    doc.sendingCharge >= 0
      ? doc.sendingCharge
      : DEFAULT_SENDING_CHARGE_EUR;

  return { freeChargeLimitEur, sendingChargeEur };
}

/** Validates Spanish shipping details required when an order includes physical products. */
export function validateShippingAddress(sendTo: CheckoutSendToInput | undefined): Required<
  Pick<CheckoutSendToInput, "name" | "address" | "city" | "cap" | "tel">
> & {
  isGift: number;
} {
  if (!sendTo) {
    throw new CheckoutError("INVALID_SHIPPING", "Shipping address is required for products", 400);
  }
  const name = sendTo.name?.trim() ?? "";
  const address = sendTo.address?.trim() ?? "";
  const city = sendTo.city?.trim() ?? "";
  const cap = sendTo.cap?.trim() ?? "";
  const tel = sendTo.tel?.trim() ?? "";
  const digits = tel.replace(/\D/g, "");

  if (name.length < 2) {
    throw new CheckoutError("INVALID_SHIPPING", "Recipient name is required", 400);
  }
  if (address.length < 5) {
    throw new CheckoutError("INVALID_SHIPPING", "Street address is required", 400);
  }
  if (city.length < 2) {
    throw new CheckoutError("INVALID_SHIPPING", "City is required", 400);
  }
  if (!/^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(cap)) {
    throw new CheckoutError(
      "INVALID_SHIPPING",
      "Valid 5-digit Spanish postal code is required",
      400,
    );
  }
  if (digits.length < 7 || digits.length > 15) {
    throw new CheckoutError("INVALID_SHIPPING", "Valid contact phone number is required", 400);
  }

  return {
    name,
    address,
    city,
    cap,
    tel,
    isGift: sendTo.isGift === 1 ? 1 : 0,
  };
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
  const [
    activeTreatments,
    treatmentPromos,
    activeProducts,
    productPromos,
    activeBonusCards,
    allTreatmentsForBonuses,
    activeParties,
    settings,
  ] = await Promise.all([
    fetchActiveTreatments(db),
    fetchActiveTreatmentPromotions(db, nowMs),
    fetchActiveProducts(db),
    fetchActiveProductPromotions(db, nowMs),
    fetchActiveBonusCards(db, nowMs),
    fetchAllNonDeletedTreatments(db),
    fetchActiveBeautyParties(db),
    fetchCheckoutSettings(db),
  ]);

  const publicTreatments = buildPublicTreatments(activeTreatments, treatmentPromos);
  const treatmentById = new Map<string, (typeof publicTreatments)[number]>(
    publicTreatments.map((t) => [t.id, t]),
  );
  const productById = new Map<string, (typeof activeProducts)[number]>(
    activeProducts.map((p) => [p.id, p]),
  );
  const bonusById = new Map<string, (typeof activeBonusCards)[number]>(
    activeBonusCards.map((b) => [b.id, b]),
  );
  const partyById = new Map<string, (typeof activeParties)[number]>(
    activeParties.map((p) => [p.id, p]),
  );

  const bestProductMultiplier = new Map<string, number>();
  for (const promo of productPromos) {
    for (const rule of promo.discounts) {
      if (!rule.id.startsWith("PRD-") || rule.quantity > 1) continue;
      if (rule.multiplier <= 0 || rule.multiplier >= 1) continue;
      const existing = bestProductMultiplier.get(rule.id);
      if (existing === undefined || rule.multiplier < existing) {
        bestProductMultiplier.set(rule.id, rule.multiplier);
      }
    }
  }

  const publicBonuses = activeBonusCards
    .filter((card) => card.treatments.length > 0 && card.credit <= 0)
    .map((card) => ({
      id: card.id,
      position: card.position,
      title: card.title,
      description: card.description,
      ...(card.translations ? { translations: card.translations } : {}),
      price: card.price,
      credit: card.credit,
      totalSessions: card.treatments.reduce((sum, item) => sum + item.quantity, 0),
      treatments: card.treatments.map((item) => {
        const tr = allTreatmentsForBonuses.find((candidate) => candidate.id === item.id);
        return {
          id: item.id,
          quantity: item.quantity,
          ...(tr ? { title: tr.title, type: tr.type, price: tr.price } : {}),
        };
      }),
    }));

  const quotedItems: CheckoutQuoteLineItem[] = [];
  const standaloneTreatmentsForBundles: Array<{ id: string; unitPrice: number; quantity: number }> =
    [];
  let hasProducts = false;
  let requiresAuth = false;
  let productsSubtotalCents = 0;
  let itemsSubtotalCents = 0;

  for (const item of input.items) {
    if (item.kind === "product") {
      const product = productById.get(item.id);
      if (!product) {
        throw new CheckoutError("INVALID_CART_ITEM", `Product ${item.id} is unavailable`, 400);
      }
      const brand = product.brand.trim() || product.brand;
      if (requiresAuthForProductPrice({ brand }, PRODUCT_PRICE_VISIBILITY_CONFIG)) {
        if (!resolvedOptions.authenticated) {
          requiresAuth = true;
        }
      }
      const multiplier = bestProductMultiplier.get(product.id);
      const unitPriceEur =
        multiplier !== undefined
          ? Math.round(product.price * multiplier * 100) / 100
          : product.price;
      const unitPriceCents = roundToCents(unitPriceEur);
      const lineTotalCents = unitPriceCents * item.quantity;

      hasProducts = true;
      productsSubtotalCents += lineTotalCents;
      itemsSubtotalCents += lineTotalCents;
      quotedItems.push({
        id: product.id,
        kind: "product",
        title: product.title.trim(),
        quantity: item.quantity,
        unitPriceCents,
        lineTotalCents,
      });
    } else if (item.kind === "treatment") {
      const treatment = treatmentById.get(item.id);
      if (!treatment) {
        throw new CheckoutError("INVALID_CART_ITEM", `Treatment ${item.id} is unavailable`, 400);
      }
      const unitPriceEur = treatment.promoPrice ?? treatment.price;
      const unitPriceCents = roundToCents(unitPriceEur);
      const lineTotalCents = unitPriceCents * item.quantity;

      itemsSubtotalCents += lineTotalCents;
      standaloneTreatmentsForBundles.push({
        id: treatment.id,
        unitPrice: unitPriceEur,
        quantity: item.quantity,
      });
      quotedItems.push({
        id: treatment.id,
        kind: "treatment",
        title: treatment.title.trim(),
        quantity: item.quantity,
        unitPriceCents,
        lineTotalCents,
      });
    } else if (item.kind === "bonus") {
      const bonus = bonusById.get(item.id);
      if (!bonus) {
        throw new CheckoutError("INVALID_CART_ITEM", `Bonus pack ${item.id} is unavailable`, 400);
      }
      const unitPriceCents = roundToCents(bonus.price);
      const lineTotalCents = unitPriceCents * item.quantity;
      itemsSubtotalCents += lineTotalCents;
      quotedItems.push({
        id: bonus.id,
        kind: "bonus",
        title: bonus.title.trim(),
        quantity: item.quantity,
        unitPriceCents,
        lineTotalCents,
      });
    } else if (item.kind === "beautyParty") {
      const party = partyById.get(item.id);
      if (!party) {
        throw new CheckoutError("INVALID_CART_ITEM", `Beauty party ${item.id} is unavailable`, 400);
      }
      const unitPriceCents = roundToCents(party.price);
      const lineTotalCents = unitPriceCents * item.quantity;
      itemsSubtotalCents += lineTotalCents;
      quotedItems.push({
        id: party.id,
        kind: "beautyParty",
        title: party.title.trim(),
        quantity: item.quantity,
        unitPriceCents,
        lineTotalCents,
      });
    }
  }

  const treatmentBundle = calculateBonusBundlePricing(
    standaloneTreatmentsForBundles,
    publicBonuses,
  );
  const bundleDiscountCents = roundToCents(treatmentBundle.discount);

  const quotedGifts: CheckoutQuoteGift[] = [];
  let giftsTotalCents = 0;

  for (let index = 0; index < input.gifts.length; index += 1) {
    const rawGift = input.gifts[index]!;
    const parsedGift = checkoutGiftInputSchema.safeParse(rawGift);
    if (!parsedGift.success) {
      throw new CheckoutError("INVALID_CART_ITEM", "Invalid gift card configuration", 400);
    }
    const gift = parsedGift.data;

    const bundleEntries: Array<{ id: string; unitPrice: number; quantity: number }> = [];
    let giftTreatmentsCents = 0;

    for (const trId of gift.treatmentIds) {
      const tr = treatmentById.get(trId);
      if (!tr) {
        throw new CheckoutError("INVALID_CART_ITEM", `Gift treatment ${trId} is unavailable`, 400);
      }
      const unitPriceEur = tr.promoPrice ?? tr.price;
      giftTreatmentsCents += roundToCents(unitPriceEur);
      bundleEntries.push({ id: tr.id, unitPrice: unitPriceEur, quantity: 1 });
    }

    const giftBundle = calculateBonusBundlePricing(bundleEntries, publicBonuses);
    const giftDiscountCents = roundToCents(giftBundle.discount);
    const creditCents = roundToCents(gift.credit);
    const giftTotalCents = Math.max(0, giftTreatmentsCents - giftDiscountCents) + creditCents;
    if (giftTotalCents <= 0) {
      throw new CheckoutError("INVALID_CART_ITEM", "Gift card total must be positive", 400);
    }

    giftsTotalCents += giftTotalCents;
    quotedGifts.push({
      index,
      name: gift.name,
      treatmentIds: gift.treatmentIds,
      creditEur: Math.round(gift.credit * 100) / 100,
      treatmentsTotalCents: giftTreatmentsCents,
      discountCents: giftDiscountCents,
      totalCents: giftTotalCents,
      ...(gift.message ? { message: gift.message } : {}),
    });
  }

  const subtotalCents = itemsSubtotalCents + giftsTotalCents;
  const freeShippingThresholdCents = roundToCents(settings.freeChargeLimitEur);
  const shippingCents =
    hasProducts && productsSubtotalCents < freeShippingThresholdCents
      ? roundToCents(settings.sendingChargeEur)
      : 0;

  const totalCents = Math.max(0, subtotalCents - bundleDiscountCents + shippingCents);

  return checkoutQuoteResponseSchema.parse({
    items: quotedItems,
    gifts: quotedGifts,
    hasProducts,
    requiresAuth,
    productsSubtotalCents,
    subtotalCents,
    bundleDiscountCents,
    shippingCents,
    freeShippingThresholdCents,
    totalCents,
    currency: "EUR",
  });
}

async function resolveOrCreateOrderUserId(
  db: Db,
  email: string,
  options: {
    authenticatedCustomer?: AuthSessionUser | null;
    sendTo?: CheckoutSendToInput;
    locale: "es" | "en";
  },
): Promise<string> {
  if (options.authenticatedCustomer?.legacyUserId) {
    return options.authenticatedCustomer.legacyUserId;
  }

  const normalized = normalizeEmail(email);
  const existing = await findLegacyUserByEmail(db, normalized);
  if (existing) {
    await db
      .collection("users")
      .updateOne(
        ObjectId.isValid(existing._id)
          ? { _id: new ObjectId(existing._id) }
          : { _id: existing._id as unknown as ObjectId },
        { $set: { lastActionOnline: Date.now() } },
      );
    return existing._id;
  }

  const newUserId = new ObjectId();
  await db.collection("users").insertOne({
    _id: newUserId,
    created: Date.now(),
    email: normalized,
    name: options.sendTo?.name?.trim() ?? "",
    surname: "",
    tel: options.sendTo?.tel?.trim() ?? "",
    lang: options.locale,
    privacy: true,
    user: "online",
    isSmartInactive: true,
    lastActionOnline: Date.now(),
    notifications: {
      bookReminder: "email",
      promotions: "none",
    },
  });

  return newUserId.toHexString();
}

export interface PendingSabadellOrderResult {
  orderId: string;
  userId: string;
  quote: CheckoutQuoteResponse;
  validatedSendTo?: ReturnType<typeof validateShippingAddress>;
  email: string;
}

/** Validates input, verifies live server pricing, prevents replay, and inserts an unpaid `orders` document. */
export async function createPendingSabadellOrder(
  db: Db,
  rawInput: CheckoutSubmitInput,
  options: {
    authenticatedCustomer?: AuthSessionUser | null;
    nowMs?: number;
  } = {},
): Promise<PendingSabadellOrderResult> {
  const nowMs = options.nowMs ?? Date.now();
  const parsed = checkoutSubmitInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CheckoutError(
      "INVALID_CART_ITEM",
      parsed.error.issues[0]?.message ?? "Invalid checkout payload",
      400,
    );
  }
  const input = parsed.data;

  const authenticated = Boolean(options.authenticatedCustomer);
  const quote = await computeAuthoritativeOrderQuote(
    db,
    { items: input.items, gifts: input.gifts },
    { authenticated, nowMs },
  );

  if (quote.requiresAuth) {
    throw new CheckoutError(
      "AUTH_REQUIRED",
      "Authentication is required to purchase restricted skincare products",
      401,
    );
  }

  if (quote.totalCents <= 0) {
    throw new CheckoutError("EMPTY_CART", "Order total must be greater than zero", 400);
  }

  if (quote.totalCents !== input.expectedTotalCents) {
    throw new CheckoutError(
      "PRICE_CHANGED",
      "Order total changed; please review your bag and try again",
      409,
    );
  }

  const validatedSendTo = quote.hasProducts ? validateShippingAddress(input.sendTo) : undefined;

  if (input.checkoutNonce) {
    const existingWithNonce = await db.collection("orders").findOne({
      checkoutNonce: input.checkoutNonce,
      timestamp: { $gte: nowMs - DUPLICATE_NONCE_WINDOW_MS },
    });
    if (existingWithNonce) {
      throw new CheckoutError(
        "DUPLICATE_SUBMISSION",
        "This checkout attempt was already submitted",
        409,
      );
    }
  }

  const email = normalizeEmail(options.authenticatedCustomer?.email ?? input.email);
  const userId = await resolveOrCreateOrderUserId(db, email, {
    authenticatedCustomer: options.authenticatedCustomer,
    sendTo: validatedSendTo ?? input.sendTo,
    locale: input.locale,
  });

  const orderObjectId = new ObjectId();
  const orderId = orderObjectId.toHexString();

  const expandedCart: Array<{ id: string; used: boolean }> = [];
  for (const item of quote.items) {
    for (let q = 0; q < item.quantity; q += 1) {
      expandedCart.push({ id: item.id, used: false });
    }
  }

  const orderGifts = quote.gifts.map((gift) => ({
    id: `${orderId}-${gift.index}`,
    name: gift.name,
    amount: Math.round((gift.totalCents / 100) * 100) / 100,
    ...(gift.message ? { message: gift.message } : {}),
    cart: gift.treatmentIds.map((trId) => ({ id: trId, used: false })),
    credit: {
      amount: gift.creditEur,
      used: gift.creditEur === 0,
    },
  }));

  await db.collection("orders").insertOne({
    _id: orderObjectId,
    amount: quote.totalCents,
    cart: expandedCart,
    created: new Date(nowMs).toISOString(),
    timestamp: nowMs,
    email,
    payed: false,
    userId,
    locale: input.locale,
    ...(input.checkoutNonce ? { checkoutNonce: input.checkoutNonce } : {}),
    ...(validatedSendTo ? { sendTo: validatedSendTo } : {}),
    gifts: orderGifts,
  });

  return {
    orderId,
    userId,
    quote,
    validatedSendTo,
    email,
  };
}

async function resolveOrderItemTitles(
  db: Db,
  orderDoc: Document,
): Promise<Array<{ id: string; title: string; quantity: number }>> {
  const rawCart = Array.isArray(orderDoc.cart) ? orderDoc.cart : [];
  if (rawCart.length === 0) return [];

  const counts = new Map<string, number>();
  for (const entry of rawCart) {
    const id =
      entry && typeof entry === "object" && "id" in entry && typeof entry.id === "string"
        ? entry.id.trim()
        : "";
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const [treatments, products, bonuses, parties] = await Promise.all([
    fetchAllNonDeletedTreatments(db),
    fetchActiveProducts(db),
    fetchActiveBonusCards(db),
    fetchActiveBeautyParties(db),
  ]);

  const titleById = new Map<string, string>();
  for (const t of treatments) titleById.set(t.id, t.title);
  for (const p of products) titleById.set(p.id, p.title);
  for (const b of bonuses) titleById.set(b.id, b.title);
  for (const bp of parties) titleById.set(bp.id, bp.title);

  return Array.from(counts.entries()).map(([id, quantity]) => ({
    id,
    title: titleById.get(id) ?? id,
    quantity,
  }));
}

function mapOrderToConfirmation(
  orderDoc: Document,
  items: Array<{ id: string; title: string; quantity: number }>,
  receiptToken?: string,
): CheckoutOrderConfirmation {
  const orderId = String(orderDoc._id);
  const rawGifts = Array.isArray(orderDoc.gifts) ? orderDoc.gifts : [];
  const gifts = rawGifts.map((rawGift: unknown, index: number) => {
    const g = (rawGift && typeof rawGift === "object" ? rawGift : {}) as {
      id?: unknown;
      name?: unknown;
      amount?: unknown;
      cart?: unknown;
      credit?: { amount?: unknown };
    };
    return {
      id: typeof g.id === "string" && g.id ? g.id : `${orderId}-${index}`,
      index,
      name: typeof g.name === "string" ? g.name : "",
      amountEur: typeof g.amount === "number" ? g.amount : 0,
      creditEur: typeof g.credit?.amount === "number" ? g.credit.amount : 0,
      treatmentsCount: Array.isArray(g.cart) ? g.cart.length : 0,
    };
  });

  const sendTo =
    orderDoc.sendTo && typeof orderDoc.sendTo === "object"
      ? (orderDoc.sendTo as CheckoutSendToInput)
      : undefined;

  return checkoutOrderConfirmationSchema.parse({
    orderId,
    amountCents: typeof orderDoc.amount === "number" ? orderDoc.amount : 0,
    currency: "EUR",
    payed: Boolean(orderDoc.payed),
    email: typeof orderDoc.email === "string" ? orderDoc.email : "",
    created: typeof orderDoc.created === "string" ? orderDoc.created : "",
    timestamp: typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0,
    hasProducts: items.some((item) => item.id.startsWith("PRD-")),
    ...(sendTo ? { sendTo } : {}),
    items,
    gifts,
    ...(receiptToken ? { receiptToken } : {}),
  });
}

function classifyOrderLineCategory(id: string): OrderPdfLineCategory {
  if (id.startsWith("PRD-")) return "product";
  if (id.startsWith("TAR-")) return "bonus";
  if (id.startsWith("BEA-")) return "beautyParty";
  return "treatment";
}

function sanitizePdfAttachmentName(rawName: string): string {
  const clean = trimChar(
    rawName
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
  return clean ? `regalo-${clean}.pdf` : "tarjeta-regalo.pdf";
}

/** Resolves total paid in EUR from an `orders` document (stored in integer cents). */
export function resolveOrderTotalEur(orderDoc: Document): number {
  const raw =
    typeof orderDoc.amount === "number" && Number.isFinite(orderDoc.amount) ? orderDoc.amount : 0;
  if (raw <= 0) return 0;
  return Math.round((raw / 100) * 100) / 100;
}

/** Builds a structured bilingual payload to render an order receipt PDF from MongoDB. */
export async function buildOrderPdfPayloadFromDoc(
  db: Db,
  orderDoc: Document,
  options: { locale: "es" | "en"; webOrigin: string; totalEurOverride?: number },
): Promise<CreateOrderPdfInput> {
  const orderId = String(orderDoc._id);
  const rawCart = Array.isArray(orderDoc.cart) ? orderDoc.cart : [];

  const buckets = new Map<string, { quantity: number; usedCount: number }>();
  for (const entry of rawCart) {
    if (!entry || typeof entry !== "object") continue;
    const rawId = "id" in entry && typeof entry.id === "string" ? entry.id.trim() : "";
    if (!rawId) continue;
    const prev = buckets.get(rawId) ?? { quantity: 0, usedCount: 0 };
    prev.quantity += 1;
    if ("used" in entry && entry.used === true) {
      prev.usedCount += 1;
    }
    buckets.set(rawId, prev);
  }

  const [treatments, products, bonuses, parties, centers] = await Promise.all([
    fetchAllNonDeletedTreatments(db),
    fetchActiveProducts(db),
    fetchActiveBonusCards(db),
    fetchActiveBeautyParties(db),
    fetchActivePhysicalCenters(db).catch(() => []),
  ]);

  const titleById = new Map<string, string>();
  const resolveTitle = (fallback: string, translations?: { en?: { title?: string } }) =>
    options.locale === "en" && translations?.en?.title?.trim()
      ? translations.en.title.trim()
      : fallback;

  for (const t of treatments) titleById.set(t.id, resolveTitle(t.title, t.translations));
  for (const p of products) titleById.set(p.id, resolveTitle(p.title, p.translations));
  for (const b of bonuses) titleById.set(b.id, resolveTitle(b.title, b.translations));
  for (const bp of parties) titleById.set(bp.id, resolveTitle(bp.title, bp.translations));

  const items = Array.from(buckets.entries()).map(([id, info]) => ({
    id,
    title: titleById.get(id) ?? id,
    category: classifyOrderLineCategory(id),
    quantity: info.quantity,
    used: info.usedCount >= info.quantity && info.quantity > 0,
  }));

  const rawGifts = Array.isArray(orderDoc.gifts) ? orderDoc.gifts : [];
  const gifts = rawGifts.map((rawGift: unknown, index: number) => {
    const g = (rawGift && typeof rawGift === "object" ? rawGift : {}) as {
      id?: unknown;
      name?: unknown;
      amount?: unknown;
      cart?: unknown;
      credit?: { amount?: unknown };
    };
    return {
      id: typeof g.id === "string" && g.id ? g.id : `${orderId}-${index}`,
      name: typeof g.name === "string" ? g.name : "",
      amountEur: typeof g.amount === "number" ? g.amount : 0,
      creditEur: typeof g.credit?.amount === "number" ? g.credit.amount : 0,
      treatmentsCount: Array.isArray(g.cart) ? g.cart.length : 0,
    };
  });

  const sendTo =
    orderDoc.sendTo && typeof orderDoc.sendTo === "object"
      ? (orderDoc.sendTo as CheckoutSendToInput)
      : undefined;

  return {
    orderId,
    email: typeof orderDoc.email === "string" ? orderDoc.email : "",
    totalEur: options.totalEurOverride ?? resolveOrderTotalEur(orderDoc),
    payed: Boolean(orderDoc.payed),
    timestamp: typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0,
    locale: options.locale,
    siteOrigin: options.webOrigin,
    items,
    gifts,
    ...(sendTo ? { sendTo } : {}),
    centers: centers.map((c) => ({
      label: c.label,
      address: c.address,
      phone: c.phone,
    })),
  };
}

export interface ConfirmSabadellOrderOptions {
  orderId: string;
  returnToken?: string;
  authenticatedCustomer?: AuthSessionUser | null;
  trustedWebhook?: boolean;
  mailer?: AuthMailer;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin: string;
  apiOrigin?: string;
  logger?: { warn: (obj: Record<string, unknown>, msg: string) => void };
}

/**
 * Verifies an order with PAYCOMET server-to-server (`orderInfo`), atomically transitions
 * `payed: false -> true`, records `cash`, and dispatches confirmation email + Gift PDFs.
 */
export async function confirmSabadellOrder(
  db: Db,
  sabadell: SabadellClient,
  options: ConfirmSabadellOrderOptions,
): Promise<CheckoutOrderConfirmation> {
  const cleanOrderId = options.orderId.trim();
  if (!cleanOrderId) {
    throw new CheckoutError("ORDER_NOT_FOUND", "Order ID is required", 400);
  }

  const idFilter = buildOrderIdFilter(cleanOrderId);
  const existing = await db.collection("orders").findOne(idFilter);
  if (!existing) {
    throw new CheckoutError("ORDER_NOT_FOUND", "Order not found", 404);
  }

  const orderEmail = typeof existing.email === "string" ? normalizeEmail(existing.email) : "";
  const orderUserId = existing.userId ? String(existing.userId) : "";

  const hasValidToken = Boolean(
    options.returnToken && sabadell.verifyReturnToken(cleanOrderId, options.returnToken),
  );
  const ownsViaSession = Boolean(
    options.authenticatedCustomer &&
    options.authenticatedCustomer.emailVerified &&
    (options.authenticatedCustomer.email === orderEmail ||
      (options.authenticatedCustomer.legacyUserId &&
        options.authenticatedCustomer.legacyUserId === orderUserId)),
  );

  if (!options.trustedWebhook && !hasValidToken && !ownsViaSession) {
    throw new CheckoutError("FORBIDDEN", "Not authorized to confirm this order", 403);
  }

  const receiptToken = options.orderReceiptTokens?.signToken(cleanOrderId);

  if (existing.payed === true) {
    const items = await resolveOrderItemTitles(db, existing);
    return mapOrderToConfirmation(existing, items, receiptToken);
  }

  if (!sabadell.isConfigured) {
    throw new CheckoutError("GATEWAY_UNAVAILABLE", "Sabadell gateway is not configured", 503);
  }

  const info = await sabadell.orderInfo(cleanOrderId);
  const payment = info.payment;
  const isCompleted =
    info.errorCode === 0 &&
    payment &&
    payment.state === 1 &&
    (payment.response === "OK" || payment.stateName === "Completado");

  if (!isCompleted) {
    throw new CheckoutError(
      "PAYMENT_NOT_COMPLETED",
      "Payment is not completed according to Banco Sabadell",
      402,
    );
  }

  if (payment.order && String(payment.order) !== cleanOrderId) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET order reference mismatch", 400);
  }
  if (payment.terminal !== undefined && Number(payment.terminal) !== sabadell.terminal) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET terminal mismatch", 400);
  }
  if (payment.currency && String(payment.currency).toUpperCase() !== "EUR") {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET currency mismatch", 400);
  }
  if (Number(payment.amount) !== Number(existing.amount)) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET amount mismatch", 400);
  }

  const updated = await db.collection("orders").findOneAndUpdate(
    { ...idFilter, payed: false },
    {
      $set: {
        payed: true,
        payedAt: Date.now(),
        sabadellState: payment.stateName ?? "Completado",
        ...(payment.authCode ? { sabadellAuthCode: payment.authCode } : {}),
      },
    },
    { returnDocument: "after" },
  );

  const finalizedDoc = updated ?? (await db.collection("orders").findOne(idFilter)) ?? existing;
  const items = await resolveOrderItemTitles(db, finalizedDoc);
  const confirmation = mapOrderToConfirmation(finalizedDoc, items, receiptToken);

  // Only the caller that won the atomic `payed: false -> true` transition writes cash & sends email.
  if (updated) {
    const existingCash = await db.collection("cash").findOne({ orderId: cleanOrderId });
    if (!existingCash) {
      const flatCartIds = [
        ...(Array.isArray(finalizedDoc.cart)
          ? finalizedDoc.cart.map((c: { id?: unknown }) => (typeof c?.id === "string" ? c.id : ""))
          : []),
        ...(Array.isArray(finalizedDoc.gifts)
          ? finalizedDoc.gifts.flatMap((g: { cart?: Array<{ id?: unknown }> }) =>
              Array.isArray(g?.cart)
                ? g.cart.map((c) => (typeof c?.id === "string" ? c.id : ""))
                : [],
            )
          : []),
      ].filter(Boolean);

      await db.collection("cash").insertOne({
        _id: new ObjectId(),
        clientId: orderUserId,
        date: Date.now(),
        description: "Compra online",
        type: "sabadell",
        user: "online",
        amount: Math.round((confirmation.amountCents / 100) * 100) / 100,
        orderId: cleanOrderId,
        cart: flatCartIds,
      });
    }

    if (orderUserId) {
      const userFilter = ObjectId.isValid(orderUserId)
        ? { _id: new ObjectId(orderUserId) }
        : { _id: orderUserId as unknown as ObjectId };
      await db.collection("users").updateOne(userFilter, {
        $set: {
          lastBoughtOnline: confirmation.timestamp || Date.now(),
          isSmartInactive: false,
        },
      });
    }

    if (options.mailer && confirmation.email) {
      try {
        const locale: "es" | "en" = finalizedDoc.locale === "en" ? "en" : "es";
        const attachments: EmailAttachment[] = [];
        const shortId = cleanOrderId.slice(-8).toUpperCase();

        const orderPdfPayload = await buildOrderPdfPayloadFromDoc(db, finalizedDoc, {
          locale,
          webOrigin: options.webOrigin,
          totalEurOverride: Math.round((confirmation.amountCents / 100) * 100) / 100,
        });
        const orderPdfBuffer = await createOrderPdfBuffer(orderPdfPayload);
        attachments.push({
          filename: `pedido-${shortId.toLowerCase()}.pdf`,
          content: orderPdfBuffer,
          contentType: "application/pdf",
        });

        if (Array.isArray(finalizedDoc.gifts) && finalizedDoc.gifts.length > 0) {
          const publicTreatments = await listPublicTreatments(db);
          for (let i = 0; i < finalizedDoc.gifts.length; i += 1) {
            const rawGift = finalizedDoc.gifts[i] as {
              id?: string;
              name?: string;
              message?: string;
              cart?: Array<{ id?: string }>;
              credit?: { amount?: number };
            };
            const giftId = rawGift.id || `${cleanOrderId}-${i}`;
            const giftName = rawGift.name || "";
            const cartIds = Array.isArray(rawGift.cart)
              ? rawGift.cart.map((c) => c.id).filter((id): id is string => typeof id === "string")
              : [];
            const credit = typeof rawGift.credit?.amount === "number" ? rawGift.credit.amount : 0;
            const groupedItems = groupGiftTreatments(
              publicTreatments,
              cartIds,
              locale,
              options.webOrigin,
            );

            const pdfBuffer = await createGiftPdfBuffer({
              giftId,
              name: giftName,
              credit,
              items: groupedItems,
              locale,
              siteOrigin: options.webOrigin,
              message: rawGift.message,
            });

            attachments.push({
              filename: sanitizePdfAttachmentName(giftName),
              content: pdfBuffer,
              contentType: "application/pdf",
            });
          }
        }

        const apiOrigin = stripTrailingSlashes(options.apiOrigin ?? options.webOrigin);
        const orderPdfUrl = receiptToken
          ? `${apiOrigin}/api/order-pdf/${encodeURIComponent(cleanOrderId)}?lang=${locale}&download=1&token=${encodeURIComponent(receiptToken)}`
          : undefined;

        const emailPayload = buildOrderConfirmationEmailMessage({
          orderId: cleanOrderId,
          email: confirmation.email,
          locale,
          totalCents: confirmation.amountCents,
          webOrigin: options.webOrigin,
          items: confirmation.items,
          gifts: confirmation.gifts.map((g) => ({
            id: g.id,
            name: g.name,
            amountEur: g.amountEur,
          })),
          sendTo: confirmation.sendTo,
          orderPdfUrl,
          attachments,
        });

        await options.mailer.sendEmail(emailPayload);
      } catch (err) {
        options.logger?.warn(
          { err, orderId: cleanOrderId },
          "Order confirmed but confirmation email dispatch failed",
        );
      }
    }
  }

  return confirmation;
}
