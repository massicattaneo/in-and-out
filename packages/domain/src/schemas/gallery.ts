import { z } from "zod";

export const GALLERY_CATEGORY_IDS = ["brows", "centers", "facials", "nails", "parties"] as const;
export const galleryCategoryIdSchema = z.enum(GALLERY_CATEGORY_IDS);
export type GalleryCategoryId = z.infer<typeof galleryCategoryIdSchema>;

export const galleryPhotoStorageSchema = z.enum(["media_assets", "legacy_ftp"]);
export type GalleryPhotoStorage = z.infer<typeof galleryPhotoStorageSchema>;

export const galleryLocalizedTitleSchema = z.object({
  es: z.string().trim().min(1).max(200),
  en: z.string().trim().min(1).max(200),
});
export type GalleryLocalizedTitle = z.infer<typeof galleryLocalizedTitleSchema>;

export const publicGalleryPhotoSchema = z.object({
  id: z.string().min(1),
  category: galleryCategoryIdSchema,
  title: galleryLocalizedTitleSchema,
  featured: z.boolean().default(false),
  order: z.number().int().default(0),
  urlMobile: z.string().min(1),
  urlTablet: z.string().min(1),
  urlDesktop: z.string().min(1),
});
export type PublicGalleryPhoto = z.infer<typeof publicGalleryPhotoSchema>;

export const adminGalleryPhotoSchema = publicGalleryPhotoSchema.extend({
  storage: galleryPhotoStorageSchema.default("media_assets"),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});
export type AdminGalleryPhoto = z.infer<typeof adminGalleryPhotoSchema>;

export const adminUpdateGalleryPhotoInputSchema = z.object({
  id: z.string().trim().min(1),
  category: galleryCategoryIdSchema,
  title: galleryLocalizedTitleSchema,
  featured: z.boolean(),
  order: z.number().int().min(0).max(100_000),
});
export type AdminUpdateGalleryPhotoInput = z.infer<typeof adminUpdateGalleryPhotoInputSchema>;

export const adminDeleteGalleryPhotoInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type AdminDeleteGalleryPhotoInput = z.infer<typeof adminDeleteGalleryPhotoInputSchema>;

export const adminDeleteGalleryPhotoResultSchema = z.object({
  id: z.string().min(1),
  deletedMediaAssets: z.number().int().nonnegative(),
  deletedFtpFiles: z.array(z.string()),
  ftpErrors: z.array(z.string()),
});
export type AdminDeleteGalleryPhotoResult = z.infer<typeof adminDeleteGalleryPhotoResultSchema>;
