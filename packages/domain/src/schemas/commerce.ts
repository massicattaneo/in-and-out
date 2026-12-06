import { z } from "zod";
import { legacyCenterIdSchema, mongoIdOrEmptySchema, mongoIdSchema } from "./primitives.js";

export const legacyUserNotificationsSchema = z.object({
  bookReminder: z.enum(["email", "push"]),
  promotions: z.enum(["email", "push", "none"]),
  news: z.string().optional(),
});

/** Document schema for the legacy `users` collection. */
export const legacyUserDocSchema = z.object({
  _id: mongoIdSchema,
  created: z.number(),
  email: z.string(),
  _email: z.string().optional(),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  hash: z.string().optional(),
  active: z.boolean().optional(),
  activationCode: z.string().optional(),
  lang: z.string().optional(),
  privacy: z.boolean().optional(),
  user: z.union([legacyCenterIdSchema, z.literal("whatsapp")]).optional(),
  isSmartInactive: z.boolean().optional(),
  deleted: z.boolean().optional(),
  notes: z.string().optional(),
  notifications: legacyUserNotificationsSchema,
  fb_id: z.string().optional(),
  fb_cardId: z.string().optional(),
  ip: z.string().optional(),
  lastActionOnline: z.number().optional(),
  lastBoughtOnline: z.number().optional(),
  lastBookOnline: z.number().optional(),
  lastVisited: z.number().optional(),
  lastVisitedCenterIndex: z.number().optional(),
});
export type LegacyUserDoc = z.infer<typeof legacyUserDocSchema>;

export const orderCartItemSchema = z.object({
  id: z.string().min(1),
  used: z.boolean(),
  timestamp: z.number().optional(),
});

export const orderGiftSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  amount: z.number(),
  message: z.string().optional(),
  cart: z.array(orderCartItemSchema),
  credit: z.object({
    amount: z.number(),
    used: z.boolean(),
    timestamp: z.number().optional(),
  }),
});

/** Public-facing gift card DTO exposed on the gift redemption route. */
export const publicGiftSchema = orderGiftSchema;
export type PublicGift = z.infer<typeof publicGiftSchema>;

export const orderSendToSchema = z.object({
  name: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  cap: z.string().optional(),
  tel: z.string().optional(),
  isGift: z.number().optional(),
});

/** Document schema for the `orders` collection. */
export const orderDocSchema = z.object({
  _id: mongoIdSchema,
  amount: z.number(),
  cart: z.array(orderCartItemSchema),
  created: z.string(),
  timestamp: z.number(),
  email: z.string(),
  last4: z.string().optional(),
  payed: z.boolean(),
  payedCheckTimestamp: z.number().optional(),
  stripeId: z.string().optional(),
  sabadellUserId: mongoIdOrEmptySchema.optional(),
  userId: mongoIdSchema.nullable(),
  billNumber: z.string().optional(),
  sendTo: orderSendToSchema.optional(),
  gifts: z.array(orderGiftSchema),
});
export type OrderDoc = z.infer<typeof orderDocSchema>;

export const bonusTreatmentTransactionSchema = z.object({
  treatmentId: z.string().min(1),
  created: z.number(),
  centerId: z.string().optional(),
});

export const bonusCreditTransactionSchema = z.object({
  amount: z.number(),
  note: z.string(),
  created: z.number(),
  centerId: z.string().optional(),
});

export const bonusTransactionSchema = z.union([
  bonusTreatmentTransactionSchema,
  bonusCreditTransactionSchema,
]);

/** Document schema for the `bonus` collection. */
export const bonusDocSchema = z.object({
  _id: mongoIdSchema,
  clientId: mongoIdSchema,
  created: z.number(),
  credit: z.number(),
  finished: z.boolean(),
  orderId: mongoIdSchema.optional(),
  payed: z.number().optional(),
  price: z.number().optional(),
  title: z.string().optional(),
  note: z.string().optional(),
  value: z.string().optional(),
  ip: z.string().optional(),
  transactionId: mongoIdOrEmptySchema,
  transactions: z.array(bonusTransactionSchema),
  treatments: z.array(z.string()),
});
export type BonusDoc = z.infer<typeof bonusDocSchema>;

export const cashBillInfoSchema = z.object({
  name: z.string().optional(),
  nif: z.string().optional(),
  cap: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
});

/** Document schema for the `cash` collection. */
export const cashDocSchema = z.object({
  _id: mongoIdSchema,
  amount: z.number(),
  clientId: mongoIdOrEmptySchema,
  date: z.number(),
  description: z.string(),
  type: z.enum(["tarjeta", "efectivo", "stripe", "sabadell"]),
  user: legacyCenterIdSchema,
  billNumber: z.string().optional(),
  billInfo: cashBillInfoSchema.optional(),
  orderId: mongoIdSchema.optional(),
  isDeposit: z.boolean().optional(),
  cart: z.array(z.string()),
  fb_id: z.string().optional(),
  name: z.string().optional(),
  ip: z.string().optional(),
});
export type CashDoc = z.infer<typeof cashDocSchema>;

export const billFileSchema = z.object({
  _id: mongoIdSchema.optional(),
  id: mongoIdSchema.optional(),
  ext: z.string(),
  googleRef: z.string(),
  name: z.string(),
});

export const billEmitterSchema = z.object({
  address: z.string(),
  cif: z.string(),
  company: z.string(),
});

/** Document schema for the `bills` collection. */
export const billDocSchema = z.object({
  _id: mongoIdSchema,
  amount: z.number(),
  date: z.string(),
  deducted: z.boolean(),
  emitter: billEmitterSchema,
  files: z.array(billFileSchema),
  iva: z.number(),
  number: z.string(),
  type: z.enum(["efectivo", "tarjeta"]),
  ip: z.string().optional(),
});
export type BillDoc = z.infer<typeof billDocSchema>;

/** Document schema for the `bbva` collection. */
export const bbvaDocSchema = z.object({
  _id: mongoIdSchema,
  type: z.enum([
    "pos-deposit",
    "cash-deposit",
    "stripe-deposit",
    "social-security-payment",
    "tax-payment",
    "salary-payment",
    "wire-payment",
    "credit-card-payment",
    "direct-bank-payment",
    "generic-payment",
    "generic-deposit",
  ]),
  amount: z.number(),
  date: z.number(),
  user: legacyCenterIdSchema.nullable(),
  description: z.string(),
});
export type BbvaDoc = z.infer<typeof bbvaDocSchema>;

export const communicationDataSchema = z
  .object({
    email: z.string(),
    name: z.string().optional(),
    centerIndex: z.number().optional(),
    centerLabel: z.string().optional(),
    centerPlaceId: z.string().optional(),
    html: z.string().optional(),
    subject: z.string().optional(),
    url: z.string().optional(),
  })
  .passthrough();

/** Document schema for the `communications` collection. */
export const communicationDocSchema = z.object({
  _id: mongoIdSchema,
  type: z.enum(["email"]),
  action: z.enum(["customEmail", "dayBill", "googleReview", "privacyEmail"]),
  data: communicationDataSchema,
  clientId: mongoIdSchema,
  date: z.number(),
  sent: z.boolean(),
  isSending: z.boolean().optional(),
});
export type CommunicationDoc = z.infer<typeof communicationDocSchema>;
