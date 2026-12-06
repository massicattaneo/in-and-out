import type { TreatmentTranslation } from "@in-and-out/domain";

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

const DESC = {
  sugaring:
    'Known as "sugaring", sugar paste hair removal is a natural, gentle technique that avoids pain and irritation thanks to its natural ingredients while exfoliating, toning, and hydrating the skin.',
  sugaringWomen:
    'Known as "sugaring", sugar paste hair removal is a natural, gentle technique that avoids pain and irritation thanks to its natural ingredients while exfoliating, toning, and hydrating the skin. *WOMEN-ONLY SERVICE.',
  waxing:
    "Gentle and delicate hair removal technique using warm, low-melting-point natural wax.",
  waxingWomen:
    "Gentle and delicate hair removal technique using warm, low-melting-point natural wax. *WOMEN-ONLY SERVICE.",
  threading:
    "In&Out, Málaga's pioneering eyebrow threading studio. An ancient hair-removal technique that removes facial hair from the root using only a cotton thread.",
  manicure:
    "Beautifies the hands through nail trimming, filing, hydration, and polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  pedicure:
    "Beautifies the feet through exfoliation, nail trimming, filing, hydration, and polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  makeup:
    "Enhances and highlights your facial features with tailored techniques and luxury cosmetics from Too Faced, Urban Decay, Benefit, Becca, and NARS.",
  microblading:
    "Performed by certified PhiBrows specialists, enhancing your gaze with delicate hair-by-hair micro-strokes in the upper epidermis for a natural, lasting finish.",
  massage:
    "Combines varied manual techniques, pressures, and intensities on targeted areas of the body for therapeutic, sports, or aesthetic benefits.",
  electrolysis:
    "Introduces an ultra-fine probe to reach the hair follicle and apply a gentle current that destroys the hair root hair by hair across a tailored series of sessions.",
  nanobrows:
    "Nanobrows (nanoblading) is a semi-permanent eyebrow treatment using an ultra-fine needle for minimal skin stress and a softer, natural-looking finish that fades gradually.",
  lpg: "Promotes natural, healthy, and lasting beauty—a safe, non-invasive, side-effect-free approach to visibly soften the signs of aging.",
  hygieneInOut:
    "An essential foundational skincare treatment that deeply cleanses and hydrates the skin, restoring healthy radiance.",
  kobido:
    "Traditional Japanese Kobido lifting facial combining facial massage and acupressure along energy meridians to soften wrinkles, refine skin texture, boost circulation, and stimulate collagen.",
  bellaction:
    "BellAction DUO is a physio-active massage system for face and body reaching deep muscle and adipose tissue with targeted vibration to smooth stubborn cellulite and firm skin.",
  vela: "Combines bipolar radiofrequency, infrared energy, vacuum suction, and massage to firm the skin, reduce cellulite, break down fat nodules, and improve texture.",
  indibaBody:
    "INDIBA® Deep Beauty raises internal tissue temperature to support fat reduction, body contouring, and skin firming while helping prevent new fat accumulation.",
} as const;

interface RawTreatmentEntry {
  type: string;
  title: string;
  description: string;
}

const RAW_TRANSLATIONS: Record<string, RawTreatmentEntry> = {
  "TRT-1": {
    type: "Faciales",
    title: "24K Gold & Rose Quartz Treatment",
    description:
      "Treatment based on applying 24-karat gold leaf to deliver deep hydration, radiance, and anti-aging benefits.",
  },
  "TRT-2": {
    type: "Faciales",
    title: "C-Lift Carita Facial",
    description:
      "Luxury Carita Paris protocol combining pulsed galvanic and bidirectional currents, ultrasound, and LED therapy to lift facial contours, smooth wrinkles, boost hydration, and deliver instant radiance.",
  },
  "TRT-3": {
    type: "Faciales",
    title: "Decléor Lift Experience",
    description:
      "Aromatherapy facial combining essential oils to replenish nutrients and strengthen the epidermis against external aggressors.",
  },
  "TRT-4": {
    type: "Biologique Recherche",
    title: "Biologique VIP O2 by Biologique Recherche",
    description:
      "Regenerating treatment that helps skin breathe and renew itself—stimulating tissue, evening tone, hydrating, and calming.",
  },
  "TRT-5": {
    type: "Natura Bisse",
    title: "Vitamin C by Natura Bissé",
    description:
      "A relaxing citrus aromatherapy ritual powered by antioxidant vitamin C to repair stressed skin, restore firmness and hydration, and reveal a radiant complexion.",
  },
  "TRT-6": {
    type: "Faciales",
    title: "Carita Hydroexpress",
    description:
      "Express treatment using silver-fiber gloves to erase signs of fatigue and immediately firm the face.",
  },
  "TRT-7": {
    type: "Faciales",
    title: "Eye Contour Treatment",
    description:
      "Targeted treatment for the eye area combining INDIBA technology and clinical skincare to soften expression lines and under-eye bags.",
  },
  "TRT-8": {
    type: "Faciales",
    title: "Myo-Active Kobido Sculpting",
    description:
      "Specialized sculpting massage techniques designed to activate and tone facial muscles while firming supporting skin tissues.",
  },
  "TRT-9": {
    type: "Faciales",
    title: "Diamond-Tip Microdermabrasion",
    description:
      "Exfoliates the skin's surface layer to remove impurities and dead cells, leaving skin cleaner, brighter, and better oxygenated while encouraging cell renewal.",
  },
  "TRT-10": {
    type: "Biologique Recherche",
    title: "Biologique Recherche Deep Facial Cleansing",
    description:
      "Essential foundational skincare treatment that deeply cleanses and hydrates with Biologique Recherche formulas to restore natural luminosity and healthy skin.",
  },
  "TRT-11": {
    type: "Faciales",
    title: "In&Out Signature Facial Cleansing",
    description: DESC.hygieneInOut,
  },
  "TRT-12": {
    type: "Faciales",
    title: "Facial Radiofrequency",
    description:
      "Treatment targeting skin laxity by stimulating collagen and elastin fiber production.",
  },
  "TRT-13": {
    type: "Faciales",
    title: "Aurabsolu Nap Ritual",
    description:
      "Aromatherapy ritual centered on jasmine extracts to restore luminosity and deep hydration to the skin.",
  },
  "TRT-14": {
    type: "Corporales",
    title: "VelaSmooth 30 min + Pressotherapy",
    description: DESC.vela,
  },
  "TRT-15": {
    type: "Corporales",
    title: "VelaSmooth 45 min + Pressotherapy",
    description: DESC.vela,
  },
  "TRT-16": {
    type: "Corporales",
    title: "VelaSmooth 60 min + Pressotherapy",
    description: DESC.vela,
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
  "TRT-21": {
    type: "Depilación al Caramelo",
    title: "Half Legs",
    description: DESC.sugaring,
  },
  "TRT-22": {
    type: "Depilación al Caramelo",
    title: "Full Legs",
    description: DESC.sugaring,
  },
  "TRT-23": {
    type: "Depilación al Caramelo",
    title: "Bikini Line",
    description: DESC.sugaringWomen,
  },
  "TRT-24": {
    type: "Depilación al Caramelo",
    title: "Brazilian Bikini",
    description: DESC.sugaringWomen,
  },
  "TRT-25": {
    type: "Depilación al Caramelo",
    title: "Hollywood Bikini",
    description: DESC.sugaringWomen,
  },
  "TRT-26": {
    type: "Depilación al Caramelo",
    title: "Underarms",
    description: DESC.sugaring,
  },
  "TRT-27": {
    type: "Depilación al Caramelo",
    title: "Half Arms",
    description: DESC.sugaring,
  },
  "TRT-28": {
    type: "Depilación al Caramelo",
    title: "Full Arms",
    description: DESC.sugaring,
  },
  "TRT-29": {
    type: "Depilación al Caramelo",
    title: "Back",
    description: DESC.sugaring,
  },
  "TRT-30": {
    type: "Depilación al Caramelo",
    title: "Shoulders",
    description: DESC.sugaring,
  },
  "TRT-31": {
    type: "Depilación al Caramelo",
    title: "Abdomen",
    description: DESC.sugaring,
  },
  "TRT-32": {
    type: "Depilación al Caramelo",
    title: "Chest",
    description: DESC.sugaring,
  },
  "TRT-33": {
    type: "Depilación al Caramelo",
    title: "Glutes",
    description: DESC.sugaring,
  },
  "TRT-34": {
    type: "Depilación con Cera",
    title: "Half Legs",
    description: DESC.waxing,
  },
  "TRT-35": {
    type: "Depilación con Cera",
    title: "Full Legs",
    description: DESC.waxing,
  },
  "TRT-36": {
    type: "Depilación con Cera",
    title: "Bikini Line",
    description: DESC.waxingWomen,
  },
  "TRT-37": {
    type: "Depilación con Cera",
    title: "Brazilian Bikini",
    description: DESC.waxingWomen,
  },
  "TRT-38": {
    type: "Depilación con Cera",
    title: "Hollywood Bikini",
    description: DESC.waxingWomen,
  },
  "TRT-39": {
    type: "Depilación con Cera",
    title: "Underarms",
    description: DESC.waxing,
  },
  "TRT-40": {
    type: "Depilación con Cera",
    title: "Half Arms",
    description: DESC.waxing,
  },
  "TRT-41": {
    type: "Depilación con Cera",
    title: "Full Arms",
    description: DESC.waxing,
  },
  "TRT-42": {
    type: "Depilación con Cera",
    title: "Back",
    description: DESC.waxing,
  },
  "TRT-43": {
    type: "Depilación con Cera",
    title: "Shoulders",
    description: DESC.waxing,
  },
  "TRT-44": {
    type: "Depilación con Cera",
    title: "Abdomen",
    description: DESC.waxing,
  },
  "TRT-45": {
    type: "Depilación con Cera",
    title: "Chest",
    description: DESC.waxing,
  },
  "TRT-46": {
    type: "Depilación con Cera",
    title: "Glutes",
    description: DESC.waxing,
  },
  "TRT-47": {
    type: "Depilación con Hilo",
    title: "Eyebrow Shaping & Threading",
    description: DESC.threading,
  },
  "TRT-48": {
    type: "Depilación con Hilo",
    title: "Upper Lip",
    description: DESC.threading,
  },
  "TRT-49": {
    type: "Depilación con Hilo",
    title: "Chin",
    description: DESC.threading,
  },
  "TRT-50": {
    type: "Depilación con Hilo",
    title: "Neck",
    description: DESC.threading,
  },
  "TRT-51": {
    type: "Depilación con Hilo",
    title: "Cheeks",
    description: DESC.threading,
  },
  "TRT-52": {
    type: "Depilación con Hilo",
    title: "Sideburns",
    description: DESC.threading,
  },
  "TRT-53": {
    type: "Depilación con Hilo",
    title: "Full Face",
    description: `${DESC.threading} Full face threading excludes eyebrows and upper lip.`,
  },
  "TRT-54": {
    type: "Beauty",
    title: "Manicure",
    description: DESC.manicure,
  },
  "TRT-55": {
    type: "Beauty",
    title: "In&Out Gel Manicure",
    description: DESC.manicure,
  },
  "TRT-56": {
    type: "Beauty",
    title: "Pedicure",
    description: DESC.pedicure,
  },
  "TRT-57": {
    type: "Beauty",
    title: "In&Out Gel Pedicure",
    description: DESC.pedicure,
  },
  "TRT-58": {
    type: "Beauty",
    title: "Paraffin Hand Hydration",
    description:
      "A soothing paraffin treatment that deeply hydrates, softens, and relaxes the hands.",
  },
  "TRT-59": {
    type: "Beauty",
    title: "Eyelash Tint",
    description:
      "Adds rich, natural color to your lashes using gentle pigments specially formulated for the eye area.",
  },
  "TRT-62": {
    type: "Beauty",
    title: "Eyelash Extensions",
    description:
      "Customized lash design applying natural individual extensions of varied lengths and thicknesses to enhance your gaze.",
  },
  "TRT-63": {
    type: "Beauty",
    title: "Keratin Brow Lamination",
    description:
      "Applies specialized brow cosmetics to smooth unruly curls and set a defined, polished brow shape lasting 5 to 8 weeks.",
  },
  "TRT-64": {
    type: "Beauty",
    title: "Day / Event Makeup",
    description: DESC.makeup,
  },
  "TRT-65": {
    type: "Beauty",
    title: "Airbrush Makeup",
    description:
      "Airbrush pigment application delivering a soft, seamless, long-lasting finish ideal for brides without requiring touch-ups.",
  },
  "TRT-66": {
    type: "Beauty",
    title: "Self-Makeup Lesson",
    description:
      "Enjoy a relaxing beauty session in our studio learning tailored makeup techniques to highlight your features naturally and effortlessly.",
  },
  "TRT-67": {
    type: "Microblading",
    title: "Eyebrow Microblading Design",
    description: DESC.microblading,
  },
  "TRT-68": {
    type: "Microblading",
    title: "Eyebrow Touch-Up",
    description: DESC.microblading,
  },
  "TRT-69": {
    type: "Microblading",
    title: "Eyebrow Microblading Fill",
    description: DESC.microblading,
  },
  "TRT-70": {
    type: "Masajes",
    title: "Manual Massage 30 min",
    description: DESC.massage,
  },
  "TRT-71": {
    type: "Masajes",
    title: "Manual Massage 40 min",
    description: DESC.massage,
  },
  "TRT-72": {
    type: "Masajes",
    title: "Manual Massage 50 min",
    description: DESC.massage,
  },
  "TRT-73": {
    type: "Masajes",
    title: "Manual Massage 60 min",
    description: DESC.massage,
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
  "TRT-78": {
    type: "Beauty Day",
    title: "Beauty Day For Her",
    description:
      "Package including eyebrow threading design, upper lip threading, hydrating manicure, and facial exfoliation with Aloe Vera hydration.",
  },
  "TRT-79": {
    type: "Beauty Day",
    title: "Beauty Day For Him",
    description:
      "Package including diamond-tip microdermabrasion with Aloe Vera hydration, tension-relieving shoulder massage, and paraffin hand hydration.",
  },
  "TRT-80": {
    type: "Beauty",
    title: "Keratin Lash Lift",
    description:
      "Creates a natural push-up effect that lengthens, lifts, and adds volume to your natural lashes without damage, with immediate results lasting up to two months.",
  },
  "TRT-81": {
    type: "Biologique Recherche",
    title: "Micro-Puncture LAB by Biologique Recherche",
    description:
      "Stimulates natural epidermal regeneration at a painless 0.25 mm depth to boost collagen, elastin, and hyaluronic acid synthesis for denser, revitalized skin.",
  },
  "TRT-82": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 5 min",
    description: DESC.electrolysis,
  },
  "TRT-83": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 10 min",
    description: DESC.electrolysis,
  },
  "TRT-84": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 15 min",
    description: DESC.electrolysis,
  },
  "TRT-85": {
    type: "Depilación Elèctrica",
    title: "Electrolysis 20 min",
    description: DESC.electrolysis,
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
    description: `${DESC.indibaBody} ARMS - CHEST - ABDOMEN - GLUTES - OUTER THIGHS or targeted areas.`,
  },
  "TRT-88": {
    type: "Radiofrecuencia Indiba",
    title: "Indiba Body — Large Zone",
    description: `${DESC.indibaBody} BACK - LEGS - FULL BODY.`,
  },
  "TRT-89": {
    type: "Masajes",
    title: "Manual Massage 15 min",
    description: DESC.massage,
  },
  "TRT-90": {
    type: "Faciales",
    title: "BB-Glow",
    description:
      "Non-invasive collagen-induction microneedling delivering a serum with hyaluronic acid, peptides, botanical extracts, 24K gold, and vitamin B3 followed by a tinted ampoule for immediate radiance.",
  },
  "TRT-91": {
    type: "Faciales",
    title: "Lift CVS by Biologique Recherche",
    description:
      "Corrective Biologique Recherche Paris treatment designed to rebalance dehydrated, uneven, or sensitized skin.",
  },
  "TRT-92": {
    type: "Nanobrows",
    title: "Nanobrows Design",
    description: DESC.nanobrows,
  },
  "TRT-93": {
    type: "Nanobrows",
    title: "Nanobrows Monthly Touch-Up",
    description: DESC.nanobrows,
  },
  "TRT-94": {
    type: "Nanobrows",
    title: "Nanobrows Two-Year Color Refresh",
    description: DESC.nanobrows,
  },
  "TRT-95": {
    type: "Faciales",
    title: "Remodeling Face by Biologique Recherche",
    description:
      "Electrostimulation device combining targeted currents with active skincare to oxygenate, lift, and sculpt the face, neck, décolleté, and eye contour.",
  },
  "TRT-96": {
    type: "Beauty",
    title: "Eyebrow Tint",
    description: "Natural eyebrow tinting for fuller, more defined brows.",
  },
  "TRT-97": {
    type: "Natura Bisse",
    title: "Diamond Cocoon Experience by Natura Bissé",
    description:
      "60-minute detoxifying facial combining prebiotic, strengthening, and purifying actives with enveloping massage techniques to restore a luminous, healthy glow.",
  },
  "TRT-98": {
    type: "Natura Bisse",
    title: "Citrus Body Perfection by Natura Bissé",
    description:
      "Sensory citrus body ritual featuring aromatherapy, citrus exfoliation, firming ascorbic acid and ginger wrap, and a sculpting body massage.",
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
    description: DESC.lpg,
  },
  "TRT-101": {
    type: "Lpg",
    title: "LPG Body",
    description: DESC.lpg,
  },
  "TRT-102": {
    type: "Natura Bisse",
    title: "3D Collagen Shock by Natura Bissé",
    description:
      "Intensive anti-aging protocol for mature skin powered by Proteoglycan-Derma complex and AminoEssence Cocktail to firm, regenerate, hydrate, and smooth wrinkles.",
  },
  "TRT-103": {
    type: "Beauty",
    title: "Bridal or On-Location Makeup",
    description: DESC.makeup,
  },
  "TRT-104": {
    type: "Beauty",
    title: "French Manicure",
    description: DESC.manicure,
  },
  "TRT-105": {
    type: "Beauty",
    title: "French Pedicure",
    description: DESC.pedicure,
  },
  "TRT-106": {
    type: "Beauty",
    title: "Nail Art (per nail)",
    description: "Custom nail art decoration.",
  },
  "TRT-107": {
    type: "Natura Bisse",
    title: "Stabilizing Facial by Natura Bissé",
    description:
      "Balances and harmonizes combination or blemish-prone skin—cleansing, purifying, hydrating, and controlling excess shine for a fresh, matte complexion.",
  },
  "TRT-108": {
    type: "Natura Bisse",
    title: 'The Cure Facial Cleansing by Natura Bissé',
    description:
      "Deep enzymatic detoxifying cleansing that gently eliminates dead cells and impurities without discomfort or marks.",
  },
  "TRT-109": {
    type: "Natura Bisse",
    title: "Diamond Energy by Natura Bissé",
    description:
      "Global anti-aging treatment delivering an immediate lifting effect with an advanced myo-facial gua sha massage.",
  },
  "TRT-110": {
    type: "Faciales",
    title: "Gua Sha Facial Ritual",
    description:
      "Ancient Chinese jade or metal tool facial ritual designed to drain puffiness, boost circulation, and stimulate collagen production.",
  },
  "TRT-111": {
    type: "Faciales",
    title: 'Japanese "Kobido" Lifting Facial Ritual',
    description: DESC.kobido,
  },
  "TRT-112": {
    type: "Faciales",
    title: 'Complete Japanese "Kobido" Lifting Ritual (Exfoliation & Mask)',
    description: DESC.kobido,
  },
  "TRT-113": {
    type: "Faciales",
    title: "BellAction Duo Facial",
    description: DESC.bellaction,
  },
  "TRT-114": {
    type: "Corporales",
    title: "BellAction Duo Body 30 min",
    description: DESC.bellaction,
  },
  "TRT-115": {
    type: "Corporales",
    title: "BellAction Duo Body 45 min",
    description: DESC.bellaction,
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
  "TRT-118": {
    type: "Faciales",
    title: "Biologique Recherche Remodeling Face Add-On",
    description: "Optional Biologique Recherche Remodeling Face electrostimulation upgrade.",
  },
  "TRT-119": {
    type: "Faciales",
    title: "HydraFacial Aquapure",
    description:
      "Multifunction facial device combining deep pore cleansing, gentle extraction, peeling, and intensive nutrient serum infusion for instant hydration and glow with zero downtime.",
  },
  "TRT-120": {
    type: "Natura Bisse",
    title: "Diamond Luminous by Natura Bissé",
    description:
      "Targeted brightening and anti-aging protocol that minimizes dark spots, evens irregular skin tone, smooths fine lines, and strengthens the skin barrier.",
  },
  "TRT-121": {
    type: "Faciales",
    title: "Facial Yoga",
    description:
      "Holistic wellness facial combining targeted exercises, massage, and relaxation techniques to tone facial muscles, boost circulation, and promote a radiant appearance.",
  },
  "TRT-122": {
    type: "Beauty",
    title: "Natural Individual Lash Extensions",
    description:
      "Achieve effortless elegance with natural one-to-one eyelash extensions. *Please arrive without eye makeup.",
  },
  "TRT-123": {
    type: "Beauty",
    title: "2D Lash Extensions",
    description:
      "Subtle, natural-looking volume enhancement that frames your eyes without feeling heavy. *Please arrive without eye makeup.",
  },
  "TRT-124": {
    type: "Beauty",
    title: "Volume Effect Lash Extensions",
    description:
      "Noticeable, dramatic fullness balanced with natural softness for standout lashes. *Please arrive without eye makeup.",
  },
  "TRT-125": {
    type: "Beauty",
    title: "Hybrid Lash Extensions",
    description:
      "Combines the natural look of individual lashes with soft fan extensions for versatile fullness. *Please arrive without eye makeup.",
  },
  "TRT-126": {
    type: "Biologique Recherche",
    title: "Biologique Recherche Fruit Acid Peel",
    description:
      "Organic Peeling Aux Acides de Fruits gently exfoliates dead skin cells using natural fruit acids to reveal a smoother, brighter, more uniform complexion.",
  },
  "TRT-127": {
    type: "Beauty",
    title: "Elan Brow Lamination",
    description:
      "Deep cleansing followed by specialized smoothing and setting formulas for fuller, neatly brushed, natural-looking brows that last for weeks.",
  },
  "TRT-128": {
    type: "Beauty",
    title: "Biologique Recherche VIP O2 Booster",
    description:
      "Anti-pollution protective shield that detoxifies, energizes, and restores immediate radiance—ideal for stressed or dull skin.",
  },
  "TRT-129": {
    type: "Biologique Recherche",
    title: "Biologique Recherche P50 Exfoliant",
    description:
      "Signature P50 facial balancing skin pH, gently removing dead cells, refining pores, and brightening tone for a rejuvenated complexion.",
  },
  "TRT-130": {
    type: "Biologique Recherche",
    title: "Biologique Recherche AHAs Deluxe",
    description:
      "Controlled deep exfoliation powered by fruit-derived Alpha Hydroxy Acids to boost cell turnover, stimulate collagen and elastin, and smooth skin texture.",
  },
  "TRT-131": {
    type: "Corporales",
    title: "Geisha Ritual Body Protocol",
    description:
      "Sensory Eastern-inspired body ritual combining gentle rice exfoliation and a relaxing full-body massage to leave skin silky-soft and restore inner harmony.",
  },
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
