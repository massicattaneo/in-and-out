import {
  centsToEur,
  checkoutSubmitInputSchema,
  type AuthSessionUser,
  type CheckoutQuoteGift,
  type CheckoutQuoteLineItem,
  type CheckoutQuoteResponse,
  type CheckoutSendToInput,
  type CheckoutSubmitInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { findLegacyUserByEmail, normalizeEmail } from "../customerAccount.js";
import { CheckoutError } from "./checkoutError.js";
import { validateShippingAddress, type ValidatedShippingAddress } from "./checkoutSettings.js";
import { computeAuthoritativeOrderQuote } from "./orderQuote.js";

const DUPLICATE_NONCE_WINDOW_MS = 10 * 60 * 1000;

export interface PendingSabadellOrderResult {
  orderId: string;
  userId: string;
  quote: CheckoutQuoteResponse;
  validatedSendTo?: ValidatedShippingAddress;
  email: string;
}

async function resolveOrCreateOrderUserId(
  db: Db,
  email: string,
  options: {
    authenticatedCustomer?: AuthSessionUser | null;
    sendTo?: CheckoutSendToInput;
    locale: "es" | "en";
    nowMs: number;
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
        { $set: { lastActionOnline: options.nowMs } },
      );
    return existing._id;
  }

  const newUserId = new ObjectId();
  await db.collection("users").insertOne({
    _id: newUserId,
    created: options.nowMs,
    email: normalized,
    name: options.sendTo?.name?.trim() ?? "",
    surname: "",
    tel: options.sendTo?.tel?.trim() ?? "",
    lang: options.locale,
    privacy: true,
    user: "online",
    isSmartInactive: true,
    lastActionOnline: options.nowMs,
    notifications: {
      bookReminder: "email",
      promotions: "none",
    },
  });

  return newUserId.toHexString();
}

function parseCheckoutSubmitInput(rawInput: CheckoutSubmitInput): CheckoutSubmitInput {
  const parsed = checkoutSubmitInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new CheckoutError(
      "INVALID_CART_ITEM",
      parsed.error.issues[0]?.message ?? "Invalid checkout payload",
      400,
    );
  }
  return parsed.data;
}

function assertQuoteMatchesSubmission(
  quote: CheckoutQuoteResponse,
  expectedTotalCents: number,
): void {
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

  if (quote.totalCents !== expectedTotalCents) {
    throw new CheckoutError(
      "PRICE_CHANGED",
      "Order total changed; please review your bag and try again",
      409,
    );
  }
}

async function assertUniqueCheckoutNonce(
  db: Db,
  checkoutNonce: string | undefined,
  nowMs: number,
): Promise<void> {
  if (!checkoutNonce) return;

  const existingWithNonce = await db.collection("orders").findOne({
    checkoutNonce,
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

function expandOrderCartItems(
  items: readonly CheckoutQuoteLineItem[],
): Array<{ id: string; used: boolean }> {
  const expandedCart: Array<{ id: string; used: boolean }> = [];
  for (const item of items) {
    for (let index = 0; index < item.quantity; index += 1) {
      expandedCart.push({ id: item.id, used: false });
    }
  }
  return expandedCart;
}

function buildOrderGiftDocuments(orderId: string, gifts: readonly CheckoutQuoteGift[]) {
  return gifts.map((gift) => ({
    id: `${orderId}-${gift.index}`,
    name: gift.name,
    amount: centsToEur(gift.totalCents),
    ...(gift.message ? { message: gift.message } : {}),
    cart: gift.treatmentIds.map((treatmentId) => ({ id: treatmentId, used: false })),
    credit: {
      amount: gift.creditEur,
      used: gift.creditEur === 0,
    },
  }));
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
  const input = parseCheckoutSubmitInput(rawInput);

  const quote = await computeAuthoritativeOrderQuote(
    db,
    { items: input.items, gifts: input.gifts },
    { authenticated: Boolean(options.authenticatedCustomer), nowMs },
  );
  assertQuoteMatchesSubmission(quote, input.expectedTotalCents);

  const validatedSendTo = quote.hasProducts ? validateShippingAddress(input.sendTo) : undefined;
  await assertUniqueCheckoutNonce(db, input.checkoutNonce, nowMs);

  const email = normalizeEmail(options.authenticatedCustomer?.email ?? input.email);
  const userId = await resolveOrCreateOrderUserId(db, email, {
    authenticatedCustomer: options.authenticatedCustomer,
    sendTo: validatedSendTo ?? input.sendTo,
    locale: input.locale,
    nowMs,
  });

  const orderObjectId = new ObjectId();
  const orderId = orderObjectId.toHexString();

  await db.collection("orders").insertOne({
    _id: orderObjectId,
    amount: quote.totalCents,
    cart: expandOrderCartItems(quote.items),
    created: new Date(nowMs).toISOString(),
    timestamp: nowMs,
    email,
    payed: false,
    userId,
    locale: input.locale,
    ...(input.checkoutNonce ? { checkoutNonce: input.checkoutNonce } : {}),
    ...(validatedSendTo ? { sendTo: validatedSendTo } : {}),
    gifts: buildOrderGiftDocuments(orderId, quote.gifts),
  });

  return {
    orderId,
    userId,
    quote,
    validatedSendTo,
    email,
  };
}
