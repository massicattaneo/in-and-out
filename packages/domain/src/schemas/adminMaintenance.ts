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
