import {
  checkoutErrorQuerySlugSchema,
  isBasicEmail,
  type CheckoutErrorQuerySlug,
  type CheckoutSubmitInput,
  type SabadellCheckoutConfig,
} from "@in-and-out/domain";
import type { CartItem } from "../cartStore";
import type { COPY, Locale } from "../i18n";

export interface CheckoutReturnParams {
  status: string | null;
  orderId: string | null;
  token: string | null;
  error: string | null;
}

export interface CheckoutShippingFields {
  name: string;
  phone: string;
  address: string;
  city: string;
  cap: string;
  isGift: boolean;
}

export interface CheckoutQuoteRequest {
  items: Array<{
    id: string;
    kind: "product" | "treatment" | "bonus" | "beautyParty";
    quantity: number;
  }>;
  gifts: Array<{
    name: string;
    treatmentIds: Array<`TRT-${number}`>;
    credit: number;
    message?: string;
  }>;
}

export const DEFAULT_CHECKOUT_CONFIG: SabadellCheckoutConfig = {
  enabled: false,
  jetId: null,
  iframeUrl: "https://api.paycomet.com/gateway/paycomet.jetiframe.js",
  freeShippingThresholdEur: 60,
  shippingFeeEur: 6,
  testMode: true,
};

const CHECKOUT_ERROR_KEY_BY_SLUG: Record<
  CheckoutErrorQuerySlug,
  keyof typeof COPY.checkout.errors
> = {
  payment_declined: "payment_declined",
  card_rejected: "card_rejected",
  card_token_missing: "card_token_missing",
  price_changed: "price_changed",
  auth_required: "auth_required",
  invalid_shipping: "invalid_shipping",
  duplicate_submission: "duplicate_submission",
  gateway_unavailable: "gateway_unavailable",
  confirm_failed: "confirm_failed",
  empty_cart: "generic",
  invalid_item: "generic",
  order_not_found: "generic",
  forbidden: "generic",
  payment_not_completed: "generic",
  payment_amount_mismatch: "generic",
};

export function isValidEmail(email: string): boolean {
  return isBasicEmail(email);
}

export function isValidSpanishCap(cap: string): boolean {
  return /^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(cap.trim());
}

export function isShippingFieldsValid(fields: CheckoutShippingFields): boolean {
  const digits = fields.phone.replace(/\D/g, "");
  return (
    fields.name.trim().length >= 2 &&
    fields.address.trim().length >= 5 &&
    fields.city.trim().length >= 2 &&
    isValidSpanishCap(fields.cap) &&
    digits.length >= 7
  );
}

export function buildQuoteRequestFromCart(cartItems: readonly CartItem[]): CheckoutQuoteRequest {
  const items: CheckoutQuoteRequest["items"] = [];
  const gifts: CheckoutQuoteRequest["gifts"] = [];

  for (const item of cartItems) {
    if (item.kind === "gift") {
      appendGiftQuoteEntries(item, gifts);
    } else {
      items.push({
        id: item.id,
        kind: item.kind,
        quantity: item.quantity,
      });
    }
  }

  return { items, gifts };
}

function appendGiftQuoteEntries(item: CartItem, gifts: CheckoutQuoteRequest["gifts"]): void {
  if (!item.giftConfig) return;
  const validTreatmentIds = item.giftConfig.treatmentIds.filter((id): id is `TRT-${number}` =>
    /^TRT-\d+$/.test(id),
  );
  for (let q = 0; q < item.quantity; q += 1) {
    gifts.push({
      name: item.giftConfig.name,
      treatmentIds: validTreatmentIds,
      credit: item.giftConfig.credit,
      ...(item.giftConfig.message ? { message: item.giftConfig.message } : {}),
    });
  }
}

let fallbackNonceCounter = 0;

export function createCheckoutNonce(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  }
  fallbackNonceCounter += 1;
  return `nonce-${Date.now()}-${fallbackNonceCounter}`;
}

export function resolveKnownErrorKey(rawSlug: string | null): keyof typeof COPY.checkout.errors {
  const parsed = checkoutErrorQuerySlugSchema.safeParse(rawSlug);
  if (!parsed.success) return "generic";
  return CHECKOUT_ERROR_KEY_BY_SLUG[parsed.data];
}

export function parseReturnParamsFromSearch(rawSearch: string): CheckoutReturnParams {
  const search = new URLSearchParams(rawSearch);
  return {
    status: search.get("status") ?? (search.get("success") ? "ok" : null),
    orderId: search.get("orderId") ?? search.get("r"),
    token: search.get("token"),
    error: search.get("error"),
  };
}

export function buildSerializedCheckoutPayload(params: {
  email: string;
  quoteRequest: CheckoutQuoteRequest;
  hasProducts: boolean;
  shipping: CheckoutShippingFields;
  totalCents: number;
  locale: Locale;
  checkoutNonce: string;
}): string {
  const payload: CheckoutSubmitInput = {
    email: params.email.trim(),
    items: params.quoteRequest.items,
    gifts: params.quoteRequest.gifts,
    ...(params.hasProducts
      ? {
          sendTo: {
            name: params.shipping.name.trim(),
            address: params.shipping.address.trim(),
            city: params.shipping.city.trim(),
            cap: params.shipping.cap.trim(),
            tel: params.shipping.phone.trim(),
            isGift: params.shipping.isGift ? 1 : 0,
          },
        }
      : {}),
    acceptTerms: true,
    expectedTotalCents: params.totalCents,
    locale: params.locale,
    checkoutNonce: params.checkoutNonce,
  };
  return JSON.stringify(payload);
}
