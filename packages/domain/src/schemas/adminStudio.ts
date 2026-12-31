import { z } from "zod";
import { seasonalAnimationsSettingsSchema } from "../seasonalAnimations.js";
import { equipmentCodeSchema, legacyCenterIdSchema } from "./primitives.js";
import { calendarExceptionSchema, calendarWeekSchema } from "./scheduling.js";
import { equipmentInstallationSchema } from "./studio.js";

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
  workerOrder: z.array(z.string().min(1)).optional(),
});
export type AdminSettingsCenterSummary = z.infer<typeof adminSettingsCenterSummarySchema>;

/** Admin studio settings payload (`settings` collection + active physical centers). */
export const adminSettingsOutputSchema = z.object({
  bookingOnlineEnabled: z.boolean(),
  aiModeEnabled: z.boolean(),
  cashAdjustments: z.record(z.string(), z.number()),
  cashDrawerRawTotals: z.record(z.string(), z.number()).optional(),
  minDaysHolidayRequest: z.number().int().min(0),
  sendingCharge: z.number().min(0),
  freeChargeLimit: z.number().min(0),
  seasonalAnimations: seasonalAnimationsSettingsSchema,
  physicalCenters: z.array(adminSettingsCenterSummarySchema),
});
export type AdminSettingsOutput = z.infer<typeof adminSettingsOutputSchema>;

/** Input payload for updating global studio settings (`settings.update`). */
export const updateAdminSettingsInputSchema = z.object({
  bookingOnlineEnabled: z.boolean(),
  aiModeEnabled: z.boolean().optional(),
  cashAdjustments: z.record(z.string(), z.number().finite()),
  minDaysHolidayRequest: z.number().int().min(0).max(365),
  sendingCharge: z.number().finite().min(0).max(10000),
  freeChargeLimit: z.number().finite().min(0).max(100000),
  seasonalAnimations: seasonalAnimationsSettingsSchema.optional(),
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

const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido (YYYY-MM-DD)");

/** Center option exposed to the Equipments editor (`equipments.list`). */
export const adminEquipmentCenterOptionSchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
  rooms: z.array(z.string()),
});
export type AdminEquipmentCenterOption = z.infer<typeof adminEquipmentCenterOptionSchema>;

/** Admin equipment record (`equipments` collection) with linked treatments metadata. */
export const adminEquipmentDetailSchema = z.object({
  id: equipmentCodeSchema,
  label: z.string().min(1),
  installations: z.array(equipmentInstallationSchema),
  linkedTreatments: z.array(z.string()),
});
export type AdminEquipmentDetail = z.infer<typeof adminEquipmentDetailSchema>;

export const listAdminEquipmentsOutputSchema = z.object({
  equipments: z.array(adminEquipmentDetailSchema),
  centers: z.array(adminEquipmentCenterOptionSchema),
});
export type ListAdminEquipmentsOutput = z.infer<typeof listAdminEquipmentsOutputSchema>;

export const createAdminEquipmentInputSchema = z.object({
  label: z.string().trim().min(1, "El nombre del equipo es obligatorio"),
  installations: z.array(
    z.object({
      centerId: legacyCenterIdSchema,
      quantity: z.number().int().min(1).max(50),
      rooms: z.array(z.string().trim().min(1)),
    }),
  ),
});
export type CreateAdminEquipmentInput = z.infer<typeof createAdminEquipmentInputSchema>;

export const updateAdminEquipmentInputSchema = createAdminEquipmentInputSchema.extend({
  id: equipmentCodeSchema,
});
export type UpdateAdminEquipmentInput = z.infer<typeof updateAdminEquipmentInputSchema>;

export const deleteAdminEquipmentInputSchema = z.object({
  id: equipmentCodeSchema,
});
export type DeleteAdminEquipmentInput = z.infer<typeof deleteAdminEquipmentInputSchema>;

/** Treatment option exposed to Citas Rápidas (`processes.list`). */
export const adminProcessTreatmentOptionSchema = z.object({
  id: z.string().min(1),
  type: z.string(),
  title: z.string().min(1),
});
export type AdminProcessTreatmentOption = z.infer<typeof adminProcessTreatmentOptionSchema>;

/** Admin quick-appointment process record (`processes` collection). */
export const adminProcessDetailSchema = z.object({
  processId: z.number().int().nonnegative(),
  summary: z.string().min(1),
  duration: z.number().min(0).max(8),
  treatments: z.array(z.string()),
});
export type AdminProcessDetail = z.infer<typeof adminProcessDetailSchema>;

export const listAdminProcessesOutputSchema = z.object({
  processes: z.array(adminProcessDetailSchema),
  treatments: z.array(adminProcessTreatmentOptionSchema),
});
export type ListAdminProcessesOutput = z.infer<typeof listAdminProcessesOutputSchema>;

export const createAdminProcessInputSchema = z.object({
  summary: z.string().trim().min(1, "El título es obligatorio"),
  duration: z.number().min(0).max(8),
  treatments: z.array(z.string().trim().min(1)),
});
export type CreateAdminProcessInput = z.infer<typeof createAdminProcessInputSchema>;

export const updateAdminProcessInputSchema = createAdminProcessInputSchema.extend({
  processId: z.number().int().nonnegative(),
});
export type UpdateAdminProcessInput = z.infer<typeof updateAdminProcessInputSchema>;

export const deleteAdminProcessInputSchema = z.object({
  processId: z.number().int().nonnegative(),
});
export type DeleteAdminProcessInput = z.infer<typeof deleteAdminProcessInputSchema>;

/** Worker option exposed to the Calendar shift editor (`calendars.list`). */
export const adminCalendarWorkerOptionSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  fullName: z.string(),
  deleted: z.boolean(),
});
export type AdminCalendarWorkerOption = z.infer<typeof adminCalendarWorkerOptionSchema>;

/** Admin calendar shift schedule record (`calendars` collection). */
export const adminCalendarDetailSchema = z.object({
  id: z.string().min(1),
  from: z.number(),
  to: z.number(),
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
  weeks: z.array(calendarWeekSchema),
  exceptions: z.array(calendarExceptionSchema),
});
export type AdminCalendarDetail = z.infer<typeof adminCalendarDetailSchema>;

export const listAdminCalendarsOutputSchema = z.object({
  calendars: z.array(adminCalendarDetailSchema),
  centers: z.array(adminSettingsCenterSummarySchema),
  workers: z.array(adminCalendarWorkerOptionSchema),
});
export type ListAdminCalendarsOutput = z.infer<typeof listAdminCalendarsOutputSchema>;

export const createAdminCalendarInputSchema = z.object({
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
});
export type CreateAdminCalendarInput = z.infer<typeof createAdminCalendarInputSchema>;

export const updateAdminCalendarInputSchema = z.object({
  id: z.string().min(1),
  fromDate: isoDateStringSchema.optional(),
  toDate: isoDateStringSchema.optional(),
  weeks: z.array(calendarWeekSchema).optional(),
  exceptions: z.array(calendarExceptionSchema).optional(),
});
export type UpdateAdminCalendarInput = z.infer<typeof updateAdminCalendarInputSchema>;

export const cloneAdminCalendarInputSchema = z.object({
  id: z.string().min(1),
  changeDate: isoDateStringSchema,
});
export type CloneAdminCalendarInput = z.infer<typeof cloneAdminCalendarInputSchema>;

export const deleteAdminCalendarInputSchema = z.object({
  id: z.string().min(1),
});
export type DeleteAdminCalendarInput = z.infer<typeof deleteAdminCalendarInputSchema>;

export const updateAdminCalendarWorkerOrderInputSchema = z.object({
  centerId: legacyCenterIdSchema,
  workerOrder: z.array(z.string().min(1)),
});
export type UpdateAdminCalendarWorkerOrderInput = z.infer<
  typeof updateAdminCalendarWorkerOrderInputSchema
>;

/** Single unused image file detected on the legacy FTP media host. */
export const adminFtpUnusedImageItemSchema = z.object({
  mediaPath: z.string().min(1),
  remotePath: z.string().min(1),
  folder: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  modifiedAt: z.string().nullable(),
});
export type AdminFtpUnusedImageItem = z.infer<typeof adminFtpUnusedImageItemSchema>;

/** Per-folder summary of FTP or MongoDB image audit results. */
export const adminFtpFolderSummarySchema = z.object({
  folder: z.string().min(1),
  totalCount: z.number().int().nonnegative(),
  referencedBytes: z.number().int().nonnegative(),
  unusedCount: z.number().int().nonnegative(),
  unusedBytes: z.number().int().nonnegative(),
});
export type AdminFtpFolderSummary = z.infer<typeof adminFtpFolderSummarySchema>;

/** Dry-run audit output listing FTP images not referenced by any active MongoDB record. */
export const adminFtpImagesAuditOutputSchema = z.object({
  ftpConfigured: z.boolean(),
  photosRemoteRoot: z.string(),
  scannedFolders: z.array(z.string()),
  totalFtpImages: z.number().int().nonnegative(),
  referencedCount: z.number().int().nonnegative(),
  referencedTotalBytes: z.number().int().nonnegative(),
  unusedCount: z.number().int().nonnegative(),
  unusedTotalBytes: z.number().int().nonnegative(),
  folderBreakdown: z.array(adminFtpFolderSummarySchema),
  unusedFiles: z.array(adminFtpUnusedImageItemSchema),
  warnings: z.array(z.string()),
});
export type AdminFtpImagesAuditOutput = z.infer<typeof adminFtpImagesAuditOutputSchema>;

/** Input payload for deleting confirmed unused FTP images (`settings.cleanupUnusedFtpImages`). */
export const adminFtpImagesCleanupInputSchema = z.object({
  mediaPaths: z.array(z.string().trim().min(1)).min(1).max(10_000),
});
export type AdminFtpImagesCleanupInput = z.infer<typeof adminFtpImagesCleanupInputSchema>;

/** Output summary after deleting confirmed unused FTP images. */
export const adminFtpImagesCleanupOutputSchema = z.object({
  deletedCount: z.number().int().nonnegative(),
  skippedReferencedCount: z.number().int().nonnegative(),
  skippedInvalidCount: z.number().int().nonnegative(),
  errors: z.array(z.string()),
});
export type AdminFtpImagesCleanupOutput = z.infer<typeof adminFtpImagesCleanupOutputSchema>;

/** Single orphaned image document stored in MongoDB `media_assets`. */
export const adminMongoUnusedMediaItemSchema = z.object({
  path: z.string().min(1),
  folder: z.string().min(1),
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string().nullable(),
});
export type AdminMongoUnusedMediaItem = z.infer<typeof adminMongoUnusedMediaItemSchema>;

/** Dry-run audit output listing `media_assets` documents not referenced by any active MongoDB record. */
export const adminMongoMediaAuditOutputSchema = z.object({
  totalAssets: z.number().int().nonnegative(),
  referencedCount: z.number().int().nonnegative(),
  referencedTotalBytes: z.number().int().nonnegative(),
  recentProtectedCount: z.number().int().nonnegative(),
  unusedCount: z.number().int().nonnegative(),
  unusedTotalBytes: z.number().int().nonnegative(),
  folderBreakdown: z.array(adminFtpFolderSummarySchema),
  unusedAssets: z.array(adminMongoUnusedMediaItemSchema),
});
export type AdminMongoMediaAuditOutput = z.infer<typeof adminMongoMediaAuditOutputSchema>;

/** Input payload for deleting confirmed unused `media_assets` documents (`settings.cleanupUnusedMongoMedia`). */
export const adminMongoMediaCleanupInputSchema = z.object({
  paths: z.array(z.string().trim().min(1)).min(1).max(10_000),
});
export type AdminMongoMediaCleanupInput = z.infer<typeof adminMongoMediaCleanupInputSchema>;

/** Output summary after deleting confirmed unused `media_assets` documents. */
export const adminMongoMediaCleanupOutputSchema = z.object({
  deletedCount: z.number().int().nonnegative(),
  deletedBytes: z.number().int().nonnegative(),
  skippedReferencedCount: z.number().int().nonnegative(),
  skippedRecentCount: z.number().int().nonnegative(),
});
export type AdminMongoMediaCleanupOutput = z.infer<typeof adminMongoMediaCleanupOutputSchema>;
