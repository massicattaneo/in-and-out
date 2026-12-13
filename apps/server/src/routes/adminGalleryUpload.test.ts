import type { Db } from "mongodb";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  deleteAdminGalleryPhoto,
  GALLERY_PHOTOS_COLLECTION,
} from "../repositories/galleryPhotos.js";
import { LEGACY_GALLERY_PHOTO_SEEDS } from "../scripts/legacyGalleryPhotosSeed.js";
import {
  GALLERY_VARIANT_WIDTHS,
  generateGalleryImageVariants,
} from "./adminGalleryUpload.js";
import { MEDIA_ASSETS_COLLECTION } from "./adminWorkerPhoto.js";

describe("Gallery photo processing, deletion, and legacy seed", () => {
  it("generates mobile (480w), tablet (960w), and desktop (1600w) JPEG variants automatically", async () => {
    const inputPng = await sharp({
      create: {
        width: 2000,
        height: 1200,
        channels: 3,
        background: { r: 86, g: 171, b: 41 },
      },
    })
      .png()
      .toBuffer();

    const variants = await generateGalleryImageVariants(inputPng);
    const [mMeta, tMeta, dMeta] = await Promise.all([
      sharp(variants.mobile).metadata(),
      sharp(variants.tablet).metadata(),
      sharp(variants.desktop).metadata(),
    ]);

    expect(mMeta.format).toBe("jpeg");
    expect(mMeta.width).toBe(GALLERY_VARIANT_WIDTHS.mobile);
    expect(tMeta.format).toBe("jpeg");
    expect(tMeta.width).toBe(GALLERY_VARIANT_WIDTHS.tablet);
    expect(dMeta.format).toBe("jpeg");
    expect(dMeta.width).toBe(GALLERY_VARIANT_WIDTHS.desktop);
  });

  it("deletes DB record, media_assets variants, and calls FTP cleanup hook", async () => {
    const deleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });
    const deleteMany = vi.fn().mockResolvedValue({ deletedCount: 3 });
    const findOne = vi.fn().mockResolvedValue({
      id: "test-photo",
      urlMobile: "/google/drive/fotos/mobile.test.jpg",
      urlTablet: "/google/drive/fotos/tablet.test.jpg",
      urlDesktop: "/google/drive/fotos/desktop.test.jpg",
    });

    const mockDb = {
      collection: vi.fn((name: string) => {
        if (name === GALLERY_PHOTOS_COLLECTION) return { findOne, deleteOne };
        if (name === MEDIA_ASSETS_COLLECTION) return { deleteMany };
        throw new Error(`Unexpected collection ${name}`);
      }),
    } as unknown as Db;

    const removeFtpPaths = vi.fn().mockResolvedValue({
      deleted: [
        "photos/google/drive/fotos/mobile.test.jpg",
        "photos/google/drive/fotos/tablet.test.jpg",
        "photos/google/drive/fotos/desktop.test.jpg",
      ],
      errors: [],
    });

    const result = await deleteAdminGalleryPhoto(mockDb, "test-photo", { removeFtpPaths });
    expect(result).toEqual({
      id: "test-photo",
      deletedMediaAssets: 3,
      deletedFtpFiles: [
        "photos/google/drive/fotos/mobile.test.jpg",
        "photos/google/drive/fotos/tablet.test.jpg",
        "photos/google/drive/fotos/desktop.test.jpg",
      ],
      ftpErrors: [],
    });
    expect(deleteOne).toHaveBeenCalledWith({ id: "test-photo" });
    expect(deleteMany).toHaveBeenCalledWith({
      path: {
        $in: [
          "/google/drive/fotos/mobile.test.jpg",
          "/google/drive/fotos/tablet.test.jpg",
          "/google/drive/fotos/desktop.test.jpg",
        ],
      },
    });
    expect(removeFtpPaths).toHaveBeenCalledTimes(1);
  });

  it("keeps all 87 legacy seed photos unique with 6 featured highlights", () => {
    expect(LEGACY_GALLERY_PHOTO_SEEDS.length).toBe(87);
    expect(new Set(LEGACY_GALLERY_PHOTO_SEEDS.map((s) => s.id)).size).toBe(87);
    expect(new Set(LEGACY_GALLERY_PHOTO_SEEDS.map((s) => s.file)).size).toBe(87);
    expect(LEGACY_GALLERY_PHOTO_SEEDS.filter((s) => s.featured).length).toBe(6);
  });
});
