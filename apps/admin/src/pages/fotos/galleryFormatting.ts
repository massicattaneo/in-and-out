import {
  stripTrailingSlashes,
  type AdminGalleryPhoto,
  type GalleryCategoryId,
} from "@in-and-out/domain";

export const GALLERY_CATEGORY_OPTIONS: readonly { id: GalleryCategoryId; label: string }[] = [
  { id: "brows", label: "Cejas y Microblading" },
  { id: "centers", label: "Centros y Cabinas" },
  { id: "facials", label: "Faciales y Cosmética" },
  { id: "nails", label: "Manicura y Uñas" },
  { id: "parties", label: "Beauty Parties" },
];

export interface GalleryFilterCriteria {
  query: string;
  category: "all" | GalleryCategoryId;
  onlyFeatured: boolean;
}

export interface GalleryUploadSizes {
  mobile: number;
  tablet: number;
  desktop: number;
}

export interface GalleryDeleteSummary {
  deletedMediaAssets: number;
  deletedFtpFiles: string[];
  ftpErrors: string[];
}

export function getCategoryLabel(category: GalleryCategoryId): string {
  return GALLERY_CATEGORY_OPTIONS.find((option) => option.id === category)?.label ?? category;
}

export function resolvePreviewUrl(url: string, apiBaseUrl: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  const base = stripTrailingSlashes(apiBaseUrl.trim());
  return base ? `${base}${trimmed}` : trimmed;
}

export function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function sortGalleryPhotos(photos: AdminGalleryPhoto[]): AdminGalleryPhoto[] {
  return [...photos].sort((a, b) => a.order - b.order || b.createdAt - a.createdAt);
}

export function deriveTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

export function matchesGalleryFilters(
  photo: AdminGalleryPhoto,
  criteria: GalleryFilterCriteria,
): boolean {
  if (criteria.category !== "all" && photo.category !== criteria.category) return false;
  if (criteria.onlyFeatured && !photo.featured) return false;
  if (!criteria.query) return true;
  return (
    photo.title.es.toLowerCase().includes(criteria.query) ||
    photo.title.en.toLowerCase().includes(criteria.query) ||
    photo.id.toLowerCase().includes(criteria.query)
  );
}

export function formatUploadSuccessMessage(sizes?: GalleryUploadSizes): string {
  const sizeSummary = sizes
    ? ` (mobile ${formatKb(sizes.mobile)} · tablet ${formatKb(sizes.tablet)} · desktop ${formatKb(sizes.desktop)})`
    : "";
  return `Foto subida con 3 resoluciones generadas${sizeSummary}.`;
}

export function formatDeleteSuccessMessage(result: GalleryDeleteSummary): string {
  const details: string[] = [];
  if (result.deletedMediaAssets > 0) {
    details.push(`${result.deletedMediaAssets} archivos DB`);
  }
  if (result.deletedFtpFiles.length > 0) {
    details.push(`${result.deletedFtpFiles.length} archivos FTP`);
  }
  const suffix = details.length > 0 ? ` (${details.join(", ")} eliminados)` : "";
  const warning = result.ftpErrors.length > 0 ? ` · Aviso FTP: ${result.ftpErrors.join("; ")}` : "";
  return `Foto eliminada${suffix}.${warning}`;
}

export function formatGalleryError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
