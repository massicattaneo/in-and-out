import { z } from "zod";
import { promotionDiscountRuleSchema } from "./catalog.js";
import { legacyCenterIdSchema } from "./primitives.js";
import { equipmentInstallationSchema, workerTreatmentCapabilitySchema } from "./studio.js";

export const desktopBookingDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const desktopBookingCenterSchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
  rooms: z.array(z.string()),
  workerOrder: z.array(z.string().min(1)).optional(),
});
export type DesktopBookingCenter = z.infer<typeof desktopBookingCenterSchema>;

export const desktopBookingWorkerSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  fullName: z.string(),
  email: z.string().optional(),
  breakTimeDuration: z.number(),
  isWaitingList: z.boolean(),
  treatments: z.array(workerTreatmentCapabilitySchema),
});
export type DesktopBookingWorker = z.infer<typeof desktopBookingWorkerSchema>;

export const desktopBookingProcessSchema = z.object({
  processId: z.number(),
  summary: z.string(),
  duration: z.number(),
  treatments: z.array(z.string()),
});
export type DesktopBookingProcess = z.infer<typeof desktopBookingProcessSchema>;

export const desktopBookingTreatmentSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  type: z.string(),
  price: z.number(),
  averageDuration: z.number(),
  needRoom: z.boolean(),
  equipments: z.array(z.string()),
});
export type DesktopBookingTreatment = z.infer<typeof desktopBookingTreatmentSchema>;

export const desktopBookingEquipmentSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  installations: z.array(equipmentInstallationSchema),
});
export type DesktopBookingEquipment = z.infer<typeof desktopBookingEquipmentSchema>;

export const desktopBookingPromotionSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  from: z.number(),
  to: z.number(),
  created: z.number(),
  discounts: z.array(promotionDiscountRuleSchema),
});
export type DesktopBookingPromotion = z.infer<typeof desktopBookingPromotionSchema>;

export const desktopBookingBonusCardSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  price: z.number(),
  from: z.number(),
  to: z.number(),
  credit: z.number(),
  treatments: z.array(
    z.object({
      id: z.string().min(1),
      quantity: z.number(),
    }),
  ),
});
export type DesktopBookingBonusCard = z.infer<typeof desktopBookingBonusCardSchema>;

export const desktopBookingClosureTypeSchema = z.enum([
  "holiday",
  "bankHoliday",
  "closure",
  "exception",
]);
export type DesktopBookingClosureType = z.infer<typeof desktopBookingClosureTypeSchema>;

export const desktopBookingDayShiftSchema = z.object({
  centerIndex: z.number(),
  workerIndex: z.number(),
  from: z.number(),
  to: z.number(),
  hasException: z.boolean(),
  closureType: desktopBookingClosureTypeSchema.nullable(),
});
export type DesktopBookingDayShift = z.infer<typeof desktopBookingDayShiftSchema>;

export const desktopBookingEventSchema = z.object({
  id: z.string().min(1),
  workerId: z.string(),
  summary: z.string(),
  start: z.number(),
  end: z.number(),
  duration: z.number(),
  label: z.string(),
  processId: z.number(),
  resolvedProcessId: z.number(),
  clientId: z.string(),
  clientName: z.string(),
  clientSurname: z.string(),
  clientTel: z.string(),
  clientEmail: z.string(),
  treatments: z.array(z.string()),
  email: z.string(),
  blockedWith: z.string(),
  reminderSent: z.string(),
  created: z.number(),
  source: z.enum(["client", "admin"]),
  isPaid: z.boolean().optional(),
  paidVia: z.enum(["cash", "bonus", "clientCash"]).nullable().optional(),
  paidHint: z.string().nullable().optional(),
});
export type DesktopBookingEvent = z.infer<typeof desktopBookingEventSchema>;

export const desktopBookingsDayInputSchema = z.object({
  date: desktopBookingDateSchema,
});
export type DesktopBookingsDayInput = z.infer<typeof desktopBookingsDayInputSchema>;

export const desktopBookingsDayResponseSchema = z.object({
  date: desktopBookingDateSchema,
  centers: z.array(desktopBookingCenterSchema),
  workers: z.array(desktopBookingWorkerSchema),
  processes: z.array(desktopBookingProcessSchema),
  treatments: z.array(desktopBookingTreatmentSchema),
  equipments: z.array(desktopBookingEquipmentSchema),
  promotions: z.array(desktopBookingPromotionSchema),
  bonusCards: z.array(desktopBookingBonusCardSchema),
  calendarId: z.string().nullable(),
  dayShifts: z.array(desktopBookingDayShiftSchema),
  bookings: z.array(desktopBookingEventSchema),
  editableCenters: z.array(
    z.object({
      id: legacyCenterIdSchema,
      label: z.string().min(1),
      color: z.string(),
    }),
  ),
  allowedCenterIds: z.array(z.string()),
  restrictedWorkerId: z.string().nullable(),
});
export type DesktopBookingsDayResponse = z.infer<typeof desktopBookingsDayResponseSchema>;

/**
 * Lightweight change marker for a Citas day, derived from `bookings-logs`.
 * Opaque to clients: compare for equality only and reload the day when it changes.
 */
export const desktopBookingsDayRevisionResponseSchema = z.object({
  date: desktopBookingDateSchema,
  revision: z.string(),
});
export type DesktopBookingsDayRevisionResponse = z.infer<
  typeof desktopBookingsDayRevisionResponseSchema
>;

export const desktopBookingByIdInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DesktopBookingByIdInput = z.infer<typeof desktopBookingByIdInputSchema>;

export const desktopBookingCreateInputSchema = z.object({
  workerId: z.string().trim().min(1),
  start: z.number().finite(),
  end: z.number().finite(),
  summary: z.string().max(1000).default(""),
  label: z.string().max(1000).default(""),
  processId: z.number().int().default(98),
  clientId: z.string().trim().default(""),
  email: z.string().trim().max(160).default(""),
  treatments: z.array(z.string().trim().min(1)).default([]),
  blockedWith: z.string().trim().max(120).default(""),
  sendConfirmationEmail: z.boolean().default(false),
  skipCheckAvailability: z.boolean().default(false),
});
export type DesktopBookingCreateInput = z.infer<typeof desktopBookingCreateInputSchema>;

export const desktopBookingUpdateInputSchema = z.object({
  id: z.string().trim().min(1),
  workerId: z.string().trim().min(1),
  start: z.number().finite(),
  end: z.number().finite(),
  summary: z.string().max(1000).default(""),
  label: z.string().max(1000).default(""),
  processId: z.number().int().default(98),
  clientId: z.string().trim().default(""),
  email: z.string().trim().max(160).default(""),
  treatments: z.array(z.string().trim().min(1)).default([]),
  blockedWith: z.string().trim().max(120).default(""),
  skipCheckAvailability: z.boolean().default(false),
});
export type DesktopBookingUpdateInput = z.infer<typeof desktopBookingUpdateInputSchema>;

export const desktopBookingDeleteInputSchema = z.object({
  id: z.string().trim().min(1),
  motivation: z.string().trim().max(500).default(""),
});
export type DesktopBookingDeleteInput = z.infer<typeof desktopBookingDeleteInputSchema>;

export const desktopBookingDeleteResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.string().min(1),
});
export type DesktopBookingDeleteResponse = z.infer<typeof desktopBookingDeleteResponseSchema>;

export const desktopBookingExceptionInputSchema = z.object({
  calendarId: z.string().trim().min(1),
  date: desktopBookingDateSchema,
  workerIndex: z.number().int(),
  centerIndex: z.number().int(),
  from: z.number().finite(),
  to: z.number().finite(),
});
export type DesktopBookingExceptionInput = z.infer<typeof desktopBookingExceptionInputSchema>;
