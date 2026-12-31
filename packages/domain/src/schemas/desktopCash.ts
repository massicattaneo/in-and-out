import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

export const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
export const MAX_DRAWER_CASH_EUR = 4000;

export const desktopCashDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const desktopCashEditableCenterSchema = z.object({
  id: legacyCenterIdSchema,
  label: z.string().min(1),
  color: z.string(),
});
export type DesktopCashEditableCenter = z.infer<typeof desktopCashEditableCenterSchema>;

export const desktopCashEntrySchema = z.object({
  id: z.string().min(1),
  amount: z.number(),
  clientId: z.string(),
  clientName: z.string(),
  date: z.number(),
  timeLabel: z.string(),
  description: z.string(),
  type: z.enum(["tarjeta", "efectivo", "stripe", "sabadell"]),
  user: legacyCenterIdSchema,
  billNumber: z.string().nullable(),
  cart: z.array(z.string()),
  canModify: z.boolean(),
  bookingId: z.string().nullable().optional(),
  bookingWorkerId: z.string().nullable().optional(),
  bookingWorkerLabel: z.string().nullable().optional(),
  bookingTimeLabel: z.string().nullable().optional(),
});
export type DesktopCashEntry = z.infer<typeof desktopCashEntrySchema>;

export const desktopCashCenterSummarySchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string().min(1),
  color: z.string(),
  isOnline: z.boolean(),
  card: z.number(),
  debit: z.number(),
  deposit: z.number(),
  cash: z.number(),
  actualCashBeforeToday: z.number(),
  totalDrawerCash: z.number(),
  sabadell: z.number(),
});
export type DesktopCashCenterSummary = z.infer<typeof desktopCashCenterSummarySchema>;

export const desktopCashDayInputSchema = z.object({
  date: desktopCashDateSchema,
});
export type DesktopCashDayInput = z.infer<typeof desktopCashDayInputSchema>;

export const desktopCashDayResponseSchema = z.object({
  date: desktopCashDateSchema,
  entries: z.array(desktopCashEntrySchema),
  summaries: z.array(desktopCashCenterSummarySchema),
  totalEntradas: z.number(),
  editableCenters: z.array(desktopCashEditableCenterSchema),
  isMultipleCenter: z.boolean(),
});
export type DesktopCashDayResponse = z.infer<typeof desktopCashDayResponseSchema>;

export const desktopCashCreateInputSchema = z.object({
  amount: z.number().finite(),
  clientId: z.string().trim().default(""),
  date: z.number().finite(),
  description: z.string().trim().min(1).max(500),
  type: z.enum(["tarjeta", "efectivo"]),
  user: legacyCenterIdSchema,
  cart: z.array(z.string()).optional(),
  bookingId: z.string().trim().min(1).optional(),
});
export type DesktopCashCreateInput = z.infer<typeof desktopCashCreateInputSchema>;

export const desktopCashUpdateInputSchema = z.object({
  id: z.string().trim().min(1),
  amount: z.number().finite(),
  date: z.number().finite(),
  description: z.string().trim().min(1).max(500),
  type: z.enum(["tarjeta", "efectivo"]),
  user: legacyCenterIdSchema,
});
export type DesktopCashUpdateInput = z.infer<typeof desktopCashUpdateInputSchema>;

export const desktopCashDepositInputSchema = z.object({
  amount: z.number().finite().positive(),
  date: z.number().finite(),
  user: legacyCenterIdSchema,
});
export type DesktopCashDepositInput = z.infer<typeof desktopCashDepositInputSchema>;

export const desktopCashDeleteInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DesktopCashDeleteInput = z.infer<typeof desktopCashDeleteInputSchema>;

export const desktopCashDeleteResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.string().min(1),
});
export type DesktopCashDeleteResponse = z.infer<typeof desktopCashDeleteResponseSchema>;
