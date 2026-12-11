import { z } from "zod";
import { desktopClientOrderSendToSchema } from "./desktopClients.js";

/** Grouped product line inside a pending online product shipment. */
export const desktopPendingProductOrderItemSchema = z.object({
  productId: z.string(),
  title: z.string(),
  productQuantity: z.string(),
  count: z.number().int().positive(),
});
export type DesktopPendingProductOrderItem = z.infer<typeof desktopPendingProductOrderItemSchema>;

/** Buyer summary linked to a pending online product order. */
export const desktopPendingProductOrderClientSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  email: z.string(),
});
export type DesktopPendingProductOrderClient = z.infer<
  typeof desktopPendingProductOrderClientSchema
>;

/** Paid online order containing at least one unsent product (`PRD-*`) item. */
export const desktopPendingProductOrderSchema = z.object({
  orderId: z.string(),
  timestamp: z.number(),
  amountEur: z.number(),
  pendingProductCount: z.number().int().positive(),
  client: desktopPendingProductOrderClientSchema.nullable(),
  products: z.array(desktopPendingProductOrderItemSchema),
  sendTo: desktopClientOrderSendToSchema.nullable(),
});
export type DesktopPendingProductOrder = z.infer<typeof desktopPendingProductOrderSchema>;

/** Input for marking all pending product items in an online order as sent. */
export const desktopMarkOrderProductsSentInputSchema = z.object({
  orderId: z.string().min(1),
});
export type DesktopMarkOrderProductsSentInput = z.infer<
  typeof desktopMarkOrderProductsSentInputSchema
>;

/** Result returned after marking pending product items in an online order as sent. */
export const desktopMarkOrderProductsSentResultSchema = z.object({
  ok: z.literal(true),
  markedCount: z.number().int().positive(),
});
export type DesktopMarkOrderProductsSentResult = z.infer<
  typeof desktopMarkOrderProductsSentResultSchema
>;
