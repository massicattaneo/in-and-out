import { z } from "zod";
import { equipmentCodeSchema, legacyCenterIdSchema, mongoIdSchema } from "./primitives.js";

export const centerGoogleInfoSchema = z.object({
  latitude: z.string(),
  longitude: z.string(),
  placeId: z.string(),
  embedSrc: z.string(),
});

/** Document schema for the `centers` collection. */
export const centerDocSchema = z.object({
  _id: mongoIdSchema,
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
  address: z.string(),
  phone: z.string(),
  mobile: z.string(),
  closed: z.boolean(),
  physical: z.boolean(),
  billRef: z.string(),
  bbvaRef: z.string().nullable(),
  rooms: z.array(z.string()),
  google: centerGoogleInfoSchema,
  workerOrder: z.array(z.string().min(1)).optional(),
});
export type CenterDoc = z.infer<typeof centerDocSchema>;

/** Opening hours for a single day of the week (0 = Sunday .. 6 = Saturday). */
export const centerDayHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  open: z.string(),
  close: z.string(),
});
export type CenterDayHours = z.infer<typeof centerDayHoursSchema>;

/** Studio-wide holiday or closure span in `Europe/Madrid` calendar dates (`YYYY-MM-DD`). */
export const publicCenterClosureSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(["bankHoliday", "closure"]),
  description: z.string(),
});
export type PublicCenterClosure = z.infer<typeof publicCenterClosureSchema>;

/** Public-facing beauty center DTO exposed to customer applications (omits internal billing refs). */
export const publicCenterSchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
  address: z.string(),
  phone: z.string(),
  mobile: z.string(),
  rooms: z.array(z.string()),
  google: centerGoogleInfoSchema,
  weeklyHours: z.array(centerDayHoursSchema),
  closures: z.array(publicCenterClosureSchema).optional(),
});
export type PublicCenter = z.infer<typeof publicCenterSchema>;

/** Desktop-facing beauty center DTO exposed to center staff and admins. */
export const desktopCenterSchema = publicCenterSchema.extend({
  billRef: z.string(),
  bbvaRef: z.string().nullable(),
});
export type DesktopCenter = z.infer<typeof desktopCenterSchema>;

export const workerTreatmentCapabilitySchema = z.object({
  id: z.string().min(1),
  duration: z.number(),
});

/** Document schema for the `workers` collection. */
export const workerDocSchema = z.object({
  _id: mongoIdSchema,
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  fullName: z.string(),
  email: z.string().optional(),
  photo: z.string(),
  breakTimeDuration: z.number(),
  isWaitingList: z.boolean(),
  autoAcceptHours: z.boolean().optional(),
  accessBlocked: z.boolean().optional(),
  totalHolidays: z.number().optional(),
  deleted: z.boolean().optional(),
  ip: z.string().optional(),
  treatments: z.array(workerTreatmentCapabilitySchema),
});
export type WorkerDoc = z.infer<typeof workerDocSchema>;

/** Desktop-facing worker summary exposed to center staff and admins. */
export const desktopWorkerSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  fullName: z.string(),
  email: z.string().optional(),
  photo: z.string(),
  breakTimeDuration: z.number(),
  autoAcceptHours: z.boolean().optional(),
  accessBlocked: z.boolean().optional(),
  totalHolidays: z.number().optional(),
  treatmentsCount: z.number().int().nonnegative(),
});
export type DesktopWorker = z.infer<typeof desktopWorkerSchema>;

export const equipmentInstallationSchema = z.object({
  centerId: z.string().min(1),
  quantity: z.number(),
  rooms: z.array(z.string()),
});

/** Document schema for the `equipments` collection. */
export const equipmentDocSchema = z.object({
  _id: mongoIdSchema,
  id: equipmentCodeSchema,
  label: z.string().min(1),
  installations: z.array(equipmentInstallationSchema),
  deleted: z.boolean().optional(),
});
export type EquipmentDoc = z.infer<typeof equipmentDocSchema>;

/** Document schema for the `processes` collection. */
export const processDocSchema = z.object({
  _id: mongoIdSchema,
  processId: z.number(),
  summary: z.string(),
  duration: z.number(),
  treatments: z.array(z.string()),
  deleted: z.boolean().optional(),
});
export type ProcessDoc = z.infer<typeof processDocSchema>;

/** Document schema for the `settings` collection. */
export const settingsDocSchema = z.object({
  _id: mongoIdSchema,
  freeChargeLimit: z.number(),
  sendingCharge: z.number(),
  bookingOnlineEnabled: z.boolean(),
  aiModeEnabled: z.boolean().optional(),
  cashAdjustments: z.record(z.string(), z.number()),
  minDaysHolidayRequest: z.number(),
  seasonalAnimations: z.record(z.string(), z.boolean()).optional(),
});
export type SettingsDoc = z.infer<typeof settingsDocSchema>;
