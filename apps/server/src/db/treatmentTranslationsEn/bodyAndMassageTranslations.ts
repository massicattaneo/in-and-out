import { SHARED_TREATMENT_DESCRIPTIONS, type RawTreatmentEntry } from "./sharedDescriptions.js";

/** English translations for Body Treatments, Massages, Indiba Radiofrequency, and LPG. */
export const BODY_AND_MASSAGE_TRANSLATIONS: Record<string, RawTreatmentEntry> = {
  "TRT-14": {
    type: "Corporales",
    title: "VelaSmooth 30 min + Pressotherapy",
    description: SHARED_TREATMENT_DESCRIPTIONS.vela,
  },
  "TRT-15": {
    type: "Corporales",
    title: "VelaSmooth 45 min + Pressotherapy",
    description: SHARED_TREATMENT_DESCRIPTIONS.vela,
  },
  "TRT-16": {
    type: "Corporales",
    title: "VelaSmooth 60 min + Pressotherapy",
    description: SHARED_TREATMENT_DESCRIPTIONS.vela,
  },
  "TRT-18": {
    type: "Corporales",
    title: "Pressotherapy",
    description:
      "Controlled ascending air compression across legs and glutes using specialized pneumatic boots to stimulate circulation and promote lymphatic drainage.",
  },
  "TRT-19": {
    type: "Corporales",
    title: "C-Lift Carita Body",
    description:
      "Contouring and firming 45-minute body sessions combining targeted microcurrents tailored to your skin's needs.",
  },
  "TRT-20": {
    type: "Corporales",
    title: "Decléor Aromessence Body Ritual",
    description:
      "Full-body exfoliation and massage powered by Decléor botanical skincare to hydrate, nourish, and protect the skin.",
  },
  "TRT-70": {
    type: "Masajes",
    title: "Manual Massage 30 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.massage,
  },
  "TRT-71": {
    type: "Masajes",
    title: "Manual Massage 40 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.massage,
  },
  "TRT-72": {
    type: "Masajes",
    title: "Manual Massage 50 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.massage,
  },
  "TRT-73": {
    type: "Masajes",
    title: "Manual Massage 60 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.massage,
  },
  "TRT-74": {
    type: "Masajes",
    title: "Hot Stone Massage",
    description:
      "Combines traditional massage with heated stones placed along the body to restore energy flow and relieve physical and emotional tension.",
  },
  "TRT-75": {
    type: "Masajes",
    title: "Bamboo Massage",
    description:
      "Combines traditional massage with bamboo canes to deliver sculpting, toning, and draining benefits.",
  },
  "TRT-76": {
    type: "Masajes",
    title: "Lymphatic Drainage Massage",
    description:
      "Gentle, rhythmic massage targeting the circulatory and lymphatic systems to mobilize fluids and promote natural detoxification.",
  },
  "TRT-77": {
    type: "Masajes",
    title: "Matriskin Maderox (Wood Therapy Massage)",
    description:
      "Combines ancient Eastern wood therapy with the Detox Body Miami 4R protocol—active lymphatic drainage and anti-cellulite massage to reduce volume and contour the silhouette.",
  },
  "TRT-86": {
    type: "Radiofrecuencia Indiba",
    title: "Indiba Facial",
    description:
      "INDIBA® Deep Beauty enhances cellular function and boosts quality collagen and elastin production for a firmer, healthier, youthful glow. FACE - NECK - DÉCOLLETÉ.",
  },
  "TRT-87": {
    type: "Radiofrecuencia Indiba",
    title: "Indiba Body — Small Zone",
    description: `${SHARED_TREATMENT_DESCRIPTIONS.indibaBody} ARMS - CHEST - ABDOMEN - GLUTES - OUTER THIGHS or targeted areas.`,
  },
  "TRT-88": {
    type: "Radiofrecuencia Indiba",
    title: "Indiba Body — Large Zone",
    description: `${SHARED_TREATMENT_DESCRIPTIONS.indibaBody} BACK - LEGS - FULL BODY.`,
  },
  "TRT-89": {
    type: "Masajes",
    title: "Manual Massage 15 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.massage,
  },
  "TRT-99": {
    type: "Masajes",
    title: "Matriskin Facial Maderox (Wood Therapy)",
    description:
      "Combines ancient Eastern wood therapy with the Detox Body Miami 4R protocol—lymphatic drainage and sculpting massage to decongest, tone, and refine contours.",
  },
  "TRT-100": {
    type: "Lpg",
    title: "LPG Facial",
    description: SHARED_TREATMENT_DESCRIPTIONS.lpg,
  },
  "TRT-101": {
    type: "Lpg",
    title: "LPG Body",
    description: SHARED_TREATMENT_DESCRIPTIONS.lpg,
  },
  "TRT-114": {
    type: "Corporales",
    title: "BellAction Duo Body 30 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.bellaction,
  },
  "TRT-115": {
    type: "Corporales",
    title: "BellAction Duo Body 45 min",
    description: SHARED_TREATMENT_DESCRIPTIONS.bellaction,
  },
  "TRT-116": {
    type: "Masajes",
    title: "Brazilian Lipo-Drainage Method",
    description:
      "Brazilian body massage technique using gentle, rhythmic movements to stimulate the lymphatic system, reduce fluid retention, boost circulation, and relieve tension.",
  },
  "TRT-117": {
    type: "Radiofrecuencia Indiba",
    title: "Indiba Premium Add-On",
    description: "Optional Indiba Premium upgrade to boost your session results.",
  },
  "TRT-131": {
    type: "Corporales",
    title: "Geisha Ritual Body Protocol",
    description:
      "Sensory Eastern-inspired body ritual combining gentle rice exfoliation and a relaxing full-body massage to leave skin silky-soft and restore inner harmony.",
  },
};
