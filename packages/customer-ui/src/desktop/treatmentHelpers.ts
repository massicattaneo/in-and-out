import type { PublicTreatment } from "@in-and-out/domain";
import type { LocalizedText } from "./i18n";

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
  slug: string;
  count: number;
  promoCount: number;
  image: string;
  specialtyId: TreatmentSpecialtyId;
}

interface SpecialtyDefinition {
  id: TreatmentSpecialtyId;
  title: LocalizedText;
  description: LocalizedText;
  image: string;
  exactTypes: readonly string[];
}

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
  },
  {
    id: "facials",
    title: { es: "Faciales de Autor", en: "Signature Facials" },
    description: {
      es: "Higiene profunda, Biologique Recherche y protocolos Natura Bissé.",
      en: "Deep cleansing, Biologique Recherche, and Natura Bissé rituals.",
    },
    image: "/assets/images/treatment-facial.jpg",
    exactTypes: ["faciales", "natura bisse", "biologique recherche"],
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
  },
];

function normalizeType(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

/** Maps a MongoDB treatment `type` to one of the four editorial specialty pillars. */
export function resolveTreatmentSpecialty(type: string): TreatmentSpecialtyId {
  const normalized = normalizeType(type);
  const direct = SPECIALTY_DEFINITIONS.find((def) => def.exactTypes.includes(normalized));
  if (direct) return direct.id;

  if (
    normalized.includes("hilo") ||
    normalized.includes("cera") ||
    normalized.includes("brow") ||
    normalized.includes("micro") ||
    normalized.includes("depil")
  ) {
    return "threading";
  }
  if (normalized.includes("indiba") || normalized.includes("lpg")) {
    return "indiba";
  }
  if (
    normalized.includes("facial") ||
    normalized.includes("natura") ||
    normalized.includes("biologique")
  ) {
    return "facials";
  }
  return "body";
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

/** Normalizes arbitrary text into a clean URL-safe slug. */
export function slugifyText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Converts a treatment category name into a clean URL-safe slug. */
export function slugifyCategory(value: string): string {
  return slugifyText(value);
}

/** Returns a deterministic, collision-safe SEO slug for a treatment within its catalog. */
export function getTreatmentSlug(
  treatment: Pick<PublicTreatment, "id" | "title" | "type">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type">[] = [],
): string {
  const baseSlug = slugifyText(treatment.title) || slugifyText(treatment.id);
  const categorySlug = slugifyCategory(treatment.type);
  const duplicates = allTreatments.filter(
    (other) =>
      slugifyCategory(other.type) === categorySlug &&
      (slugifyText(other.title) || slugifyText(other.id)) === baseSlug,
  );
  if (duplicates.length > 1) {
    return `${baseSlug}-${slugifyText(treatment.id)}`;
  }
  return baseSlug;
}

/** Returns the canonical SEO path for a treatment detail page. */
export function getTreatmentHref(
  treatment: Pick<PublicTreatment, "id" | "title" | "type">,
  allTreatments: readonly Pick<PublicTreatment, "id" | "title" | "type">[] = [],
): string {
  return `/tratamientos/${slugifyCategory(treatment.type)}/${getTreatmentSlug(treatment, allTreatments)}`;
}

/** Finds a treatment matching category and treatment URL slugs (or legacy ID fallback). */
export function findTreatmentBySlugs(
  treatments: readonly PublicTreatment[],
  categorySlug: string,
  treatmentSlug: string,
): PublicTreatment | undefined {
  const normalizedCategory = categorySlug.trim().toLowerCase();
  const normalizedTreatment = treatmentSlug.trim().toLowerCase();
  if (!normalizedCategory || !normalizedTreatment) return undefined;

  return treatments.find((treatment) => {
    if (slugifyCategory(treatment.type) !== normalizedCategory) return false;
    return (
      getTreatmentSlug(treatment, treatments) === normalizedTreatment ||
      slugifyText(treatment.id) === normalizedTreatment
    );
  });
}

/** Strips legacy HTML markup and entities from treatment descriptions. */
export function formatTreatmentDescription(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns distinct treatment `type` categories sorted by treatment count descending. */
export function getTreatmentTypeTabs(treatments: readonly PublicTreatment[]): TreatmentTypeTab[] {
  const buckets = new Map<string, { count: number; promoCount: number }>();
  for (const treatment of treatments) {
    const entry = buckets.get(treatment.type) ?? { count: 0, promoCount: 0 };
    entry.count += 1;
    if (treatment.promoPrice !== undefined && treatment.promoPrice < treatment.price) {
      entry.promoCount += 1;
    }
    buckets.set(treatment.type, entry);
  }
  return Array.from(buckets.entries())
    .map(([type, info]) => {
      const specialtyId = resolveTreatmentSpecialty(type);
      const image =
        SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId)?.image ??
        "/assets/images/treatment-facial.jpg";
      return {
        type,
        slug: slugifyCategory(type),
        count: info.count,
        promoCount: info.promoCount,
        image,
        specialtyId,
      };
    })
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/** Finds the category tab metadata matching a URL slug, if any. */
export function findCategoryBySlug(
  treatments: readonly PublicTreatment[],
  slug: string,
): TreatmentTypeTab | undefined {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return undefined;
  return getTreatmentTypeTabs(treatments).find((tab) => tab.slug === normalizedSlug);
}

/** Resolves the primary category URL slug for a given editorial specialty pillar. */
export function getPrimaryCategorySlugForSpecialty(
  treatments: readonly PublicTreatment[],
  specialtyId: TreatmentSpecialtyId,
): string | undefined {
  const tabs = getTreatmentTypeTabs(treatments);
  return tabs.find((tab) => tab.specialtyId === specialtyId)?.slug;
}

/** Returns a safe image URL for a treatment, falling back to local editorial photography. */
export function resolveTreatmentImage(treatment: Pick<PublicTreatment, "photo" | "type">): string {
  const photo = treatment.photo.trim();
  if (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("/assets/")) {
    return photo;
  }
  const specialtyId = resolveTreatmentSpecialty(treatment.type);
  return (
    SPECIALTY_DEFINITIONS.find((def) => def.id === specialtyId)?.image ??
    "/assets/images/treatment-facial.jpg"
  );
}

/** Formats Euro price cleanly without trailing `.00` for whole numbers. */
export function formatEuroPrice(price: number): string {
  return Number.isInteger(price) ? `${price} €` : `${price.toFixed(2)} €`;
}
