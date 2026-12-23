import type { TreatmentTranslation } from "@in-and-out/domain";
import { BEAUTY_AND_BROWS_TRANSLATIONS } from "./treatmentTranslationsEn/beautyAndBrowsTranslations.js";
import { BODY_AND_MASSAGE_TRANSLATIONS } from "./treatmentTranslationsEn/bodyAndMassageTranslations.js";
import { FACIAL_AND_SKINCARE_TRANSLATIONS } from "./treatmentTranslationsEn/facialAndSkincareTranslations.js";
import { HAIR_REMOVAL_TRANSLATIONS } from "./treatmentTranslationsEn/hairRemovalTranslations.js";
import type { RawTreatmentEntry } from "./treatmentTranslationsEn/sharedDescriptions.js";

/** English category names keyed by canonical Spanish `treatment.type`. */
export const TREATMENT_TYPE_TRANSLATIONS_EN: Record<string, string> = {
  Faciales: "Facials",
  "Biologique Recherche": "Biologique Recherche",
  Lpg: "LPG",
  "Natura Bisse": "Natura Bissé",
  Beauty: "Beauty",
  Corporales: "Body Treatments",
  Masajes: "Massages",
  "Radiofrecuencia Indiba": "Indiba Radiofrequency",
  "Depilación al Caramelo": "Sugaring Hair Removal",
  "Depilación con Cera": "Waxing",
  "Depilación con Hilo": "Threading",
  Microblading: "Microblading",
  "Beauty Day": "Beauty Day",
  "Depilación Elèctrica": "Electrolysis",
  Nanobrows: "Nanobrows",
};

const RAW_TRANSLATIONS: Record<string, RawTreatmentEntry> = {
  ...FACIAL_AND_SKINCARE_TRANSLATIONS,
  ...BODY_AND_MASSAGE_TRANSLATIONS,
  ...HAIR_REMOVAL_TRANSLATIONS,
  ...BEAUTY_AND_BROWS_TRANSLATIONS,
};

/** Complete English translations dictionary keyed by treatment code (`TRT-*`). */
export const TREATMENT_TRANSLATIONS_EN: Record<string, TreatmentTranslation> = Object.fromEntries(
  Object.entries(RAW_TRANSLATIONS).map(([id, entry]) => [
    id,
    {
      type: TREATMENT_TYPE_TRANSLATIONS_EN[entry.type] ?? entry.type,
      title: entry.title,
      description: entry.description,
    },
  ]),
);
