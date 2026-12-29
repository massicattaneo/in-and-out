import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { classifyMongoCollection, getMongoStorageStats } from "./mongoStorageStats.js";

interface FakeCollectionMeta {
  name: string;
  type?: string;
  stats?: { count: number; size: number; storageSize: number; totalIndexSize: number };
  failAggregate?: boolean;
}

function createFakeStatsDb(entries: FakeCollectionMeta[]): Db {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  return {
    databaseName: "in_and_out",
    listCollections: () => ({
      toArray: async () => entries.map((e) => ({ name: e.name, type: e.type ?? "collection" })),
    }),
    collection: (name: string) => ({
      aggregate: () => ({
        toArray: async () => {
          const entry = byName.get(name);
          if (!entry || entry.failAggregate) throw new Error("$collStats unavailable");
          return [{ storageStats: entry.stats ?? {} }];
        },
      }),
    }),
    command: async (cmd: { collStats?: string }) => {
      const entry = cmd.collStats ? byName.get(cmd.collStats) : undefined;
      if (!entry?.stats) throw new Error("collStats failed");
      return entry.stats;
    },
  } as unknown as Db;
}

describe("mongoStorageStats", () => {
  it("classifies collections into photos, invoices, data, logs_sessions, and other", () => {
    expect(classifyMongoCollection("media_assets")).toBe("photos");
    expect(classifyMongoCollection("gallery_photos")).toBe("photos");
    expect(classifyMongoCollection("supplier_invoice_files.chunks")).toBe("invoices");
    expect(classifyMongoCollection("supplier_invoices")).toBe("invoices");
    expect(classifyMongoCollection("bbva")).toBe("invoices");
    expect(classifyMongoCollection("bookings")).toBe("data");
    expect(classifyMongoCollection("users")).toBe("data");
    expect(classifyMongoCollection("bookings-logs")).toBe("logs_sessions");
    expect(classifyMongoCollection("desktop_sessions")).toBe("logs_sessions");
    expect(classifyMongoCollection("custom_legacy_dump")).toBe("other");
  });

  it("aggregates disk and logical sizes by category, skips views/system collections, and falls back to collStats", async () => {
    const db = createFakeStatsDb([
      {
        name: "media_assets",
        stats: { count: 40, size: 5_000_000, storageSize: 4_800_000, totalIndexSize: 200_000 },
      },
      {
        name: "supplier_invoice_files.chunks",
        failAggregate: true,
        stats: { count: 120, size: 3_000_000, storageSize: 2_900_000, totalIndexSize: 100_000 },
      },
      {
        name: "bookings",
        stats: { count: 12_000, size: 6_000_000, storageSize: 1_500_000, totalIndexSize: 500_000 },
      },
      {
        name: "bookings-logs",
        stats: { count: 500, size: 200_000, storageSize: 80_000, totalIndexSize: 20_000 },
      },
      {
        name: "system.views",
        stats: { count: 1, size: 100, storageSize: 100, totalIndexSize: 0 },
      },
      {
        name: "active_bookings_view",
        type: "view",
      },
    ]);

    const report = await getMongoStorageStats(db);

    expect(report.databaseName).toBe("in_and_out");
    expect(report.totalCollections).toBe(4);
    expect(report.totalDocuments).toBe(12_660);
    expect(report.totalDataBytes).toBe(14_200_000);
    expect(report.totalStorageBytes).toBe(9_280_000);
    expect(report.totalIndexBytes).toBe(820_000);
    expect(report.totalDiskBytes).toBe(10_100_000);
    expect(report.warnings).toEqual([]);

    // Sorted heaviest first: photos (5MB) > invoices (3MB) > data (2MB) > logs_sessions (0.1MB)
    expect(report.categories.map((c) => c.key)).toEqual([
      "photos",
      "invoices",
      "data",
      "logs_sessions",
    ]);
    expect(report.categories[0]?.totalDiskBytes).toBe(5_000_000);
    expect(report.categories[0]?.sharePercent).toBe(49.5);
    expect(report.categories[1]?.totalDiskBytes).toBe(3_000_000);
    expect(report.collections[0]?.name).toBe("media_assets");
  });

  it("includes 'other' category only when unrecognized collections exist", async () => {
    const db = createFakeStatsDb([
      {
        name: "legacy_extra",
        stats: { count: 5, size: 10_000, storageSize: 8_000, totalIndexSize: 2_000 },
      },
    ]);

    const report = await getMongoStorageStats(db);
    const other = report.categories.find((c) => c.key === "other");
    expect(other).toBeDefined();
    expect(other?.totalDiskBytes).toBe(10_000);
    expect(other?.sharePercent).toBe(100);
  });
});
