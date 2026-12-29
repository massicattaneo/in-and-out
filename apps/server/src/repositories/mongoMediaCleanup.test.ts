import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  auditUnusedMongoMediaAssets,
  cleanupUnusedMongoMediaAssets,
} from "./mongoMediaCleanup.js";

function createFakeDb(collectionsData: Record<string, Record<string, unknown>[]>) {
  const deletedPaths: string[] = [];
  const deleteManySpy = vi.fn(async (filter: { path?: { $in?: string[] } }) => {
    const targets = new Set(filter.path?.$in ?? []);
    const current = collectionsData.media_assets ?? [];
    const before = current.length;
    collectionsData.media_assets = current.filter((doc) => {
      if (typeof doc.path === "string" && targets.has(doc.path)) {
        deletedPaths.push(doc.path);
        return false;
      }
      return true;
    });
    return { deletedCount: before - collectionsData.media_assets.length };
  });

  const db = {
    listCollections: () => ({
      toArray: async () => Object.keys(collectionsData).map((name) => ({ name })),
    }),
    collection: (name: string) => ({
      find: (filter: Record<string, unknown> = {}) => ({
        toArray: async () => {
          const docs = collectionsData[name] ?? [];
          if (filter.deleted) {
            return docs.filter((d) => d.deleted !== true && d.isDeleted !== true);
          }
          const pathIn = (filter.path as { $in?: string[] } | undefined)?.$in;
          if (pathIn) {
            const set = new Set(pathIn);
            return docs.filter((d) => typeof d.path === "string" && set.has(d.path));
          }
          return docs;
        },
      }),
      deleteMany: deleteManySpy,
    }),
  } as unknown as Db;

  return { db, deletedPaths, deleteManySpy };
}

describe("mongoMediaCleanup", () => {
  it("audits media_assets, protects live references and recent uploads, and lists orphans", async () => {
    const nowMs = Date.UTC(2026, 11, 29, 8, 0, 0);
    const { db } = createFakeDb({
      treatments: [
        { id: "TRT-1", photo: "/uploads/treatments/active.jpg", deleted: false },
        { id: "TRT-2", photo: "/uploads/treatments/deleted.jpg", deleted: true },
      ],
      gallery_photos: [
        {
          id: "g1",
          urlMobile: "/uploads/fotos/mobile.a.jpg",
          urlTablet: "/uploads/fotos/tablet.a.jpg",
          urlDesktop: "/uploads/fotos/desktop.a.jpg",
        },
      ],
      media_assets: [
        {
          path: "/uploads/treatments/active.jpg",
          folder: "treatments",
          contentType: "image/jpeg",
          size: 50_000,
          created: nowMs - 3_600_000,
        },
        {
          path: "/uploads/treatments/deleted.jpg",
          folder: "treatments",
          contentType: "image/jpeg",
          size: 75_000,
          created: nowMs - 3_600_000,
        },
        {
          path: "/uploads/treatments/just-uploaded.jpg",
          folder: "treatments",
          contentType: "image/jpeg",
          size: 40_000,
          created: nowMs - 2 * 60 * 1000,
        },
        {
          path: "/uploads/fotos/desktop.orphan.jpg",
          folder: "fotos",
          contentType: "image/jpeg",
          size: 120_000,
          created: nowMs - 86_400_000,
        },
      ],
    });

    const result = await auditUnusedMongoMediaAssets(db, { nowMs });

    expect(result.totalAssets).toBe(4);
    expect(result.referencedCount).toBe(1);
    expect(result.referencedTotalBytes).toBe(50_000);
    expect(result.recentProtectedCount).toBe(1);
    expect(result.unusedCount).toBe(2);
    expect(result.unusedTotalBytes).toBe(195_000);
    expect(result.unusedAssets.map((a) => a.path)).toEqual([
      "/uploads/fotos/desktop.orphan.jpg",
      "/uploads/treatments/deleted.jpg",
    ]);
  });

  it("re-verifies live references and grace period before deleting media_assets", async () => {
    const nowMs = Date.UTC(2026, 11, 29, 8, 0, 0);
    const { db, deletedPaths } = createFakeDb({
      products: [{ id: "PRD-1", photo: "/uploads/products/in-use.jpg" }],
      media_assets: [
        {
          path: "/uploads/products/in-use.jpg",
          size: 10_000,
          created: nowMs - 3_600_000,
        },
        {
          path: "/uploads/products/fresh.jpg",
          size: 15_000,
          created: nowMs - 60_000,
        },
        {
          path: "/uploads/products/orphan.jpg",
          size: 80_000,
          created: nowMs - 3_600_000,
        },
      ],
    });

    const res = await cleanupUnusedMongoMediaAssets(
      db,
      [
        "/uploads/products/in-use.jpg",
        "/uploads/products/fresh.jpg",
        "/uploads/products/orphan.jpg",
      ],
      { nowMs },
    );

    expect(res).toEqual({
      deletedCount: 1,
      deletedBytes: 80_000,
      skippedReferencedCount: 1,
      skippedRecentCount: 1,
    });
    expect(deletedPaths).toEqual(["/uploads/products/orphan.jpg"]);
  });

  it("refuses deletion when no production references are found in MongoDB", async () => {
    const { db, deleteManySpy } = createFakeDb({
      products: [],
      media_assets: [{ path: "/uploads/products/orphan.jpg", size: 5000, created: 0 }],
    });

    await expect(
      cleanupUnusedMongoMediaAssets(db, ["/uploads/products/orphan.jpg"]),
    ).rejects.toThrow(/Seguridad/i);
    expect(deleteManySpy).not.toHaveBeenCalled();
  });
});
