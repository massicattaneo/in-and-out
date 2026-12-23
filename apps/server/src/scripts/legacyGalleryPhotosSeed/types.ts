import type { GalleryCategoryId, GalleryLocalizedTitle } from "@in-and-out/domain";

export interface LegacyGalleryPhotoSeedItem {
  id: string;
  file: string;
  category: GalleryCategoryId;
  title: GalleryLocalizedTitle;
  featured?: boolean;
}
