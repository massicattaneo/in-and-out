import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  auditOldMongoHistory,
  cleanupOldMongoHistory,
  computeCutoffMsByMonths,
  computeCutoffMsByYears,
} from "./mongoHistoryCleanup.js";

interface FakeHistoryData {
  bookingLogs: Array<Record<string, unknown>>;
  avgLogSize: number;
  invoices: Array<Record<string, unknown>>;
  gridFiles: Array<{ _id: ObjectId; length: number }>;
}

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  if ("timestamp" in filter && typeof filter.timestamp === "object" && filter.timestamp !== null) {
    const cond = filter.timestamp as { $lt?: number; $type?: string };
    const ts = doc.timestamp;
    if (cond.$lt !== undefined) return typeof ts === "number" && ts < cond.$lt;
    if (cond.$type === "number") return typeof ts === "number";
  }
  if ("fileId" in filter) {
    return doc.fileId !== null && doc.fileId !== undefined;
  }
  if ("_id" in filter && typeof filter._id === "object" && filter._id !== null) {
    const cond = filter._id as { $in?: ObjectId[] };
    if (Array.isArray(cond.$in)) {
      const target = doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id);
      return cond.$in.some((oid) => oid.toHexString() === target);
    }
  }
  return true;
}

function createFakeHistoryDb(data: FakeHistoryData): Db {
  const getCollectionArray = (name: string): Array<Record<string, unknown>> => {
    if (name === "bookings-logs") return data.bookingLogs;
    if (name === "supplier_invoices") return data.invoices;
    if (name === "supplier_invoice_files.files") return data.gridFiles;
    return [];
  };

  return {
    collection: (name: string) => ({
      countDocuments: async (filter: Record<string, unknown> = {}) =>
        getCollectionArray(name).filter((doc) => matchesFilter(doc, filter)).length,
      aggregate: () => ({
        toArray: async () =>
          name === "bookings-logs" ? [{ storageStats: { avgObjSize: data.avgLogSize } }] : [],
      }),
      find: (filter: Record<string, unknown> = {}) => {
        let items = getCollectionArray(name).filter((doc) => matchesFilter(doc, filter));
        const cursor = {
          sort: (spec: Record<string, number>) => {
            if (spec.timestamp === 1) {
              items = [...items].sort((a, b) => Number(a.timestamp) - Number(b.timestamp));
            }
            return cursor;
          },
          limit: (n: number) => {
            items = items.slice(0, n);
            return cursor;
          },
          toArray: async () => items,
        };
        return cursor;
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        if (name !== "bookings-logs") return { deletedCount: 0 };
        const before = data.bookingLogs.length;
        data.bookingLogs = data.bookingLogs.filter((doc) => !matchesFilter(doc, filter));
        return { deletedCount: before - data.bookingLogs.length };
      },
      updateOne: async (
        filter: { _id: ObjectId },
        update: { $set?: Record<string, unknown> },
      ) => {
        const target = data.invoices.find(
          (inv) =>
            inv._id instanceof ObjectId &&
            filter._id instanceof ObjectId &&
            inv._id.equals(filter._id),
        );
        if (target && update.$set) Object.assign(target, update.$set);
        return { modifiedCount: target ? 1 : 0 };
      },
    }),
  } as unknown as Db;
}

describe("mongoHistoryCleanup", () => {
  const nowMs = Date.UTC(2026, 11, 29, 12, 0, 0); // 2026-12-29T12:00:00Z

  it("audits bookings-logs older than 6 months and invoice PDFs older than 6 years", async () => {
    const oldPdfId = new ObjectId();
    const recentPdfId = new ObjectId();
    const data: FakeHistoryData = {
      avgLogSize: 1_000,
      bookingLogs: [
        { _id: new ObjectId(), timestamp: Date.UTC(2025, 0, 10) }, // old (> 6m)
        { _id: new ObjectId(), timestamp: Date.UTC(2026, 2, 15) }, // old (> 6m)
        { _id: new ObjectId(), timestamp: Date.UTC(2026, 10, 1) }, // recent (< 6m)
      ],
      invoices: [
        {
          _id: new ObjectId(),
          fileId: oldPdfId,
          invoiceDateMs: Date.UTC(2019, 5, 1), // > 6y old
          emailDateMs: Date.UTC(2026, 0, 1),
          totalEur: 120,
        },
        {
          _id: new ObjectId(),
          fileId: recentPdfId,
          invoiceDateMs: null,
          emailDateMs: Date.UTC(2024, 3, 1), // < 6y old (falls back to emailDateMs)
          totalEur: 80,
        },
        {
          _id: new ObjectId(),
          fileId: null, // already purged
          invoiceDateMs: Date.UTC(2018, 1, 1),
        },
      ],
      gridFiles: [
        { _id: oldPdfId, length: 450_000 },
        { _id: recentPdfId, length: 200_000 },
      ],
    };

    const db = createFakeHistoryDb(data);
    const audit = await auditOldMongoHistory(
      db,
      { bookingLogsRetentionMonths: 6, invoicePdfRetentionYears: 6 },
      { nowMs },
    );

    expect(audit.bookingLogsCutoffIso).toBe(new Date(computeCutoffMsByMonths(nowMs, 6)).toISOString());
    expect(audit.invoicePdfCutoffIso).toBe(new Date(computeCutoffMsByYears(nowMs, 6)).toISOString());
    expect(audit.bookingLogs).toEqual({
      totalCount: 3,
      deletableCount: 2,
      keptCount: 1,
      estimatedBytes: 2_000,
      oldestTimestampMs: Date.UTC(2025, 0, 10),
    });
    expect(audit.invoicePdfs).toEqual({
      totalWithPdfCount: 2,
      deletableCount: 1,
      keptCount: 1,
      totalPdfBytes: 650_000,
      deletablePdfBytes: 450_000,
      oldestInvoiceDateMs: Date.UTC(2019, 5, 1),
    });
    expect(audit.totalEstimatedBytes).toBe(452_000);
  });

  it("deletes old bookings-logs and purges only PDF binaries while preserving supplier_invoices metadata", async () => {
    const oldPdfId = new ObjectId();
    const recentPdfId = new ObjectId();
    const oldInvoiceId = new ObjectId();
    const recentInvoiceId = new ObjectId();

    const data: FakeHistoryData = {
      avgLogSize: 1_000,
      bookingLogs: [
        { _id: new ObjectId(), timestamp: Date.UTC(2025, 5, 1) },
        { _id: new ObjectId(), timestamp: Date.UTC(2026, 11, 1) },
      ],
      invoices: [
        {
          _id: oldInvoiceId,
          fileId: oldPdfId,
          fileName: "old-2019.pdf",
          supplierName: "Proveedor Antiguo",
          invoiceDateMs: Date.UTC(2019, 2, 10),
          totalEur: 300,
          linkedBbvaIds: ["bbva-1"],
        },
        {
          _id: recentInvoiceId,
          fileId: recentPdfId,
          fileName: "recent-2025.pdf",
          invoiceDateMs: Date.UTC(2025, 2, 10),
          totalEur: 90,
        },
      ],
      gridFiles: [
        { _id: oldPdfId, length: 512_000 },
        { _id: recentPdfId, length: 128_000 },
      ],
    };

    const deletedGridIds: string[] = [];
    const deleteGridFsFile = vi.fn(async (_db: Db, fileId: ObjectId) => {
      deletedGridIds.push(fileId.toHexString());
    });

    const db = createFakeHistoryDb(data);
    const result = await cleanupOldMongoHistory(
      db,
      {
        bookingLogsRetentionMonths: 6,
        invoicePdfRetentionYears: 6,
        cleanBookingLogs: true,
        cleanInvoicePdfs: true,
      },
      { nowMs, deleteGridFsFile },
    );

    expect(result).toEqual({
      deletedBookingLogsCount: 1,
      deletedInvoicePdfsCount: 1,
      freedInvoicePdfBytes: 512_000,
      errors: [],
    });
    expect(data.bookingLogs).toHaveLength(1);
    expect(deletedGridIds).toEqual([oldPdfId.toHexString()]);

    // Supplier invoice fiscal record is preserved with fileId cleared and pdfPurgedAt recorded
    const oldInvoice = data.invoices.find((inv) => inv._id === oldInvoiceId)!;
    expect(oldInvoice.fileId).toBeNull();
    expect(oldInvoice.pdfPurgedAt).toBe(nowMs);
    expect(oldInvoice.supplierName).toBe("Proveedor Antiguo");
    expect(oldInvoice.totalEur).toBe(300);
    expect(oldInvoice.linkedBbvaIds).toEqual(["bbva-1"]);

    // Recent invoice PDF remains untouched
    const recentInvoice = data.invoices.find((inv) => inv._id === recentInvoiceId)!;
    expect(recentInvoice.fileId).toBe(recentPdfId);
  });
});
