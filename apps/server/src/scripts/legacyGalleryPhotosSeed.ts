import { BOUTIQUE_AND_PARTIES_GALLERY_SEEDS } from "./legacyGalleryPhotosSeed/boutiqueAndParties.js";
import { BROWS_SHOWCASE_GALLERY_SEEDS } from "./legacyGalleryPhotosSeed/browsShowcase.js";
import { FEATURED_GALLERY_SEEDS } from "./legacyGalleryPhotosSeed/featuredHighlights.js";
import { MALAGA_STUDIOS_ARCHIVE_GALLERY_SEEDS } from "./legacyGalleryPhotosSeed/malagaStudiosArchive.js";
import { TREATMENTS_AND_MANICURE_GALLERY_SEEDS } from "./legacyGalleryPhotosSeed/treatmentsAndManicure.js";
import type { LegacyGalleryPhotoSeedItem } from "./legacyGalleryPhotosSeed/types.js";

export type { LegacyGalleryPhotoSeedItem } from "./legacyGalleryPhotosSeed/types.js";

export const LEGACY_GALLERY_PHOTO_SEEDS: readonly LegacyGalleryPhotoSeedItem[] = [
  ...FEATURED_GALLERY_SEEDS,
  ...BROWS_SHOWCASE_GALLERY_SEEDS,
  ...BOUTIQUE_AND_PARTIES_GALLERY_SEEDS,
  ...TREATMENTS_AND_MANICURE_GALLERY_SEEDS,
  ...MALAGA_STUDIOS_ARCHIVE_GALLERY_SEEDS,
];
