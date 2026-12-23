import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

export const desktopClientBonusTreatmentItemSchema = z.object({
  index: z.number().int().nonnegative(),
  treatmentId: z.string().min(1),
  title: z.string(),
  used: z.boolean(),
  usedAt: z.number().nullable(),
  centerId: z.string().nullable(),
  unpaid: z.boolean(),
});
export type DesktopClientBonusTreatmentItem = z.infer<typeof desktopClientBonusTreatmentItemSchema>;

export const desktopClientBonusCreditTxSchema = z.object({
  amount: z.number(),
  note: z.string(),
  created: z.number(),
  centerId: z.string().nullable(),
});
export type DesktopClientBonusCreditTx = z.infer<typeof desktopClientBonusCreditTxSchema>;

export const desktopClientBonusSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  created: z.number(),
  price: z.number(),
  payed: z.number(),
  credit: z.number(),
  finished: z.boolean(),
  expired: z.boolean(),
  isCreditBonus: z.boolean(),
  canDeleteWithCash: z.boolean(),
  remainingAmountToPay: z.number(),
  remainingCredit: z.number(),
  treatments: z.array(desktopClientBonusTreatmentItemSchema),
  creditTransactions: z.array(desktopClientBonusCreditTxSchema),
});
export type DesktopClientBonus = z.infer<typeof desktopClientBonusSchema>;

export const desktopClientOrderCartItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: z.enum(["treatment", "bonusCard", "product", "unknown"]),
  used: z.boolean(),
  timestamp: z.number().nullable(),
});
export type DesktopClientOrderCartItem = z.infer<typeof desktopClientOrderCartItemSchema>;

export const desktopClientOrderGiftSchema = z.object({
  id: z.string(),
  name: z.string(),
  amount: z.number(),
  used: z.boolean(),
  usedAt: z.number().nullable(),
});
export type DesktopClientOrderGift = z.infer<typeof desktopClientOrderGiftSchema>;

export const desktopClientOrderActiveTreatmentGroupSchema = z.object({
  treatmentId: z.string().min(1),
  title: z.string(),
  unusedCount: z.number().int().nonnegative(),
  allUsed: z.boolean(),
});
export type DesktopClientOrderActiveTreatmentGroup = z.infer<
  typeof desktopClientOrderActiveTreatmentGroupSchema
>;

export const desktopClientOrderActiveCartEntrySchema = z.object({
  index: z.number().int().nonnegative(),
  id: z.string().min(1),
  title: z.string(),
  kind: z.enum(["bonusCard", "product"]),
  used: z.boolean(),
});
export type DesktopClientOrderActiveCartEntry = z.infer<
  typeof desktopClientOrderActiveCartEntrySchema
>;

export const desktopClientOrderSendToSchema = z.object({
  name: z.string(),
  address: z.string(),
  city: z.string(),
  cap: z.string(),
  tel: z.string(),
  isGift: z.boolean(),
});
export type DesktopClientOrderSendTo = z.infer<typeof desktopClientOrderSendToSchema>;

export const desktopClientOrderSchema = z.object({
  id: z.string().min(1),
  created: z.string(),
  timestamp: z.number(),
  amountEur: z.number(),
  payed: z.boolean(),
  expired: z.boolean(),
  hasUnusedItems: z.boolean(),
  sendTo: desktopClientOrderSendToSchema.nullable(),
  cartItems: z.array(desktopClientOrderCartItemSchema),
  gifts: z.array(desktopClientOrderGiftSchema),
  activeTreatmentGroups: z.array(desktopClientOrderActiveTreatmentGroupSchema),
  activeBonusAndProductItems: z.array(desktopClientOrderActiveCartEntrySchema),
});
export type DesktopClientOrder = z.infer<typeof desktopClientOrderSchema>;

export const desktopClientCashItemSchema = z.object({
  id: z.string().min(1),
  amount: z.number(),
  date: z.number(),
  description: z.string(),
  type: z.enum(["tarjeta", "efectivo", "stripe", "sabadell"]),
  user: z.string(),
  cart: z.array(z.string()),
  isToday: z.boolean(),
});
export type DesktopClientCashItem = z.infer<typeof desktopClientCashItemSchema>;

export const desktopClientBookingItemSchema = z.object({
  id: z.string().min(1),
  start: z.number(),
  end: z.number(),
  summary: z.string(),
  centerLabel: z.string(),
  workerLabel: z.string(),
  workerFullName: z.string(),
  isFuture: z.boolean(),
});
export type DesktopClientBookingItem = z.infer<typeof desktopClientBookingItemSchema>;

export const desktopClientWorkspaceResponseSchema = z.object({
  clientId: z.string().min(1),
  bonuses: z.array(desktopClientBonusSchema),
  orders: z.array(desktopClientOrderSchema),
  cash: z.array(desktopClientCashItemSchema),
  bookings: z.array(desktopClientBookingItemSchema),
  editableCenters: z.array(
    z.object({
      id: legacyCenterIdSchema,
      label: z.string().min(1),
    }),
  ),
  isMultipleCenter: z.boolean(),
});
export type DesktopClientWorkspaceResponse = z.infer<typeof desktopClientWorkspaceResponseSchema>;

export const desktopBonusSessionMutationInputSchema = z.object({
  bonusId: z.string().trim().min(1),
  treatmentId: z.string().trim().min(1),
});
export type DesktopBonusSessionMutationInput = z.infer<
  typeof desktopBonusSessionMutationInputSchema
>;

export const desktopBonusReactivateSessionInputSchema = z.object({
  bonusId: z.string().trim().min(1),
  treatmentId: z.string().trim().min(1),
  code: z.string().trim().min(1),
});
export type DesktopBonusReactivateSessionInput = z.infer<
  typeof desktopBonusReactivateSessionInputSchema
>;

export const desktopBonusUseCreditInputSchema = z.object({
  bonusId: z.string().trim().min(1),
  amount: z.number().finite().positive(),
  note: z.string().trim().min(1).max(300),
});
export type DesktopBonusUseCreditInput = z.infer<typeof desktopBonusUseCreditInputSchema>;

export const desktopBonusCompletePayInputSchema = z.object({
  bonusId: z.string().trim().min(1),
  amount: z.number().finite().positive(),
  type: z.enum(["tarjeta", "efectivo"]),
  centerId: legacyCenterIdSchema.optional(),
});
export type DesktopBonusCompletePayInput = z.infer<typeof desktopBonusCompletePayInputSchema>;

export const desktopBonusDeleteInputSchema = z.object({
  bonusId: z.string().trim().min(1),
});
export type DesktopBonusDeleteInput = z.infer<typeof desktopBonusDeleteInputSchema>;

export const desktopOrderTreatmentActionInputSchema = z.object({
  orderId: z.string().trim().min(1),
  treatmentId: z.string().trim().min(1),
});
export type DesktopOrderTreatmentActionInput = z.infer<
  typeof desktopOrderTreatmentActionInputSchema
>;

export const desktopOrderCartItemActionInputSchema = z.object({
  orderId: z.string().trim().min(1),
  cartIndex: z.number().int().nonnegative(),
});
export type DesktopOrderCartItemActionInput = z.infer<typeof desktopOrderCartItemActionInputSchema>;

export const desktopOrderGiftToClientInputSchema = z.object({
  orderId: z.string().trim().min(1),
  cartIndex: z.number().int().nonnegative(),
  targetClientId: z.string().trim().min(1),
});
export type DesktopOrderGiftToClientInput = z.infer<typeof desktopOrderGiftToClientInputSchema>;
