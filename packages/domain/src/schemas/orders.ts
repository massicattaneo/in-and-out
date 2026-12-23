import { z } from "zod";
import { mongoIdOrEmptySchema, mongoIdSchema } from "./primitives.js";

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
