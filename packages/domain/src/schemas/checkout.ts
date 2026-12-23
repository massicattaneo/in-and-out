import { z } from "zod";
import { orderSendToSchema } from "./orders.js";
import { treatmentCodeSchema } from "./primitives.js";

export const checkoutItemKindSchema = z.enum(["product", "treatment", "bonus", "beautyParty"]);
export type CheckoutItemKind = z.infer<typeof checkoutItemKindSchema>;

export const checkoutItemInputSchema = z.object({
  id: z.string().trim().min(1).max(64),
  kind: checkoutItemKindSchema,
  quantity: z.number().int().min(1).max(50),
});
export type CheckoutItemInput = z.infer<typeof checkoutItemInputSchema>;

export const checkoutGiftInputSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    treatmentIds: z.array(treatmentCodeSchema).max(50),
    credit: z.number().finite().min(0).max(2000),
    message: z.string().trim().max(500).optional(),
  })
  .refine((gift) => gift.treatmentIds.length > 0 || gift.credit > 0, {
    message: "Gift card must include at least one treatment or gift credit",
  });
export type CheckoutGiftInput = z.infer<typeof checkoutGiftInputSchema>;

export const checkoutSendToInputSchema = z.object({
  name: z.string().trim().max(120).optional(),
  address: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  cap: z.string().trim().max(20).optional(),
  tel: z.string().trim().max(30).optional(),
  isGift: z.number().int().min(0).max(1).optional(),
});
export type CheckoutSendToInput = z.infer<typeof checkoutSendToInputSchema>;

export const checkoutQuoteInputSchema = z.object({
  items: z.array(checkoutItemInputSchema).max(50),
  gifts: z.array(checkoutGiftInputSchema).max(20),
});
export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteInputSchema>;

export const checkoutSubmitInputSchema = z
  .object({
    email: z.string().trim().email().max(160),
    items: z.array(checkoutItemInputSchema).max(50),
    gifts: z.array(checkoutGiftInputSchema).max(20),
    sendTo: checkoutSendToInputSchema.optional(),
    acceptTerms: z.literal(true),
    expectedTotalCents: z.number().int().positive(),
    locale: z.enum(["es", "en"]).default("es"),
    checkoutNonce: z.string().trim().min(8).max(128).optional(),
  })
  .refine((payload) => payload.items.length > 0 || payload.gifts.length > 0, {
    message: "Checkout cart cannot be empty",
  });
export type CheckoutSubmitInput = z.infer<typeof checkoutSubmitInputSchema>;

export const checkoutQuoteLineItemSchema = z.object({
  id: z.string().min(1),
  kind: checkoutItemKindSchema,
  title: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
  lineTotalCents: z.number().int().nonnegative(),
});
export type CheckoutQuoteLineItem = z.infer<typeof checkoutQuoteLineItemSchema>;

export const checkoutQuoteGiftSchema = z.object({
  index: z.number().int().nonnegative(),
  name: z.string().min(1),
  treatmentIds: z.array(treatmentCodeSchema),
  creditEur: z.number().nonnegative(),
  treatmentsTotalCents: z.number().int().nonnegative(),
  discountCents: z.number().int().nonnegative(),
  totalCents: z.number().int().positive(),
  message: z.string().optional(),
});
export type CheckoutQuoteGift = z.infer<typeof checkoutQuoteGiftSchema>;

export const checkoutQuoteResponseSchema = z.object({
  items: z.array(checkoutQuoteLineItemSchema),
  gifts: z.array(checkoutQuoteGiftSchema),
  hasProducts: z.boolean(),
  requiresAuth: z.boolean(),
  productsSubtotalCents: z.number().int().nonnegative(),
  subtotalCents: z.number().int().nonnegative(),
  bundleDiscountCents: z.number().int().nonnegative(),
  shippingCents: z.number().int().nonnegative(),
  freeShippingThresholdCents: z.number().int().nonnegative(),
  totalCents: z.number().int().nonnegative(),
  currency: z.literal("EUR"),
});
export type CheckoutQuoteResponse = z.infer<typeof checkoutQuoteResponseSchema>;

export const sabadellCheckoutConfigSchema = z.object({
  enabled: z.boolean(),
  jetId: z.string().nullable(),
  iframeUrl: z.string().url(),
  freeShippingThresholdEur: z.number().nonnegative(),
  shippingFeeEur: z.number().nonnegative(),
  testMode: z.boolean(),
});
export type SabadellCheckoutConfig = z.infer<typeof sabadellCheckoutConfigSchema>;

export const checkoutOrderConfirmationGiftSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  name: z.string(),
  amountEur: z.number().nonnegative(),
  creditEur: z.number().nonnegative(),
  treatmentsCount: z.number().int().nonnegative(),
});
export type CheckoutOrderConfirmationGift = z.infer<typeof checkoutOrderConfirmationGiftSchema>;

export const checkoutOrderConfirmationItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type CheckoutOrderConfirmationItem = z.infer<typeof checkoutOrderConfirmationItemSchema>;

export const CHECKOUT_ERROR_CODES = [
  "EMPTY_CART",
  "INVALID_CART_ITEM",
  "AUTH_REQUIRED",
  "INVALID_SHIPPING",
  "PRICE_CHANGED",
  "DUPLICATE_SUBMISSION",
  "ORDER_NOT_FOUND",
  "FORBIDDEN",
  "PAYMENT_NOT_COMPLETED",
  "PAYMENT_AMOUNT_MISMATCH",
  "GATEWAY_UNAVAILABLE",
] as const;
export const checkoutErrorCodeSchema = z.enum(CHECKOUT_ERROR_CODES);
export type CheckoutErrorCode = z.infer<typeof checkoutErrorCodeSchema>;

export const CHECKOUT_ERROR_QUERY_SLUGS = [
  "empty_cart",
  "invalid_item",
  "auth_required",
  "invalid_shipping",
  "price_changed",
  "duplicate_submission",
  "order_not_found",
  "forbidden",
  "payment_not_completed",
  "payment_amount_mismatch",
  "gateway_unavailable",
  "payment_declined",
  "card_rejected",
  "card_token_missing",
  "confirm_failed",
] as const;
export const checkoutErrorQuerySlugSchema = z.enum(CHECKOUT_ERROR_QUERY_SLUGS);
export type CheckoutErrorQuerySlug = z.infer<typeof checkoutErrorQuerySlugSchema>;

export const CHECKOUT_ERROR_CODE_TO_QUERY_SLUG: Readonly<
  Record<CheckoutErrorCode, CheckoutErrorQuerySlug>
> = {
  EMPTY_CART: "empty_cart",
  INVALID_CART_ITEM: "invalid_item",
  AUTH_REQUIRED: "auth_required",
  INVALID_SHIPPING: "invalid_shipping",
  PRICE_CHANGED: "price_changed",
  DUPLICATE_SUBMISSION: "duplicate_submission",
  ORDER_NOT_FOUND: "order_not_found",
  FORBIDDEN: "forbidden",
  PAYMENT_NOT_COMPLETED: "payment_not_completed",
  PAYMENT_AMOUNT_MISMATCH: "payment_amount_mismatch",
  GATEWAY_UNAVAILABLE: "gateway_unavailable",
};

export const checkoutOrderConfirmationSchema = z.object({
  orderId: z.string().min(1),
  amountCents: z.number().int().nonnegative(),
  currency: z.literal("EUR"),
  payed: z.boolean(),
  email: z.string().email(),
  created: z.string(),
  timestamp: z.number(),
  hasProducts: z.boolean(),
  sendTo: orderSendToSchema.optional(),
  items: z.array(checkoutOrderConfirmationItemSchema),
  gifts: z.array(checkoutOrderConfirmationGiftSchema),
  receiptToken: z.string().optional(),
});
export type CheckoutOrderConfirmation = z.infer<typeof checkoutOrderConfirmationSchema>;
