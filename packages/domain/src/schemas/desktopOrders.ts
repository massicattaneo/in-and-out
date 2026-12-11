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

/** Grouped treatment or bonus card item inside an online gift. */
export const desktopPendingGiftItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
  kind: z.enum(["treatment", "bonusCard", "unknown"]),
  count: z.number().int().positive(),
});
export type DesktopPendingGiftItem = z.infer<typeof desktopPendingGiftItemSchema>;

/** Unused online gift belonging to a paid order. */
export const desktopPendingOnlineGiftSchema = z.object({
  giftId: z.string(),
  orderId: z.string(),
  timestamp: z.number(),
  expired: z.boolean(),
  recipientName: z.string(),
  amountEur: z.number(),
  creditAmountEur: z.number(),
  buyer: desktopPendingProductOrderClientSchema.nullable(),
  cartIds: z.array(z.string()),
  items: z.array(desktopPendingGiftItemSchema),
});
export type DesktopPendingOnlineGift = z.infer<typeof desktopPendingOnlineGiftSchema>;

/** Input for marking an online gift as completely used. */
export const desktopUseOnlineGiftInputSchema = z.object({
  orderId: z.string().min(1),
  giftId: z.string().min(1),
});
export type DesktopUseOnlineGiftInput = z.infer<typeof desktopUseOnlineGiftInputSchema>;

/** Input for converting an online gift into one or more bonuses for a client. */
export const desktopConvertOnlineGiftInputSchema = z.object({
  orderId: z.string().min(1),
  giftId: z.string().min(1),
  targetClientId: z.string().min(1),
});
export type DesktopConvertOnlineGiftInput = z.infer<typeof desktopConvertOnlineGiftInputSchema>;

/** Result returned after converting an online gift into client bonus(es). */
export const desktopConvertOnlineGiftResultSchema = z.object({
  ok: z.literal(true),
  targetClientId: z.string(),
  createdBonusIds: z.array(z.string()),
});
export type DesktopConvertOnlineGiftResult = z.infer<typeof desktopConvertOnlineGiftResultSchema>;

/** Input for resolving a scanned or manually entered QR code in the center header. */
export const desktopResolveQrInputSchema = z.object({
  code: z.string().trim().min(1).max(500),
});
export type DesktopResolveQrInput = z.infer<typeof desktopResolveQrInputSchema>;

/** Resolution target for a scanned QR code (online gift, client record, or unrecognized). */
export const desktopResolveQrResponseSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("gift"),
    giftId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("client"),
    clientId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("not_found"),
  }),
]);
export type DesktopResolveQrResponse = z.infer<typeof desktopResolveQrResponseSchema>;
