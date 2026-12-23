import { SHARED_TREATMENT_DESCRIPTIONS, type RawTreatmentEntry } from "./sharedDescriptions.js";

/** English translations for Sugaring, Waxing, Threading, and Electrolysis hair removal. */
export const HAIR_REMOVAL_TRANSLATIONS: Record<string, RawTreatmentEntry> = {
  "TRT-21": {
    type: "Depilación al Caramelo",
    title: "Half Legs",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-22": {
    type: "Depilación al Caramelo",
    title: "Full Legs",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-23": {
    type: "Depilación al Caramelo",
    title: "Bikini Line",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaringWomen,
  },
  "TRT-24": {
    type: "Depilación al Caramelo",
    title: "Brazilian Bikini",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaringWomen,
  },
  "TRT-25": {
    type: "Depilación al Caramelo",
    title: "Hollywood Bikini",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaringWomen,
  },
  "TRT-26": {
    type: "Depilación al Caramelo",
    title: "Underarms",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-27": {
    type: "Depilación al Caramelo",
    title: "Half Arms",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-28": {
    type: "Depilación al Caramelo",
    title: "Full Arms",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-29": {
    type: "Depilación al Caramelo",
    title: "Back",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-30": {
    type: "Depilación al Caramelo",
    title: "Shoulders",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-31": {
    type: "Depilación al Caramelo",
    title: "Abdomen",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-32": {
    type: "Depilación al Caramelo",
    title: "Chest",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-33": {
    type: "Depilación al Caramelo",
    title: "Glutes",
    description: SHARED_TREATMENT_DESCRIPTIONS.sugaring,
  },
  "TRT-34": {
    type: "Depilación con Cera",
    title: "Half Legs",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-35": {
    type: "Depilación con Cera",
    title: "Full Legs",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-36": {
    type: "Depilación con Cera",
    title: "Bikini Line",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxingWomen,
  },
  "TRT-37": {
    type: "Depilación con Cera",
    title: "Brazilian Bikini",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxingWomen,
  },
  "TRT-38": {
    type: "Depilación con Cera",
    title: "Hollywood Bikini",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxingWomen,
  },
  "TRT-39": {
    type: "Depilación con Cera",
    title: "Underarms",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-40": {
    type: "Depilación con Cera",
    title: "Half Arms",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-41": {
    type: "Depilación con Cera",
    title: "Full Arms",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-42": {
    type: "Depilación con Cera",
    title: "Back",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-43": {
    type: "Depilación con Cera",
    title: "Shoulders",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-44": {
    type: "Depilación con Cera",
    title: "Abdomen",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-45": {
    type: "Depilación con Cera",
    title: "Chest",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-46": {
    type: "Depilación con Cera",
    title: "Glutes",
    description: SHARED_TREATMENT_DESCRIPTIONS.waxing,
  },
  "TRT-47": {
    type: "Depilación con Hilo",
    title: "Eyebrow Shaping & Threading",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-48": {
    type: "Depilación con Hilo",
    title: "Upper Lip",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-49": {
    type: "Depilación con Hilo",
    title: "Chin",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-50": {
    type: "Depilación con Hilo",
    title: "Neck",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-51": {
    type: "Depilación con Hilo",
    title: "Cheeks",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-52": {
    type: "Depilación con Hilo",
    title: "Sideburns",
    description: SHARED_TREATMENT_DESCRIPTIONS.threading,
  },
  "TRT-53": {
    type: "Depilación con Hilo",
    title: "Full Face",
    description: `${SHARED_TREATMENT_DESCRIPTIONS.threading} Full face threading excludes eyebrows and upper lip.`,
  },
  "TRT-82": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 5 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.electrolysis,
  },
  "TRT-83": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 10 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.electrolysis,
  },
  "TRT-84": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 15 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.electrolysis,
  },
  "TRT-85": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 20 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.electrolysis,
  },
};
