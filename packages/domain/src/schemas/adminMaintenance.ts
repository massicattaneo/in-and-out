import { z } from "zod";

export const MONGO_STORAGE_CATEGORY_KEYS = [
  "photos",
  "invoices",
  "data",
  "logs_sessions",
  "other",
] as const;

export const mongoStorageCategoryKeySchema = z.enum(MONGO_STORAGE_CATEGORY_KEYS);
export type MongoStorageCategoryKey = z.infer<typeof mongoStorageCategoryKeySchema>;

/** Per-collection MongoDB storage breakdown entry. */
export const adminMongoCollectionStatSchema = z.object({
  name: z.string().min(1),
  category: mongoStorageCategoryKeySchema,
  documentCount: z.number().int().nonnegative(),
  dataBytes: z.number().int().nonnegative(),
  storageBytes: z.number().int().nonnegative(),
  indexBytes: z.number().int().nonnegative(),
  totalDiskBytes: z.number().int().nonnegative(),
});
export type AdminMongoCollectionStat = z.infer<typeof adminMongoCollectionStatSchema>;

/** Aggregated MongoDB storage usage for a functional category (photos, invoices, data, etc.). */
export const adminMongoCategoryStatSchema = z.object({
  key: mongoStorageCategoryKeySchema,
  label: z.string().min(1),
  description: z.string().min(1),
  collectionCount: z.number().int().nonnegative(),
  documentCount: z.number().int().nonnegative(),
  dataBytes: z.number().int().nonnegative(),
  storageBytes: z.number().int().nonnegative(),
  indexBytes: z.number().int().nonnegative(),
  totalDiskBytes: z.number().int().nonnegative(),
  sharePercent: z.number().nonnegative(),
});
export type AdminMongoCategoryStat = z.infer<typeof adminMongoCategoryStatSchema>;

/** Full on-demand MongoDB storage usage report returned by `settings.getMongoStorageStats`. */
export const adminMongoStorageStatsOutputSchema = z.object({
  databaseName: z.string(),
  measuredAt: z.string(),
  totalCollections: z.number().int().nonnegative(),
  totalDocuments: z.number().int().nonnegative(),
  totalDataBytes: z.number().int().nonnegative(),
  totalStorageBytes: z.number().int().nonnegative(),
  totalIndexBytes: z.number().int().nonnegative(),
  totalDiskBytes: z.number().int().nonnegative(),
  categories: z.array(adminMongoCategoryStatSchema),
  collections: z.array(adminMongoCollectionStatSchema),
  warnings: z.array(z.string()),
});
export type AdminMongoStorageStatsOutput = z.infer<typeof adminMongoStorageStatsOutputSchema>;

/** Retention thresholds for auditing old `bookings-logs` and supplier invoice PDFs. */
export const adminMongoHistoryAuditInputSchema = z.object({
  bookingLogsRetentionMonths: z.number().int().min(1).max(60).default(6),
  invoicePdfRetentionYears: z.number().int().min(1).max(20).default(6),
});
export type AdminMongoHistoryAuditInput = z.infer<typeof adminMongoHistoryAuditInputSchema>;

/** Dry-run preview of old `bookings-logs` and supplier invoice GridFS PDFs eligible for purge. */
export const adminMongoHistoryAuditOutputSchema = z.object({
  bookingLogsRetentionMonths: z.number().int().min(1),
  bookingLogsCutoffIso: z.string(),
  invoicePdfRetentionYears: z.number().int().min(1),
  invoicePdfCutoffIso: z.string(),
  bookingLogs: z.object({
    totalCount: z.number().int().nonnegative(),
    deletableCount: z.number().int().nonnegative(),
    keptCount: z.number().int().nonnegative(),
    estimatedBytes: z.number().int().nonnegative(),
    oldestTimestampMs: z.number().nullable(),
  }),
  invoicePdfs: z.object({
    totalWithPdfCount: z.number().int().nonnegative(),
    deletableCount: z.number().int().nonnegative(),
    keptCount: z.number().int().nonnegative(),
    totalPdfBytes: z.number().int().nonnegative(),
    deletablePdfBytes: z.number().int().nonnegative(),
    oldestInvoiceDateMs: z.number().nullable(),
  }),
  totalEstimatedBytes: z.number().int().nonnegative(),
});
export type AdminMongoHistoryAuditOutput = z.infer<typeof adminMongoHistoryAuditOutputSchema>;

/** Input payload for purging old `bookings-logs` and/or old supplier invoice PDFs (PDF binary only). */
export const adminMongoHistoryCleanupInputSchema = z.object({
  bookingLogsRetentionMonths: z.number().int().min(1).max(60).default(6),
  invoicePdfRetentionYears: z.number().int().min(1).max(20).default(6),
  cleanBookingLogs: z.boolean().default(true),
  cleanInvoicePdfs: z.boolean().default(true),
});
export type AdminMongoHistoryCleanupInput = z.infer<typeof adminMongoHistoryCleanupInputSchema>;

/** Result summary after purging old `bookings-logs` and/or old supplier invoice GridFS PDFs. */
export const adminMongoHistoryCleanupOutputSchema = z.object({
  deletedBookingLogsCount: z.number().int().nonnegative(),
  deletedInvoicePdfsCount: z.number().int().nonnegative(),
  freedInvoicePdfBytes: z.number().int().nonnegative(),
  errors: z.array(z.string()),
});
export type AdminMongoHistoryCleanupOutput = z.infer<typeof adminMongoHistoryCleanupOutputSchema>;

const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

/** Search filters for querying the `bookings-logs` audit collection. */
export const adminBookingLogsSearchInputSchema = z.object({
  bookingId: z.string().trim().optional(),
  clientId: z.string().trim().optional(),
  fromDate: z.string().regex(isoDateOnlyRegex).optional(),
  toDate: z.string().regex(isoDateOnlyRegex).optional(),
  dateField: z.enum(["timestamp", "bookingStart"]).default("timestamp"),
  action: z.enum(["all", "insert", "update", "delete"]).default("all"),
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});
export type AdminBookingLogsSearchInput = z.infer<typeof adminBookingLogsSearchInputSchema>;

/** Normalized `bookings-logs` entry returned to the Admin audit search page. */
export const adminBookingLogItemSchema = z.object({
  id: z.string(),
  timestamp: z.number(),
  action: z.string(),
  source: z.string(),
  actor: z.string(),
  bookingId: z.string(),
  clientId: z.string(),
  clientLabel: z.string(),
  clientEmail: z.string(),
  workerId: z.string(),
  workerName: z.string(),
  centerLabel: z.string(),
  startMs: z.number().nullable(),
  endMs: z.number().nullable(),
  previousStartMs: z.number().nullable(),
  durationHours: z.number().nullable(),
  treatments: z.array(z.string()),
  summary: z.string(),
  motivation: z.string().nullable(),
  rawEvent: z.record(z.string(), z.unknown()),
});
export type AdminBookingLogItem = z.infer<typeof adminBookingLogItemSchema>;

/** Paginated search result from `settings.searchBookingLogs`. */
export const adminBookingLogsSearchOutputSchema = z.object({
  items: z.array(adminBookingLogItemSchema),
  totalCount: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});
export type AdminBookingLogsSearchOutput = z.infer<typeof adminBookingLogsSearchOutputSchema>;
