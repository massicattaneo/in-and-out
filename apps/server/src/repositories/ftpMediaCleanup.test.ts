import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  auditUnusedFtpImages,
  cleanupUnusedFtpImages,
  normalizeMediaPath,
  type FtpDirEntry,
  type FtpMediaTransport,
} from "./ftpMediaCleanup.js";
import type { GalleryFtpDeleteConfig } from "./galleryPhotos.js";

const TEST_FTP: GalleryFtpDeleteConfig = {
  host: "ftp.example.com",
  port: 21,
  user: "u",
  password: "p",
  secure: false,
  photosRemoteRoot: "photos",
};

function createFakeDb(collectionsData: Record<string, Record<string, unknown>[]>): Db {
  return {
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
          return docs;
        },
      }),
    }),
  } as unknown as Db;
}

function createFakeTransport(tree: Record<string, FtpDirEntry[]>) {
  const removed: string[] = [];
  const closed = vi.fn();
  const transport: FtpMediaTransport = {
    listDir: async (remoteDir: string) => {
      if (!(remoteDir in tree)) {
        throw new Error(`550 Failed to change directory: ${remoteDir}`);
      }
      return tree[remoteDir]!;
    },
    removeFile: async (remotePath: string) => {
      removed.push(remotePath);
    },
    close: closed,
  };
  return { transport, removed, closed };
}

describe("ftpMediaCleanup", () => {
  it("normalizes absolute/relative /uploads paths and rejects outside or unsafe paths", () => {
    expect(
      normalizeMediaPath("http://photos.inandoutbelleza.es/uploads/tratamientos/a.jpg?v=2"),
    ).toBe("/uploads/tratamientos/a.jpg");
    expect(normalizeMediaPath("/uploads//tratamientos/img.png")).toBe(
      "/uploads/tratamientos/img.png",
    );
    expect(normalizeMediaPath("/google/drive/fotos/a.jpg")).toBeNull();
    expect(normalizeMediaPath("/uploads/../mongo-backup/dump.zip")).toBeNull();
    expect(normalizeMediaPath("/mongo-backup/dump.jpg")).toBeNull();
  });

  it("audits only /photos/uploads against live MongoDB collections and ignores non-image files", async () => {
    const db = createFakeDb({
      treatments: [
        { id: "TRT-1", photo: "/uploads/tratamientos/used.jpg", deleted: false },
        { id: "TRT-2", photo: "/uploads/tratamientos/deleted-trt.jpg", deleted: true },
      ],
      gallery_photos: [
        {
          id: "g1",
          urlMobile: "/uploads/fotos/mobile.keep.jpg",
          urlTablet: "/uploads/fotos/tablet.keep.jpg",
          urlDesktop: "/uploads/fotos/desktop.keep.jpg",
        },
      ],
      newsletter_campaigns: [
        { imageUrl: "http://photos.inandoutbelleza.es/uploads/newsletter-banner.png" },
      ],
    });

    const fake = createFakeTransport({
      "/photos/uploads": [
        { name: "tratamientos", isDirectory: true, isFile: false, size: 0, modifiedAt: null },
        { name: "fotos", isDirectory: true, isFile: false, size: 0, modifiedAt: null },
        {
          name: "newsletter-banner.png",
          isDirectory: false,
          isFile: true,
          size: 900,
          modifiedAt: null,
        },
        { name: "old-unused.png", isDirectory: false, isFile: true, size: 1500, modifiedAt: null },
        { name: ".htaccess", isDirectory: false, isFile: true, size: 100, modifiedAt: null },
      ],
      "/photos/uploads/tratamientos": [
        { name: "used.jpg", isDirectory: false, isFile: true, size: 1000, modifiedAt: null },
        { name: "deleted-trt.jpg", isDirectory: false, isFile: true, size: 2500, modifiedAt: null },
      ],
      "/photos/uploads/fotos": [
        { name: "mobile.keep.jpg", isDirectory: false, isFile: true, size: 500, modifiedAt: null },
        { name: "tablet.keep.jpg", isDirectory: false, isFile: true, size: 800, modifiedAt: null },
        { name: "desktop.keep.jpg", isDirectory: false, isFile: true, size: 1200, modifiedAt: null },
        { name: "orphan.webp", isDirectory: false, isFile: true, size: 4000, modifiedAt: null },
      ],
    });

    const result = await auditUnusedFtpImages(db, TEST_FTP, {
      createTransport: async () => fake.transport,
    });

    expect(result.ftpConfigured).toBe(true);
    expect(result.scannedFolders).toEqual(["uploads"]);
    expect(result.totalFtpImages).toBe(8);
    expect(result.referencedCount).toBe(5);
    expect(result.referencedTotalBytes).toBe(900 + 1000 + 500 + 800 + 1200);
    expect(result.unusedCount).toBe(3);
    expect(result.unusedTotalBytes).toBe(2500 + 4000 + 1500);
    expect(result.unusedFiles.map((f) => f.mediaPath)).toEqual([
      "/uploads/old-unused.png",
      "/uploads/fotos/orphan.webp",
      "/uploads/tratamientos/deleted-trt.jpg",
    ]);
    expect(result.warnings).toEqual([]);
    expect(fake.closed).toHaveBeenCalledTimes(1);
  });

  it("re-verifies live DB references before deleting and rejects unsafe or referenced paths", async () => {
    const db = createFakeDb({
      products: [{ id: "PRD-1", photo: "/uploads/productos/live.jpg" }],
    });
    const fake = createFakeTransport({});

    const res = await cleanupUnusedFtpImages(
      db,
      TEST_FTP,
      [
        "/uploads/productos/live.jpg",
        "/uploads/productos/orphan.jpg",
        "/uploads/productos/orphan.jpg",
        "/google/drive/fotos/outside.jpg",
        "/mongo-backup/dump.jpg",
        "/uploads/script.php",
        "/uploads/../secret.jpg",
      ],
      { createTransport: async () => fake.transport },
    );

    expect(res).toEqual({
      deletedCount: 1,
      skippedReferencedCount: 1,
      skippedInvalidCount: 4,
      errors: [],
    });
    expect(fake.removed).toEqual(["/photos/uploads/productos/orphan.jpg"]);
    expect(fake.closed).toHaveBeenCalledTimes(1);
  });

  it("refuses cleanup when no production references are found in MongoDB", async () => {
    const db = createFakeDb({ products: [] });
    const fake = createFakeTransport({});

    await expect(
      cleanupUnusedFtpImages(db, TEST_FTP, ["/uploads/orphan.jpg"], {
        createTransport: async () => fake.transport,
      }),
    ).rejects.toThrow(/Seguridad/i);
    expect(fake.removed).toEqual([]);
  });
});
