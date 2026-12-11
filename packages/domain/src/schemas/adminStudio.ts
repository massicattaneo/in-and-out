import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

/** Allowed upload folders for admin media assets (`POST /api/admin/media/upload`). */
export const ADMIN_MEDIA_FOLDERS = [
  "workers",
  "treatments",
  "products",
  "promotions",
  "news",
  "beauty-parties",
] as const;

export const adminMediaFolderSchema = z.enum(ADMIN_MEDIA_FOLDERS);
export type AdminMediaFolder = z.infer<typeof adminMediaFolderSchema>;

/** Summary of an active physical center returned alongside global studio settings. */
export const adminSettingsCenterSummarySchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
});
export type AdminSettingsCenterSummary = z.infer<typeof adminSettingsCenterSummarySchema>;

/** Admin studio settings payload (`settings` collection + active physical centers). */
export const adminSettingsOutputSchema = z.object({
  bookingOnlineEnabled: z.boolean(),
  cashAdjustments: z.record(z.string(), z.number()),
  minDaysHolidayRequest: z.number().int().min(0),
  sendingCharge: z.number().min(0),
  freeChargeLimit: z.number().min(0),
  physicalCenters: z.array(adminSettingsCenterSummarySchema),
});
export type AdminSettingsOutput = z.infer<typeof adminSettingsOutputSchema>;

/** Input payload for updating global studio settings (`settings.update`). */
export const updateAdminSettingsInputSchema = z.object({
  bookingOnlineEnabled: z.boolean(),
  cashAdjustments: z.record(z.string(), z.number().finite()),
  minDaysHolidayRequest: z.number().int().min(0).max(365),
  sendingCharge: z.number().finite().min(0).max(10000),
  freeChargeLimit: z.number().finite().min(0).max(100000),
});
export type UpdateAdminSettingsInput = z.infer<typeof updateAdminSettingsInputSchema>;

/** Admin-facing beauty center record (`centers` collection) with room equipment usage metadata. */
export const adminCenterDetailSchema = z.object({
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
  /** Map of room name -> active equipment labels currently linked to that room in this center. */
  roomEquipmentUsage: z.record(z.string(), z.array(z.string())),
});
export type AdminCenterDetail = z.infer<typeof adminCenterDetailSchema>;

/** Output payload for listing all centers in admin (`centers.list`). */
export const listAdminCentersOutputSchema = z.object({
  centers: z.array(adminCenterDetailSchema),
});
export type ListAdminCentersOutput = z.infer<typeof listAdminCentersOutputSchema>;

/** Input payload for updating a beauty center (`centers.update`). */
export const updateAdminCenterInputSchema = z.object({
  id: legacyCenterIdSchema,
  label: z.string().trim().min(1, "El nombre es obligatorio"),
  address: z.string().trim(),
  phone: z.string().trim(),
  mobile: z.string().trim(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color hexadecimal inválido (ej. #56ab29)"),
  rooms: z.array(z.string().trim().min(1)),
});
export type UpdateAdminCenterInput = z.infer<typeof updateAdminCenterInputSchema>;
