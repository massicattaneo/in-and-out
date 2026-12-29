import type {
  AdminMongoHistoryAuditInput,
  AdminMongoHistoryAuditOutput,
  AdminMongoHistoryCleanupInput,
  AdminMongoHistoryCleanupOutput,
} from "@in-and-out/domain";
import { GridFSBucket, ObjectId, type Db } from "mongodb";
import {
  SUPPLIER_INVOICE_FILES_BUCKET,
  SUPPLIER_INVOICES_COLLECTION,
} from "./emailInvoiceSync/invoiceStorage.js";

const BOOKINGS_LOGS_COLLECTION = "bookings-logs";
const GRIDFS_FILES_COLLECTION = `${SUPPLIER_INVOICE_FILES_BUCKET}.files`;

export const DEFAULT_BOOKING_LOGS_RETENTION_MONTHS = 6;
export const DEFAULT_INVOICE_PDF_RETENTION_YEARS = 6;

export interface MongoHistoryCleanupOptions {
  nowMs?: number;
  deleteGridFsFile?: (db: Db, fileId: ObjectId) => Promise<void>;
}

/** Computes UTC cutoff timestamp `months` earlier than `nowMs`. */
export function computeCutoffMsByMonths(nowMs: number, months: number): number {
  const date = new Date(nowMs);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.getTime();
}

/** Computes UTC cutoff timestamp `years` earlier than `nowMs`. */
export function computeCutoffMsByYears(nowMs: number, years: number): number {
  const date = new Date(nowMs);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.getTime();
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function resolveInvoiceEffectiveDateMs(doc: Record<string, unknown>): number | null {
  return (
    toFiniteNumber(doc.invoiceDateMs) ??
    toFiniteNumber(doc.emailDateMs) ??
    toFiniteNumber(doc.createdAt)
  );
}

function parseObjectId(raw: unknown): ObjectId | null {
  if (raw instanceof ObjectId) return raw;
  if (typeof raw === "string" && ObjectId.isValid(raw)) return new ObjectId(raw);
  return null;
}

async function readAvgDocSizeBytes(db: Db, collectionName: string): Promise<number> {
  try {
    const rows = await db
      .collection(collectionName)
      .aggregate<{ storageStats?: { avgObjSize?: number } }>([
        { $collStats: { storageStats: {} } },
      ])
      .toArray();
    const avg = rows[0]?.storageStats?.avgObjSize;
    if (typeof avg === "number" && Number.isFinite(avg) && avg > 0) return avg;
  } catch {
    // Fall back to legacy collStats command if $collStats is unavailable.
  }

  try {
    const legacy = await db.command({ collStats: collectionName });
    const avg = legacy.avgObjSize;
    if (typeof avg === "number" && Number.isFinite(avg) && avg > 0) return avg;
  } catch {
    // Collection may not exist yet.
  }
  return 0;
}

interface InvoicePdfCandidate {
  invoiceDocId: unknown;
  fileObjectId: ObjectId;
  effectiveDateMs: number | null;
  sizeBytes: number;
}

async function loadInvoicePdfCandidates(db: Db): Promise<InvoicePdfCandidate[]> {
  const invoices = await db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .find(
      { fileId: { $ne: null, $exists: true } },
      { projection: { _id: 1, fileId: 1, invoiceDateMs: 1, emailDateMs: 1, createdAt: 1 } },
    )
    .toArray();

  if (invoices.length === 0) return [];

  const fileIds: ObjectId[] = [];
  for (const inv of invoices) {
    const oid = parseObjectId(inv.fileId);
    if (oid) fileIds.push(oid);
  }

  const sizeByFileId = new Map<string, number>();
  if (fileIds.length > 0) {
    const gridFiles = await db
      .collection<Record<string, unknown>>(GRIDFS_FILES_COLLECTION)
      .find({ _id: { $in: fileIds } }, { projection: { _id: 1, length: 1 } })
      .toArray();
    for (const file of gridFiles) {
      const oid = parseObjectId(file._id);
      const length = toFiniteNumber(file.length) ?? 0;
      if (oid && length >= 0) sizeByFileId.set(oid.toHexString(), Math.round(length));
    }
  }

  const candidates: InvoicePdfCandidate[] = [];
  for (const inv of invoices) {
    const fileObjectId = parseObjectId(inv.fileId);
    if (!fileObjectId) continue;
    candidates.push({
      invoiceDocId: inv._id,
      fileObjectId,
      effectiveDateMs: resolveInvoiceEffectiveDateMs(inv),
      sizeBytes: sizeByFileId.get(fileObjectId.toHexString()) ?? 0,
    });
  }
  return candidates;
}

async function auditBookingLogsSegment(db: Db, cutoffMs: number) {
  const col = db.collection<Record<string, unknown>>(BOOKINGS_LOGS_COLLECTION);
  const [totalCount, deletableCount, avgObjSize, oldestDocs] = await Promise.all([
    col.countDocuments({}),
    col.countDocuments({ timestamp: { $lt: cutoffMs } }),
    readAvgDocSizeBytes(db, BOOKINGS_LOGS_COLLECTION),
    col
      .find({ timestamp: { $type: "number" } }, { projection: { timestamp: 1 } })
      .sort({ timestamp: 1 })
      .limit(1)
      .toArray(),
  ]);

  const oldestTimestampMs = toFiniteNumber(oldestDocs[0]?.timestamp);
  const estimatedBytes = Math.round(avgObjSize * deletableCount);

  return {
    totalCount,
    deletableCount,
    keptCount: Math.max(0, totalCount - deletableCount),
    estimatedBytes,
    oldestTimestampMs,
  };
}

async function auditInvoicePdfsSegment(db: Db, cutoffMs: number) {
  const candidates = await loadInvoicePdfCandidates(db);
  let deletableCount = 0;
  let totalPdfBytes = 0;
  let deletablePdfBytes = 0;
  let oldestInvoiceDateMs: number | null = null;

  for (const item of candidates) {
    totalPdfBytes += item.sizeBytes;
    if (
      item.effectiveDateMs !== null &&
      (oldestInvoiceDateMs === null || item.effectiveDateMs < oldestInvoiceDateMs)
    ) {
      oldestInvoiceDateMs = item.effectiveDateMs;
    }
    if (item.effectiveDateMs !== null && item.effectiveDateMs < cutoffMs) {
      deletableCount += 1;
      deletablePdfBytes += item.sizeBytes;
    }
  }

  return {
    totalWithPdfCount: candidates.length,
    deletableCount,
    keptCount: Math.max(0, candidates.length - deletableCount),
    totalPdfBytes,
    deletablePdfBytes,
    oldestInvoiceDateMs,
  };
}

/** Dry-run audit of old `bookings-logs` documents and old supplier invoice PDFs in GridFS. */
export async function auditOldMongoHistory(
  db: Db,
  input: Partial<AdminMongoHistoryAuditInput> = {},
  options: MongoHistoryCleanupOptions = {},
): Promise<AdminMongoHistoryAuditOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const bookingLogsRetentionMonths =
    input.bookingLogsRetentionMonths ?? DEFAULT_BOOKING_LOGS_RETENTION_MONTHS;
  const invoicePdfRetentionYears =
    input.invoicePdfRetentionYears ?? DEFAULT_INVOICE_PDF_RETENTION_YEARS;

  const bookingLogsCutoffMs = computeCutoffMsByMonths(nowMs, bookingLogsRetentionMonths);
  const invoicePdfCutoffMs = computeCutoffMsByYears(nowMs, invoicePdfRetentionYears);

  const [bookingLogs, invoicePdfs] = await Promise.all([
    auditBookingLogsSegment(db, bookingLogsCutoffMs),
    auditInvoicePdfsSegment(db, invoicePdfCutoffMs),
  ]);

  return {
    bookingLogsRetentionMonths,
    bookingLogsCutoffIso: new Date(bookingLogsCutoffMs).toISOString(),
    invoicePdfRetentionYears,
    invoicePdfCutoffIso: new Date(invoicePdfCutoffMs).toISOString(),
    bookingLogs,
    invoicePdfs,
    totalEstimatedBytes: bookingLogs.estimatedBytes + invoicePdfs.deletablePdfBytes,
  };
}

async function defaultDeleteGridFsFile(db: Db, fileId: ObjectId): Promise<void> {
  const bucket = new GridFSBucket(db, { bucketName: SUPPLIER_INVOICE_FILES_BUCKET });
  try {
    await bucket.delete(fileId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.toLowerCase().includes("file not found")) throw err;
  }
}

async function purgeOldInvoicePdfs(
  db: Db,
  cutoffMs: number,
  nowMs: number,
  deleteGridFsFile: (db: Db, fileId: ObjectId) => Promise<void>,
): Promise<{ deletedCount: number; freedBytes: number; errors: string[] }> {
  const candidates = await loadInvoicePdfCandidates(db);
  const eligible = candidates.filter(
    (item) => item.effectiveDateMs !== null && item.effectiveDateMs < cutoffMs,
  );
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);

  let deletedCount = 0;
  let freedBytes = 0;
  const errors: string[] = [];

  for (const item of eligible) {
    try {
      await deleteGridFsFile(db, item.fileObjectId);
      await invoicesCol.updateOne(
        { _id: item.invoiceDocId as ObjectId },
        { $set: { fileId: null, pdfPurgedAt: nowMs, updatedAt: nowMs } },
      );
      deletedCount += 1;
      freedBytes += item.sizeBytes;
    } catch (err) {
      errors.push(
        `PDF ${item.fileObjectId.toHexString()}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return { deletedCount, freedBytes, errors };
}

/**
 * Purges `bookings-logs` older than `bookingLogsRetentionMonths` and/or supplier invoice PDFs
 * (GridFS binary only; fiscal records and BBVA links are preserved) older than
 * `invoicePdfRetentionYears`.
 */
export async function cleanupOldMongoHistory(
  db: Db,
  input: Partial<AdminMongoHistoryCleanupInput> = {},
  options: MongoHistoryCleanupOptions = {},
): Promise<AdminMongoHistoryCleanupOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const bookingLogsRetentionMonths =
    input.bookingLogsRetentionMonths ?? DEFAULT_BOOKING_LOGS_RETENTION_MONTHS;
  const invoicePdfRetentionYears =
    input.invoicePdfRetentionYears ?? DEFAULT_INVOICE_PDF_RETENTION_YEARS;
  const cleanBookingLogs = input.cleanBookingLogs ?? true;
  const cleanInvoicePdfs = input.cleanInvoicePdfs ?? true;

  let deletedBookingLogsCount = 0;
  let deletedInvoicePdfsCount = 0;
  let freedInvoicePdfBytes = 0;
  const errors: string[] = [];

  if (cleanBookingLogs) {
    const bookingLogsCutoffMs = computeCutoffMsByMonths(nowMs, bookingLogsRetentionMonths);
    const res = await db
      .collection<Record<string, unknown>>(BOOKINGS_LOGS_COLLECTION)
      .deleteMany({ timestamp: { $lt: bookingLogsCutoffMs } });
    deletedBookingLogsCount = res.deletedCount ?? 0;
  }

  if (cleanInvoicePdfs) {
    const invoicePdfCutoffMs = computeCutoffMsByYears(nowMs, invoicePdfRetentionYears);
    const deleteFile = options.deleteGridFsFile ?? defaultDeleteGridFsFile;
    const pdfRes = await purgeOldInvoicePdfs(db, invoicePdfCutoffMs, nowMs, deleteFile);
    deletedInvoicePdfsCount = pdfRes.deletedCount;
    freedInvoicePdfBytes = pdfRes.freedBytes;
    errors.push(...pdfRes.errors);
  }

  return {
    deletedBookingLogsCount,
    deletedInvoicePdfsCount,
    freedInvoicePdfBytes,
    errors,
  };
}
