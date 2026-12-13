import { z } from "zod";
import { legacyCenterIdSchema, mongoIdSchema } from "./primitives.js";

export const DESKTOP_BUY_EXPIRATION_MS = 365 * 24 * 60 * 60 * 1000;
export const DESKTOP_BUY_EXPIRATION_LABEL = "1 año";
export const DESKTOP_REACTIVATE_EXPIRED_CODE = "carmenmaxi";
export const DESKTOP_REACTIVATE_SESSION_CODE = "carmen";

export const desktopClientSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  email: z.string(),
  user: z.string(),
});
export type DesktopClientSummary = z.infer<typeof desktopClientSummarySchema>;

export const desktopClientsPageInputSchema = z.object({
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(200).default(50),
  search: z.string().trim().max(120).optional(),
});
export type DesktopClientsPageInput = z.infer<typeof desktopClientsPageInputSchema>;

export const desktopClientsPageSchema = z.object({
  items: z.array(desktopClientSummarySchema),
  total: z.number().int().nonnegative(),
  nextOffset: z.number().int().positive().nullable(),
});
export type DesktopClientsPage = z.infer<typeof desktopClientsPageSchema>;

export const desktopClientDetailInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DesktopClientDetailInput = z.infer<typeof desktopClientDetailInputSchema>;

const desktopClientProfileFieldsShape = {
  name: z.string().trim().min(1).max(120),
  surname: z.string().trim().max(120).default(""),
  tel: z.string().trim().max(40).default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .refine((value) => value === "" || z.string().email().safeParse(value).success, {
      message: "Email inválido",
    })
    .default(""),
  notes: z.string().trim().max(4000).default(""),
  wantsNewsletter: z.boolean(),
};

export const desktopClientCreateInputSchema = z.object({
  ...desktopClientProfileFieldsShape,
  wantsNewsletter: z.boolean().default(true),
});
export type DesktopClientCreateInput = z.infer<typeof desktopClientCreateInputSchema>;

export const desktopClientUpdateInputSchema = z.object({
  id: z.string().trim().min(1),
  ...desktopClientProfileFieldsShape,
});
export type DesktopClientUpdateInput = z.infer<typeof desktopClientUpdateInputSchema>;

export const desktopClientDeleteInputSchema = z.object({
  id: mongoIdSchema,
});
export type DesktopClientDeleteInput = z.infer<typeof desktopClientDeleteInputSchema>;

export const desktopClientLoyaltyTierSchema = z.enum(["vip", "frequent", "regular", "new"]);
export type DesktopClientLoyaltyTier = z.infer<typeof desktopClientLoyaltyTierSchema>;

/** Non-monetary client statistics summary safe to display in center reception UI. */
export const desktopClientStatsSummarySchema = z.object({
  tier: desktopClientLoyaltyTierSchema.nullable(),
  atRisk: z.boolean(),
  firstVisited: z.number().nullable(),
  visitsCount: z.number().int().nonnegative(),
  visitsCountYear: z.number().int().nonnegative(),
  avgDaysBetweenVisits: z.number().nullable(),
  favoriteCenterLabel: z.string().nullable(),
  favoriteWorkerName: z.string().nullable(),
  lastWorkerName: z.string().nullable(),
  favoriteTreatmentTitle: z.string().nullable(),
});
export type DesktopClientStatsSummary = z.infer<typeof desktopClientStatsSummarySchema>;

export const desktopClientDetailSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  email: z.string(),
  user: z.string(),
  notes: z.string(),
  wantsNewsletter: z.boolean(),
  inactive: z.boolean(),
  created: z.number().nullable(),
  lastVisited: z.number().nullable(),
  lastVisitedCenterLabel: z.string().nullable(),
  lastActionOnline: z.number().nullable(),
  stats: desktopClientStatsSummarySchema.optional(),
});
export type DesktopClientDetail = z.infer<typeof desktopClientDetailSchema>;

export const desktopTodayCenterBadgeSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
});
export type DesktopTodayCenterBadge = z.infer<typeof desktopTodayCenterBadgeSchema>;

export const desktopTodayBookingSchema = z.object({
  id: z.string().min(1),
  start: z.number(),
  end: z.number(),
  timeLabel: z.string(),
  endTimeLabel: z.string(),
  processId: z.number(),
  workerId: z.string(),
  workerLabel: z.string(),
  centerId: z.string(),
  centerLabel: z.string(),
  centerColor: z.string(),
  clientId: z.string().nullable(),
  clientName: z.string(),
  clientSurname: z.string(),
  clientTel: z.string(),
  description: z.string(),
  hasBlockedWith: z.boolean(),
});
export type DesktopTodayBooking = z.infer<typeof desktopTodayBookingSchema>;

export const desktopTodayBookingsResponseSchema = z.object({
  centers: z.array(desktopTodayCenterBadgeSchema),
  bookings: z.array(desktopTodayBookingSchema),
});
export type DesktopTodayBookingsResponse = z.infer<typeof desktopTodayBookingsResponseSchema>;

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

export const desktopCatalogFinderItemTypeSchema = z.enum([
  "promotions",
  "bonusCards",
  "treatments",
  "products",
]);
export type DesktopCatalogFinderItemType = z.infer<typeof desktopCatalogFinderItemTypeSchema>;

export const desktopCatalogFinderItemSchema = z.object({
  key: z.string().min(1),
  id: z.string().min(1),
  type: desktopCatalogFinderItemTypeSchema,
  label: z.string(),
  price: z.number(),
  cart: z.array(z.string()),
  active: z.boolean(),
  canBookOnline: z.boolean(),
  available: z.boolean(),
  quantity: z.string(),
  credit: z.number(),
  treatments: z.array(
    z.object({
      id: z.string().min(1),
      quantity: z.number().int().positive(),
    }),
  ),
  promoFrom: z.number().nullable(),
  promoTo: z.number().nullable(),
  disabled: z.boolean(),
});
export type DesktopCatalogFinderItem = z.infer<typeof desktopCatalogFinderItemSchema>;

export const desktopCatalogFinderResponseSchema = z.object({
  items: z.array(desktopCatalogFinderItemSchema),
});
export type DesktopCatalogFinderResponse = z.infer<typeof desktopCatalogFinderResponseSchema>;

export const desktopClientPurchaseCartInputSchema = z.object({
  clientId: z.string().trim().min(1),
  cart: z.array(z.string().min(1)).min(1),
  description: z.string().trim().min(1).max(500),
  amount: z.number().finite().nonnegative(),
  type: z.enum(["tarjeta", "efectivo"]),
  centerId: legacyCenterIdSchema.optional(),
});
export type DesktopClientPurchaseCartInput = z.infer<typeof desktopClientPurchaseCartInputSchema>;

export const desktopClientSellBonusInputSchema = z.object({
  clientId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(300),
  cashDescription: z.string().trim().min(1).max(500),
  amount: z.number().finite().nonnegative(),
  price: z.number().finite().nonnegative(),
  credit: z.number().finite().nonnegative().default(0),
  type: z.enum(["tarjeta", "efectivo"]),
  cart: z.array(z.string().min(1)),
  treatments: z.array(z.string().min(1)),
  centerId: legacyCenterIdSchema.optional(),
});
export type DesktopClientSellBonusInput = z.infer<typeof desktopClientSellBonusInputSchema>;
