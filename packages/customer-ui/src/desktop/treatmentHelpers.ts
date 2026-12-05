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
  count: number;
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

/** Returns distinct treatment `type` categories sorted by treatment count descending. */
export function getTreatmentTypeTabs(treatments: readonly PublicTreatment[]): TreatmentTypeTab[] {
  const counts = new Map<string, number>();
  for (const treatment of treatments) {
    counts.set(treatment.type, (counts.get(treatment.type) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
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
