import type {
  AdminMongoCategoryStat,
  AdminMongoCollectionStat,
  AdminMongoStorageStatsOutput,
  MongoStorageCategoryKey,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

const PHOTO_COLLECTIONS = new Set(["media_assets", "gallery_photos"]);

const INVOICE_COLLECTIONS = new Set([
  "supplier_invoices",
  "supplier_invoice_files.files",
  "supplier_invoice_files.chunks",
  "email_sync_runs",
  "bbva",
  "bills",
  "quarter_tax_settings",
  "vat_rules",
]);

const LOGS_AND_SESSIONS_COLLECTIONS = new Set([
  "bookings-logs",
  "session",
  "sessions",
  "desktop_sessions",
  "desktop_otp_challenges",
  "account",
  "verification",
  "bruteforce-store",
  "ai_mode_state",
]);

const BUSINESS_DATA_COLLECTIONS = new Set([
  "bookings",
  "cash",
  "orders",
  "users",
  "user",
  "bonus",
  "bonusCards",
  "treatments",
  "products",
  "promotions",
  "beautyParties",
  "news",
  "reviews",
  "comments",
  "workers",
  "worktime",
  "workerHolidays",
  "calendars",
  "closures",
  "centers",
  "equipments",
  "processes",
  "settings",
  "communications",
  "newsletter_campaigns",
  "newsletter_subscribers",
  "careerApplications",
]);

interface CategoryMetadata {
  label: string;
  description: string;
  alwaysShow: boolean;
}

const CATEGORY_METADATA: Record<MongoStorageCategoryKey, CategoryMetadata> = {
  photos: {
    label: "Fotos e imágenes",
    description: "Imágenes subidas en media_assets y registros de galería.",
    alwaysShow: true,
  },
  invoices: {
    label: "Facturas y finanzas",
    description: "PDFs de facturas de proveedores (GridFS), movimientos BBVA e IVA.",
    alwaysShow: true,
  },
  data: {
    label: "Datos del negocio",
    description: "Citas, caja, pedidos, clientes, catálogo, empleadas y newsletters.",
    alwaysShow: true,
  },
  logs_sessions: {
    label: "Logs, sesiones y sistema",
    description: "Historial de citas, sesiones de acceso, OTP y estado del sistema.",
    alwaysShow: true,
  },
  other: {
    label: "Otros",
    description: "Otras colecciones adicionales presentes en la base de datos.",
    alwaysShow: false,
  },
};

const CATEGORY_ORDER: readonly MongoStorageCategoryKey[] = [
  "photos",
  "invoices",
  "data",
  "logs_sessions",
  "other",
];

function toNonNegInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

/** Classifies a MongoDB collection into a functional storage category. */
export function classifyMongoCollection(collectionName: string): MongoStorageCategoryKey {
  if (PHOTO_COLLECTIONS.has(collectionName)) return "photos";
  if (
    INVOICE_COLLECTIONS.has(collectionName) ||
    collectionName.startsWith("supplier_invoice") ||
    collectionName.startsWith("invoice_")
  ) {
    return "invoices";
  }
  if (
    LOGS_AND_SESSIONS_COLLECTIONS.has(collectionName) ||
    collectionName.endsWith("-logs") ||
    collectionName.endsWith("_logs")
  ) {
    return "logs_sessions";
  }
  if (BUSINESS_DATA_COLLECTIONS.has(collectionName)) return "data";
  return "other";
}

interface RawCollectionSizes {
  documentCount: number;
  dataBytes: number;
  storageBytes: number;
  indexBytes: number;
}

async function readSingleCollectionSizes(db: Db, name: string): Promise<RawCollectionSizes> {
  try {
    const docs = await db
      .collection(name)
      .aggregate<{ storageStats?: Record<string, unknown> }>([{ $collStats: { storageStats: {} } }])
      .toArray();
    const stats = docs[0]?.storageStats;
    if (stats) {
      return {
        documentCount: toNonNegInt(stats.count),
        dataBytes: toNonNegInt(stats.size),
        storageBytes: toNonNegInt(stats.storageSize),
        indexBytes: toNonNegInt(stats.totalIndexSize),
      };
    }
  } catch {
    // Fall back to legacy collStats command if $collStats aggregation is unavailable.
  }

  const legacy = await db.command({ collStats: name });
  return {
    documentCount: toNonNegInt(legacy.count),
    dataBytes: toNonNegInt(legacy.size),
    storageBytes: toNonNegInt(legacy.storageSize),
    indexBytes: toNonNegInt(legacy.totalIndexSize),
  };
}

function buildCategorySummaries(
  collections: readonly AdminMongoCollectionStat[],
  totalDiskBytes: number,
): AdminMongoCategoryStat[] {
  const byCategory = new Map<MongoStorageCategoryKey, AdminMongoCategoryStat>();
  for (const key of CATEGORY_ORDER) {
    const meta = CATEGORY_METADATA[key];
    byCategory.set(key, {
      key,
      label: meta.label,
      description: meta.description,
      collectionCount: 0,
      documentCount: 0,
      dataBytes: 0,
      storageBytes: 0,
      indexBytes: 0,
      totalDiskBytes: 0,
      sharePercent: 0,
    });
  }

  for (const col of collections) {
    const entry = byCategory.get(col.category);
    if (!entry) continue;
    entry.collectionCount += 1;
    entry.documentCount += col.documentCount;
    entry.dataBytes += col.dataBytes;
    entry.storageBytes += col.storageBytes;
    entry.indexBytes += col.indexBytes;
    entry.totalDiskBytes += col.totalDiskBytes;
  }

  return Array.from(byCategory.values())
    .filter((cat) => CATEGORY_METADATA[cat.key].alwaysShow || cat.collectionCount > 0)
    .map((cat) => ({
      ...cat,
      sharePercent:
        totalDiskBytes > 0 ? Math.round((cat.totalDiskBytes / totalDiskBytes) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalDiskBytes - a.totalDiskBytes || a.label.localeCompare(b.label));
}

/** Measures real-time MongoDB storage usage grouped into photos, invoices, business data, logs, and other. */
export async function getMongoStorageStats(db: Db): Promise<AdminMongoStorageStatsOutput> {
  const listed = await db.listCollections({}, { nameOnly: false }).toArray();
  const collectionNames = listed
    .filter((info) => info.type !== "view" && !info.name.startsWith("system."))
    .map((info) => info.name)
    .sort((a, b) => a.localeCompare(b));

  const collections: AdminMongoCollectionStat[] = [];
  const warnings: string[] = [];

  for (const name of collectionNames) {
    try {
      const sizes = await readSingleCollectionSizes(db, name);
      collections.push({
        name,
        category: classifyMongoCollection(name),
        documentCount: sizes.documentCount,
        dataBytes: sizes.dataBytes,
        storageBytes: sizes.storageBytes,
        indexBytes: sizes.indexBytes,
        totalDiskBytes: sizes.storageBytes + sizes.indexBytes,
      });
    } catch (err) {
      warnings.push(
        `${name}: ${err instanceof Error ? err.message : "No se pudieron leer las estadísticas"}`,
      );
    }
  }

  collections.sort((a, b) => b.totalDiskBytes - a.totalDiskBytes || a.name.localeCompare(b.name));

  const totalDocuments = collections.reduce((sum, c) => sum + c.documentCount, 0);
  const totalDataBytes = collections.reduce((sum, c) => sum + c.dataBytes, 0);
  const totalStorageBytes = collections.reduce((sum, c) => sum + c.storageBytes, 0);
  const totalIndexBytes = collections.reduce((sum, c) => sum + c.indexBytes, 0);
  const totalDiskBytes = totalStorageBytes + totalIndexBytes;

  return {
    databaseName: db.databaseName,
    measuredAt: new Date().toISOString(),
    totalCollections: collections.length,
    totalDocuments,
    totalDataBytes,
    totalStorageBytes,
    totalIndexBytes,
    totalDiskBytes,
    categories: buildCategorySummaries(collections, totalDiskBytes),
    collections,
    warnings,
  };
}
