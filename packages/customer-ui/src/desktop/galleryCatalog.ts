import {
  stripTrailingSlashes,
  type GalleryCategoryId,
  type PublicGalleryPhoto,
} from "@in-and-out/domain";
import type { Locale, LocalizedText } from "./i18n";

export type { GalleryCategoryId, PublicGalleryPhoto };

export const GALLERY_CATEGORIES: readonly {
  id: GalleryCategoryId;
  label: LocalizedText;
}[] = [
  { id: "brows", label: { es: "Cejas y Microblading", en: "Brows & Microblading" } },
  { id: "centers", label: { es: "Centros y Cabinas", en: "Centers & Cabins" } },
  { id: "facials", label: { es: "Faciales y Cosmética", en: "Facials & Skincare" } },
  { id: "nails", label: { es: "Manicura y Uñas", en: "Manicure & Nails" } },
  { id: "parties", label: { es: "Beauty Parties", en: "Beauty Parties" } },
];

export function resolveGalleryUrl(rawUrl: string, apiBaseUrl?: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/assets/")
  ) {
    return trimmed;
  }
  const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
  return base ? `${base}${trimmed}` : trimmed;
}

export function buildGalleryPhotoSrcSet(
  photo: Pick<PublicGalleryPhoto, "urlMobile" | "urlTablet" | "urlDesktop">,
  apiBaseUrl?: string,
): string {
  return [
    `${resolveGalleryUrl(photo.urlMobile, apiBaseUrl)} 480w`,
    `${resolveGalleryUrl(photo.urlTablet, apiBaseUrl)} 960w`,
    `${resolveGalleryUrl(photo.urlDesktop, apiBaseUrl)} 1600w`,
  ].join(", ");
}

export function getGalleryCategoryLabel(category: GalleryCategoryId, locale: Locale): string {
  const found = GALLERY_CATEGORIES.find((c) => c.id === category);
  return found ? found.label[locale] : category;
}

/** Returns only the photos explicitly marked as featured for the homepage showcase. */
export function selectFeaturedGalleryPhotos(
  photos: readonly PublicGalleryPhoto[],
): PublicGalleryPhoto[] {
  return photos.filter((p) => p.featured);
}
