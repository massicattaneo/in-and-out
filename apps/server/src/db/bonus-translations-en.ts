import type { BonusTranslation } from "@in-and-out/domain";

const DESC = {
  velaPrefix:
    "combining bipolar radiofrequency, infrared energy, vacuum suction, and massage to firm the skin, reduce cellulite, break down fat nodules, and improve texture.",
  manicurePedicure:
    "Beautifies the hands and feet through nail trimming, filing, hydration, and polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  maderox:
    "Combines ancient Eastern wood therapy with the Detox Body Miami 4R protocol—active lymphatic drainage and anti-cellulite massage to reduce volume and contour the silhouette.",
  indibaBody:
    "INDIBA® Deep Beauty body sessions raising internal tissue temperature to support fat reduction, body contouring, and skin firming while helping prevent new fat accumulation.",
  bellactionPrefix:
    "BellAction DUO sessions—a physio-active massage system for face and body reaching deep muscle and adipose tissue with targeted vibration to smooth stubborn cellulite and firm skin.",
} as const;

/** Complete English translations dictionary keyed by bonus card code (`TAR-*`). */
export const BONUS_TRANSLATIONS_EN: Record<string, BonusTranslation> = {
  "TAR-1": {
    title: "Gift Card",
    description:
      "Want to gift a beauty treatment or book a Beauty Party? This gift card lets you do both.",
  },
  "TAR-2": {
    title: "Eyebrow & Upper Lip Threading (5+5 sessions)",
    description: "Pack of five eyebrow threading sessions and five upper lip threading sessions.",
  },
  "TAR-3": {
    title: "24K Gold Jewel Treatment (4 sessions)",
    description:
      "Pack of four sessions based on applying 24-karat gold leaf to deliver deep hydration, radiance, and anti-aging benefits.",
  },
  "TAR-4": {
    title: "C-Lift Carita Facial (4 sessions)",
    description:
      "Pack of four sessions using Carita technology for instant flash rejuvenation, firmness, and radiance from the very first session—while helping correct dehydration and balance oily or sensitive skin.",
  },
  "TAR-5": {
    title: "Decléor Lift Experience (4 sessions)",
    description:
      "Pack of four aromatherapy facial sessions combining essential oils to replenish nutrients and strengthen the epidermis against external aggressors.",
  },
  "TAR-6": {
    title: "Biologique VIP O2 (4 sessions)",
    description:
      "Pack of four regenerating sessions that help the skin breathe and renew itself—stimulating tissue, evening tone, hydrating, and calming.",
  },
  "TAR-7": {
    title: "Vitamin C by Natura Bissé (5 sessions)",
    description:
      "Pack of five antioxidant sessions powered by vitamin C to neutralize free radicals responsible for premature aging across the face, neck, and décolleté.",
  },
  "TAR-8": {
    title: "Carita Hydroexpress (5 sessions)",
    description:
      "Pack of five express sessions using silver-fiber gloves to erase signs of fatigue and immediately firm the face.",
  },
  "TAR-9": {
    title: "Eye Contour Treatment (5 sessions)",
    description:
      "Pack of five targeted sessions for the eye area combining microcurrents and clinical skincare to soften expression lines and under-eye bags.",
  },
  "TAR-10": {
    title: "Diamond-Tip Microdermabrasion (5 sessions)",
    description:
      "Pack of five sessions that exfoliate the skin's surface layer to remove impurities and dead cells accumulated over time.",
  },
  "TAR-12": {
    title: "VelaSmooth 30 min + Pressotherapy (10 sessions)",
    description: `Pack of ten 30-minute sessions ${DESC.velaPrefix}`,
  },
  "TAR-13": {
    title: "VelaSmooth 45 min + Pressotherapy (10 sessions)",
    description: `Pack of ten 45-minute sessions ${DESC.velaPrefix}`,
  },
  "TAR-14": {
    title: "VelaSmooth 60 min + Pressotherapy (10 sessions)",
    description: `Pack of ten 60-minute sessions ${DESC.velaPrefix}`,
  },
  "TAR-15": {
    title: "Pressotherapy (10 sessions)",
    description:
      "Pack of ten sessions delivering deep pneumatic compression to stimulate circulation and promote lymphatic drainage.",
  },
  "TAR-16": {
    title: "Decléor Aromessence Body Ritual",
    description:
      "Full-body exfoliation and massage powered by Decléor botanical skincare to hydrate, nourish, and protect the skin.",
  },
  "TAR-17": {
    title: "Manicure & Pedicure",
    description: DESC.manicurePedicure,
  },
  "TAR-18": {
    title: "In&Out Gel Manicure & Pedicure",
    description: DESC.manicurePedicure,
  },
  "TAR-19": {
    title: "Self-Makeup Lesson",
    description:
      "Enjoy a relaxing beauty session learning tailored makeup techniques to highlight your features naturally and effortlessly.",
  },
  "TAR-20": {
    title: "Manual Massage",
    description:
      "Session combining varied manual techniques, pressures, and intensities on targeted areas of the body for therapeutic, sports, or aesthetic benefits.",
  },
  "TAR-21": {
    title: "Hot Stone Massage",
    description:
      "Session combining traditional massage with heated stones placed along the body to restore energy flow and relieve physical and emotional tension.",
  },
  "TAR-22": {
    title: "Bamboo Massage",
    description:
      "Session combining traditional massage with bamboo canes to deliver sculpting, toning, and draining benefits.",
  },
  "TAR-23": {
    title: "Lymphatic Drainage Massage",
    description:
      "Gentle, rhythmic massage targeting the circulatory and lymphatic systems to mobilize fluids and promote natural detoxification.",
  },
  "TAR-24": {
    title: "Carita Deep Facial Cleansing Promo",
    description:
      "Essential foundational skincare treatment that deeply cleanses and hydrates with luxury Carita formulas to restore healthy radiance.",
  },
  "TAR-25": {
    title: "Eyebrow Threading (5 sessions)",
    description: "Pack of five eyebrow threading sessions.",
  },
  "TAR-26": {
    title: "Upper Lip Threading (10 sessions)",
    description: "Pack of ten upper lip threading sessions.",
  },
  "TAR-27": {
    title: "In&Out Gel Manicure (10 sessions)",
    description:
      "Pack of ten sessions beautifying the hands through nail trimming, filing, hydration, and gel polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  },
  "TAR-28": {
    title: "Eyebrow Threading (10 sessions)",
    description: "Pack of ten eyebrow threading sessions.",
  },
  "TAR-30": {
    title: "Diamond-Tip Microdermabrasion + Manicure",
    description:
      "Diamond-tip microdermabrasion session to exfoliate impurities and dead cells, paired with a classic manicure.",
  },
  "TAR-31": {
    title: "Carita Hydroexpress (1 session)",
    description:
      "Express Carita session using silver-fiber gloves to erase signs of fatigue and immediately firm the face.",
  },
  "TAR-32": {
    title: "Gel Manicure & Pedicure",
    description:
      "Long-lasting gel polish benefits: 3 to 4 weeks of wear while protecting the natural nail.",
  },
  "TAR-33": {
    title: "Matriskin Maderox Wood Therapy (10 sessions)",
    description: `Pack of ten sessions: ${DESC.maderox}`,
  },
  "TAR-34": {
    title: "Matriskin Maderox Wood Therapy (1 session)",
    description: DESC.maderox,
  },
  "TAR-35": {
    title: "Micro-Puncture LAB by Biologique Recherche (3 sessions)",
    description:
      "Pack of three sessions stimulating natural epidermal regeneration at a painless 0.25 mm depth to boost collagen, elastin, and hyaluronic acid synthesis for denser, revitalized skin.",
  },
  "TAR-36": {
    title: "Premium Gift Card",
    description:
      "Gift an exclusive Carita Paris ritual, a manicure and pedicure with Fedua or OPI polish, our signature organic cotton threading for brows and upper lip, and your choice of brow or lash tint.",
  },
  "TAR-37": {
    title: "Indiba Facial Radiofrequency (10 sessions)",
    description:
      "Pack of ten INDIBA® Deep Beauty facial sessions enhancing cellular function and boosting quality collagen and elastin production for a firmer, healthier, youthful glow.",
  },
  "TAR-38": {
    title: "Indiba Body — Small Zone (10 sessions)",
    description: `Pack of ten ${DESC.indibaBody}`,
  },
  "TAR-39": {
    title: "Indiba Body — Medium Zone (10 sessions)",
    description: `Pack of ten ${DESC.indibaBody}`,
  },
  "TAR-40": {
    title: "BB-Glow (5 sessions)",
    description:
      "Pack of five non-invasive collagen-induction microneedling sessions delivering a serum with hyaluronic acid, peptides, botanical extracts, 24K gold, and vitamin B3 followed by a tinted ampoule for immediate semi-permanent radiance.",
  },
  "TAR-41": {
    title: "Full Face Threading — Excludes Brows & Lip (5 sessions)",
    description: "Pack of five full-face threading sessions (excludes eyebrows and upper lip).",
  },
  "TAR-42": {
    title: "Remodeling Face by Biologique Recherche (4 sessions)",
    description:
      "Pack of four Biologique Recherche Remodeling Face sessions for a sculpted, lifting facial effect.",
  },
  "TAR-43": {
    title: "LPG Facial (10 sessions)",
    description:
      "Pack of 10 LPG Facial sessions (plus €30 reusable treatment mesh NOT INCLUDED in the price).",
  },
  "TAR-44": {
    title: "LPG Body (10 sessions)",
    description:
      "Pack of 10 LPG Body sessions (plus €30 reusable bodysuit NOT INCLUDED in the price).",
  },
  "TAR-45": {
    title: "Eyebrow Tint (10 sessions)",
    description: "Pack of 10 eyebrow tinting sessions for fuller, more defined brows.",
  },
  "TAR-46": {
    title: "Eyebrow Tint (5 sessions)",
    description: "Pack of 5 eyebrow tinting sessions for fuller, more defined brows.",
  },
  "TAR-47": {
    title: "Stabilizing Facial by Natura Bissé",
    description:
      "Designed to balance and harmonize combination or blemish-prone skin—cleansing, purifying, hydrating, and controlling excess shine for a fresh, matte, blemish-free complexion.",
  },
  "TAR-48": {
    title: "BellAction Duo Body 45 min (10 sessions)",
    description: `Pack of ten 45-minute ${DESC.bellactionPrefix}`,
  },
  "TAR-49": {
    title: "BellAction Duo Body 30 min (10 sessions)",
    description: `Pack of ten 30-minute ${DESC.bellactionPrefix}`,
  },
  "TAR-50": {
    title: "Facial Yoga",
    description:
      "This pack includes 5 Facial Yoga sessions: a holistic wellness facial combining targeted exercises, massage, and relaxation techniques to tone facial muscles, boost circulation, relieve tension, and promote a radiant, youthful appearance.",
  },
  "TAR-51": {
    title: "HydraFacial Aquapure",
    description:
      "Enjoy this pack of 5 HydraFacial Aquapure sessions. Aquapure is an advanced multifunction facial combining deep pore suction, gentle impurity extraction, peeling, and intensive nutrient serum infusion for instant hydration and radiance with zero downtime.",
  },
  "TAR-52": {
    title: 'Japanese "Kobido" Lifting Facial Ritual',
    description:
      "A 10-session plan to revitalize your skin with the ancient Kobido technique. Combining facial massage and acupressure, it stimulates circulation, softens wrinkles, and activates natural collagen for a firmer, brighter, relaxed complexion.",
  },
  "TAR-53": {
    title: 'Complete Japanese "Kobido" Lifting Ritual',
    description:
      "A 10-session complete Kobido ritual combining manual lifting massage, acupressure, exfoliation, and a nourishing mask to boost circulation, stimulate collagen, and deliver lasting firmness and radiance.",
  },
};
