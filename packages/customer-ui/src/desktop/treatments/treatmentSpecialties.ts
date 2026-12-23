import { stripTrailingSlashes, type PublicTreatment } from "@in-and-out/domain";
import { slugifyCatalogText } from "@in-and-out/domain/catalogPaths";
import type { Locale, LocalizedText } from "../i18n";

export type TreatmentSpecialtyId = "threading" | "indiba" | "facials" | "body";

export interface TreatmentSpecialtySummary {
  id: TreatmentSpecialtyId;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  types: string[];
  count: number;
  promoCount: number;
}

export interface TreatmentTypeTab {
  type: string;
  displayType: string;
  slug: string;
  esSlug: string;
  enSlug: string;
  count: number;
  promoCount: number;
  image: string;
  fallbackImage: string;
  specialtyId: TreatmentSpecialtyId;
}

interface SpecialtyDefinition {
  id: TreatmentSpecialtyId;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  exactTypes: readonly string[];
  fallbackKeywords: readonly string[];
}

interface CategoryBucket {
  count: number;
  promoCount: number;
  enType?: string;
  photo?: string;
}

const DEFAULT_TREATMENT_IMAGE = "/assets/images/treatment-facial.jpg";

const SPECIALTY_DEFINITIONS: readonly SpecialtyDefinition[] = [
  {
    id: "threading",
    title: { es: "Depilación con Hilo & Mirada", en: "Threading, Brows & Hair Removal" },
    description: {
      es: "Precisión milimétrica con hilo, nanobrows, microblading y depilación suave.",
      en: "Millimetric threading, nanobrows, microblading, and gentle hair removal.",
    },
    image: "/assets/images/treatment-threading.jpg",
    exactTypes: [
      "depilacion con hilo",
      "depilacion con cera",
      "depilacion electrica",
      "nanobrows",
      "microblading",
    ],
    fallbackKeywords: ["hilo", "cera", "brow", "micro", "depil"],
  },
  {
    id: "indiba",
    title: { es: "Indiba & Aparatología", en: "Indiba & Advanced Tech" },
    description: {
      es: "Radiofrecuencia regenerativa Indiba y LPG para firmeza y remodelación.",
      en: "Pro-ionic Indiba radiofrequency and LPG for firming and body sculpting.",
    },
    image: "/assets/images/treatment-indiba.jpg",
    exactTypes: ["radiofrecuencia indiba", "lpg"],
    fallbackKeywords: ["indiba", "lpg"],
  },
  {
    id: "facials",
    title: { es: "Faciales de Autor", en: "Signature Facials" },
    description: {
      es: "Higiene profunda, Biologique Recherche y protocolos Natura Bissé.",
      en: "Deep cleansing, Biologique Recherche, and Natura Bissé rituals.",
    },
    image: DEFAULT_TREATMENT_IMAGE,
    exactTypes: ["faciales", "natura bisse", "biologique recherche"],
    fallbackKeywords: ["facial", "natura", "biologique"],
  },
  {
    id: "body",
    title: { es: "Corporales, Masajes & Beauty", en: "Body, Massage & Beauty" },
    description: {
      es: "Masajes relajantes, tratamientos corporales, belleza y rituales Beauty Day.",
      en: "Relaxing massages, body rituals, beauty treatments, and Beauty Day packs.",
    },
    image: "/assets/images/treatment-body.jpg",
    exactTypes: ["corporales", "masajes", "beauty", "beauty day"],
    fallbackKeywords: [],
  },
];

function normalizeType(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

function isDirectImageUrl(photo: string): boolean {
  return (
    photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("/assets/")
  );
}

function isApiMediaPath(photo: string): boolean {
  return (
    photo.startsWith("/google/drive/") ||
    photo.startsWith("/uploads/") ||
    photo.startsWith("/wp-uploads/")
  );
}

/** Maps a MongoDB treatment `type` to one of the four editorial specialty pillars. */
export function resolveTreatmentSpecialty(type: string): TreatmentSpecialtyId {
  const normalized = normalizeType(type);
  const direct = SPECIALTY_DEFINITIONS.find((def) => def.exactTypes.includes(normalized));
  if (direct) return direct.id;

  const keywordMatch = SPECIALTY_DEFINITIONS.find((def) =>
    def.fallbackKeywords.some((keyword) => normalized.includes(keyword)),
  );
  return keywordMatch?.id ?? "body";
}

/** Builds the four specialty cards with live counts derived from database treatments. */
export function buildTreatmentSpecialties(
  treatments: readonly PublicTreatment[],
): TreatmentSpecialtySummary[] {
  const grouped = new Map<
    TreatmentSpecialtyId,
    { count: number; promoCount: number; types: Set<string> }
  >();

  for (const def of SPECIALTY_DEFINITIONS) {
    grouped.set(def.id, { count: 0, promoCount: 0, types: new Set() });
  }

  for (const treatment of treatments) {
    const specialtyId = resolveTreatmentSpecialty(treatment.type);
    const bucket = grouped.get(specialtyId);
    if (!bucket) continue;
    bucket.count += 1;
    if (treatment.promoPrice !== undefined && treatment.promoPrice < treatment.price) {
      bucket.promoCount += 1;
    }
    bucket.types.add(treatment.type);
  }

  return SPECIALTY_DEFINITIONS.map((def) => {
    const bucket = grouped.get(def.id);
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      image: def.image,
      types: Array.from(bucket?.types ?? []),
      count: bucket?.count ?? 0,
      promoCount: bucket?.promoCount ?? 0,
    };
  });
}

/** Returns the local editorial fallback image for a treatment category `type`. */
export function getTreatmentFallbackImage(type: string): string {
  const specialtyId = resolveTreatmentSpecialty(type);
  return (
    SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId)?.image ?? DEFAULT_TREATMENT_IMAGE
  );
}

/** Returns a safe image URL for a treatment (supporting DB `/uploads/` and `/google/drive/` paths) with editorial fallback. */
export function resolveTreatmentImage(
  treatment: Pick<PublicTreatment, "photo" | "type">,
  apiBaseUrl?: string,
): string {
  const photo = treatment.photo.trim();
  if (photo && isDirectImageUrl(photo)) {
    return photo;
  }
  if (photo && isApiMediaPath(photo)) {
    const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
    return base ? `${base}${photo}` : photo;
  }
  return getTreatmentFallbackImage(treatment.type);
}

function accumulateCategoryBuckets(
  treatments: readonly PublicTreatment[],
): Map<string, CategoryBucket> {
  const buckets = new Map<string, CategoryBucket>();
  for (const treatment of treatments) {
    const entry = buckets.get(treatment.type) ?? {
      count: 0,
      promoCount: 0,
      enType: treatment.translations?.en.type,
    };
    entry.count += 1;
    if (!entry.enType && treatment.translations?.en.type) {
      entry.enType = treatment.translations.en.type;
    }
    const candidatePhoto = treatment.photo.trim();
    if (!entry.photo && candidatePhoto) {
      entry.photo = candidatePhoto;
    }
    if (treatment.promoPrice !== undefined && treatment.promoPrice < treatment.price) {
      entry.promoCount += 1;
    }
    buckets.set(treatment.type, entry);
  }
  return buckets;
}

function buildTreatmentTypeTab(
  type: string,
  bucket: CategoryBucket,
  locale: Locale,
  apiBaseUrl?: string,
): TreatmentTypeTab {
  const specialtyId = resolveTreatmentSpecialty(type);
  const fallbackImage = getTreatmentFallbackImage(type);
  const image = bucket.photo
    ? resolveTreatmentImage({ photo: bucket.photo, type }, apiBaseUrl)
    : fallbackImage;
  const esSlug = slugifyCatalogText(type);
  const enSlug = slugifyCatalogText(bucket.enType ?? type);
  return {
    type,
    displayType: locale === "en" && bucket.enType ? bucket.enType : type,
    slug: locale === "en" ? enSlug : esSlug,
    esSlug,
    enSlug,
    count: bucket.count,
    promoCount: bucket.promoCount,
    image,
    fallbackImage,
    specialtyId,
  };
}

/** Returns distinct treatment `type` categories sorted by treatment count descending. */
export function getTreatmentTypeTabs(
  treatments: readonly PublicTreatment[],
  locale: Locale = "es",
  apiBaseUrl?: string,
): TreatmentTypeTab[] {
  const buckets = accumulateCategoryBuckets(treatments);
  return Array.from(buckets.entries())
    .map(([type, bucket]) => buildTreatmentTypeTab(type, bucket, locale, apiBaseUrl))
    .sort((a, b) => b.count - a.count || a.displayType.localeCompare(b.displayType));
}

/** Finds the category tab metadata matching a URL slug in either locale. */
export function findCategoryBySlug(
  treatments: readonly PublicTreatment[],
  slug: string,
  locale: Locale = "es",
): TreatmentTypeTab | undefined {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return undefined;
  return getTreatmentTypeTabs(treatments, locale).find(
    (tab) =>
      tab.slug === normalizedSlug || tab.esSlug === normalizedSlug || tab.enSlug === normalizedSlug,
  );
}

/** Resolves the primary category URL slug for a given editorial specialty pillar. */
export function getPrimaryCategorySlugForSpecialty(
  treatments: readonly PublicTreatment[],
  specialtyId: TreatmentSpecialtyId,
  locale: Locale = "es",
): string | undefined {
  const tabs = getTreatmentTypeTabs(treatments, locale);
  const definition = SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId);
  if (definition) {
    for (const exactType of definition.exactTypes) {
      const match = tabs.find((tab) => normalizeType(tab.type) === exactType);
      if (match) return match.slug;
    }
  }
  return tabs.find((tab) => tab.specialtyId === specialtyId)?.slug;
}
