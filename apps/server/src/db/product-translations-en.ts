import type { ProductTranslation } from "@in-and-out/domain";

/** English product category labels keyed by Spanish `product.category` (trimmed). */
export const PRODUCT_CATEGORY_TRANSLATIONS_EN: Record<string, string> = {
  "Nutri cosmetica": "Nutricosmetics",
  Labios: "Lips",
  "Contorno de ojos": "Eye Contour",
  "Contorno ojos": "Eye Contour",
  Crema: "Cream",
  "Crema Manos": "Hand Cream",
  Accesorio: "Accessory",
  Leche: "Cleansing Milk",
  Locion: "Lotion",
  Mascarilla: "Mask",
  "Protecion Solar": "Sun Protection",
  Sueros: "Serums",
  Serum: "Serums",
  Color: "Tinted Care",
  "Parches ojos": "Eye Patches",
  "Parches Ojos": "Eye Patches",
  "Crema solar": "Sun Protection",
  "Desmaquillante ojos": "Eye Makeup Remover",
  Desmaquillante: "Makeup Remover",
  gel: "Gel",
  Gel: "Gel",
  "Bb cream": "BB Cream",
  "Locion Spray": "Facial Mist",
};

/** English product brand display names keyed by trimmed Spanish `product.brand`. */
export const PRODUCT_BRAND_TRANSLATIONS_EN: Record<string, string> = {
  "Ancient and Brave": "Ancient and Brave",
  "Biologique Recherche": "Biologique Recherche",
  Carita: "Carita",
  "Comfort Zone": "Comfort Zone",
  Decléor: "Decléor",
  FEDUA: "FEDUA",
  "In&out": "In&Out",
  "Make Up Eraser": "Make Up Eraser",
  Matriskin: "Matriskin",
  "Natura Bisse": "Natura Bissé",
  OPI: "OPI",
  "Prisma Natural": "Prisma Natural",
};

interface RawProductTranslationEntry {
  brand: string;
  category: string;
  title: string;
  quantity: string;
  description: string;
}

const DESC = {
  laitEV:
    "Revitalizing cleansing milk formulated for mature and devitalized skin. Rich in antioxidants, it deeply hydrates, stimulates cellular renewal, and restores energy and luminosity while gently removing makeup and impurities without dehydration or premature aging.",
  laitVipO2:
    "Oxygenating, purifying, anti-pollution cleansing milk suitable for all skin types—especially dull, congested, blemish-prone, or seborrheic skin. Helps skin breathe and renew while removing impurities and makeup, evening tone, calming, and regulating excess sebum.",
  lotionP50:
    "Multifunction exfoliating lotion ideal for acne-prone, seborrheic, and keratinized skin. Essential in the skin preparation phase, it delivers progressive exfoliation while respecting the skin's natural balance, regulating sebum, balancing pH, deeply purifying, and boosting subsequent actives. Also ideal daily for men to prevent ingrown beard hairs.",
  lotionP50Pig400:
    "Multifunction brightening lotion formulated for pigmented or uneven skin. Gently exfoliates while respecting skin balance, regulates sebum, balances pH, deeply purifies, and visibly fades dark spots for a brighter, more even complexion while boosting subsequent actives.",
  lotionP50W:
    "Gentle multifunction exfoliating lotion formulated for thin, sensitive, or reactive skin. Delivers progressive exfoliation while respecting natural skin balance, regulating sebum, balancing pH, purifying, strengthening tissues, and enhancing subsequent skincare actives.",
  serumTeint:
    "Tinted skincare serums suitable for all Skin Instants across 5 adaptable shades. Provide long-lasting hydration, even skin tone, and blur imperfections with antioxidant and anti-pollution protection in a breathable, non-greasy, silicone-free fluid texture.",
  leTeint:
    "Tailored complexion tint delivering even tone, balanced hydration, and buildable coverage in universal shades suited to all skin types.",
} as const;

const RAW_TRANSLATIONS: Record<string, RawProductTranslationEntry> = {
  "PRD-1": {
    brand: "In&out",
    category: "Desmaquillante",
    title: "In&Out: Soothing Micellar Cleansing Water",
    quantity: "250ml",
    description:
      "Formulated with thermal water and orchid extract to gently remove makeup across all skin types while calming irritation on sensitive skin. Suitable for face and eyes, effectively dissolving even waterproof makeup.",
  },
  "PRD-2": {
    brand: "In&out",
    category: "Gel",
    title: "In&Out: Hydrating Aloe Vera Gel",
    quantity: "250ml",
    description:
      "Aloe vera, rosehip oil, and tea tree soothing gel ideal after hair removal. Hydrates and refreshes while helping regenerate, soften, and protect the skin thanks to natural antiseptic botanicals.",
  },
  "PRD-3": {
    brand: "In&out",
    category: "Bb cream",
    title: "In&Out: Mineral BB Cream",
    quantity: "50ml",
    description:
      "Airless multifunctional antioxidant BB Cream (Medium Shade) offering light coverage to hydrate, even tone, and shield skin from external aggressors and UV radiation with built-in SPF.",
  },
  "PRD-4": {
    brand: "In&out",
    category: "Crema",
    title: "In&Out: Collagen & Stem Cell Cream",
    quantity: "50ml",
    description:
      "Airless hydro-nourishing cream formulated to regenerate and firm the skin. Hydrolyzed collagen helps redensify tissue while apple stem cells support cellular vitality and radiance, with added UVA/UVB filters.",
  },
  "PRD-5": {
    brand: "In&out",
    category: "Contorno ojos",
    title: "In&Out: Total Action Eye Contour",
    quantity: "15ml",
    description:
      "Targeted eye gel with horse chestnut, red vine, and caffeine extracts to boost microcirculation and reduce under-eye puffiness. Organic silicon and coenzyme Q10 hydrate, firm, protect against free radicals, and smooth fine lines.",
  },
  "PRD-71": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait E.V.",
    quantity: "150ml",
    description: DESC.laitEV,
  },
  "PRD-72": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50 (150ml)",
    quantity: "150ml",
    description: DESC.lotionP50,
  },
  "PRD-73": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50V",
    quantity: "150ml",
    description:
      "Multifunction exfoliating lotion for mature, devitalized skin lacking tone. Gently renews the epidermis, regulates sebum, balances pH, deeply purifies, strengthens tissues, and boosts subsequent skincare actives.",
  },
  "PRD-74": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50W (150ml)",
    quantity: "150ml",
    description: DESC.lotionP50W,
  },
  "PRD-75": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50 PIGM 400",
    quantity: "150ml",
    description: DESC.lotionP50Pig400,
  },
  "PRD-76": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait E.V.",
    quantity: "150ml",
    description: DESC.laitEV,
  },
  "PRD-77": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait U",
    quantity: "150ml",
    description:
      "Emollient, humectant cleansing milk recommended for dry, dehydrated, and hormonally stressed skin. Repairs the hydrolipidic barrier, restores optimal hydration and elasticity, stimulates cellular renewal, and gently removes makeup.",
  },
  "PRD-78": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait VIP O2",
    quantity: "150ml",
    description: DESC.laitVipO2,
  },
  "PRD-79": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème aux Acides de Fruits",
    quantity: "30ml",
    description:
      "Fruit-acid renewing cream delivering triple action—exfoliating, regenerating, and anti-aging—to deeply refine the epidermis. Suitable for all skin types.",
  },
  "PRD-80": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème ADN Métamorphique",
    quantity: "50ml",
    description:
      "Intensive anti-aging cream rich in plant DNA and marine proteins. Reduces wrinkle depth, firms facial contours, and delivers lasting hydration for mature skin.",
  },
  "PRD-81": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Amnios",
    quantity: "50ml",
    description:
      "Intensive hydrating cream recommended for all skin types, especially dehydrated skin needing an extra moisture boost.",
  },
  "PRD-82": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Biofixine",
    quantity: "50ml",
    description:
      "Smoothing, firming, and oxygenating anti-aging cream formulated to soften early signs of aging across all skin types.",
  },
  "PRD-83": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Collagène",
    quantity: "50ml",
    description:
      "Hydrating cream with a firming effect, recommended for early signs of skin laxity.",
  },
  "PRD-84": {
    brand: "Biologique Recherche",
    category: "Labios",
    title: "Biologique Recherche: Biokiss",
    quantity: "15ml",
    description:
      "Nourishing, protective, and repairing lip balm designed to soothe and restore lips and the lip contour.",
  },
  "PRD-85": {
    brand: "Biologique Recherche",
    category: "Contorno de ojos",
    title: "Biologique Recherche: Crème Contour des Yeux VIP O2",
    quantity: "15ml",
    description:
      "Oxygenating eye contour cream that brightens dark circles, tones eyelids, and smooths fine lines. Ideal for tired, dehydrated, and mature eye areas.",
  },
  "PRD-86": {
    brand: "Biologique Recherche",
    category: "Contorno de ojos",
    title: "Biologique Recherche: Crème Contour des Yeux Biosensible",
    quantity: "15ml",
    description:
      "Hypoallergenic fluid-texture eye cream that regenerates, calms, and protects the most delicate, sensitive, fragile, or irritated eye contours.",
  },
  "PRD-87": {
    brand: "Biologique Recherche",
    category: "Contorno de ojos",
    title: "Biologique Recherche: Crème Contour Yeux et Lèvres Biofixine",
    quantity: "15ml",
    description:
      "Targeted anti-aging care for eye and lip contours. Fills fine lines around eyes and lips while lifting and toning eyelids—ideal for signs of fatigue and vertical lip lines.",
  },
  "PRD-88": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Dermopurifiante",
    quantity: "50ml",
    description:
      "Lightweight balancing cream with potent purifying, antiseptic, and sebum-regulating action. Formulated for blemish-prone, oily, or reactive skin.",
  },
  "PRD-89": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Dermo-RL",
    quantity: "50ml",
    description:
      "Soft lipid-replenishing cream that restores the hydrolipidic film. Specially recommended for dry, lipid-deficient, dehydrated skin.",
  },
  "PRD-90": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Echinoderm",
    quantity: "50ml",
    description: "Balancing and energizing cream formulated for combination and fatigued skin.",
  },
  "PRD-91": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Élastine",
    quantity: "50ml",
    description:
      "Anti-wrinkle cream that prevents and treats loss of elasticity from the earliest signs of aging.",
  },
  "PRD-92": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Grand Millésime",
    quantity: "50ml",
    description:
      "Multifunction revitalizing and deeply hydrating cream that boosts natural skin defenses and helps prevent premature aging—ideal for devitalized skin.",
  },
  "PRD-93": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Hydravit's",
    quantity: "50ml",
    description:
      "Hydrating cream enriched with thermal algae to remineralize the epidermis and activate natural skin defenses.",
  },
  "PRD-94": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Métamorphique",
    quantity: "50ml",
    description:
      "Restructuring cream that stimulates cellular renewal and helps prevent tissue laxity across all skin types.",
  },
  "PRD-95": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème MSR-H",
    quantity: "50ml",
    description:
      "Nourishing hormone-balancing facial cream enriched with soy isoflavones to combat dryness caused by hormonal changes in mature and dry skin.",
  },
  "PRD-96": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème PIGM 400",
    quantity: "50ml",
    description:
      "Acid-free brightening cream that targets melanin synthesis to prevent new dark spots and lighten existing pigmentation morning and night, year-round.",
  },
  "PRD-97": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème ISO-Placenta",
    quantity: "50ml",
    description:
      "Regenerating and skin-repairing cream that deeply restores, hydrates, and improves elasticity for all skin types.",
  },
  "PRD-98": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Splendide",
    quantity: "50ml",
    description:
      "Firming cream that deeply tones tissues and helps prevent loss of facial contour definition.",
  },
  "PRD-99": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Masque Vernix",
    quantity: "50ml",
    description:
      "Inspired by the skin's first protective barrier at birth, this cream-mask reproduces the composition of vernix to repair, protect, and revitalize fragile, lipid-depleted, or mature skin using lipids, proteins, and antioxidant peptides.",
  },
  "PRD-100": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Verte Espoir A.R.",
    quantity: "50ml",
    description:
      "Soothing repairing cream with growth factors that visibly reduces diffused redness, strengthens capillaries, and reinforces fragile, sensitive, or reactive skin.",
  },
  "PRD-101": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème VG Derm",
    quantity: "50ml",
    description:
      "Nourishing dermo-protective cream that strengthens tissues and shields dry, dehydrated skin from external aggressors.",
  },
  "PRD-102": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème VIP O2",
    quantity: "50ml",
    description:
      "Oxygenating anti-pollution cream that brightens, unifies skin tone, and maintains optimal hydration—ideal for dull and sallow complexions.",
  },
  "PRD-103": {
    brand: "Biologique Recherche",
    category: "Protecion Solar",
    title: "Biologique Recherche: Protection U.V. SPF 50",
    quantity: "50ml",
    description:
      "Water-resistant SPF 50 mineral sunscreen with 100% natural filters providing broad-spectrum protection against UVA, UVB, blue light, and infrared rays—ideal for fair or sun-sensitive skin.",
  },
  "PRD-104": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum A-Glyca",
    quantity: "8ml",
    description:
      "Targeted anti-glycation serum that helps prevent and reverse premature skin aging while preserving collagen and elastin fiber elasticity.",
  },
  "PRD-105": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Amniotique VG",
    quantity: "8ml",
    description:
      "Targeted hydrating serum acting on the extracellular matrix to deliver long-lasting optimal moisture for all skin types.",
  },
  "PRD-106": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Collagène Marin",
    quantity: "8ml",
    description:
      "Biomarine firming and hydrating serum that refines enlarged pores and tones younger skin showing early laxity.",
  },
  "PRD-107": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Collagène Natif",
    quantity: "8ml",
    description:
      "Firming and hydrating bioserum designed to redefine facial contours on mature skin experiencing laxity.",
  },
  "PRD-108": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Colostrum VG",
    quantity: "8ml",
    description:
      "Intensive lipid-hydrating serum that reinforces the skin's natural defenses—recommended for severely dehydrated skin.",
  },
  "PRD-109": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Complexe Iribiol Serum",
    quantity: "8ml",
    description:
      "Sebum-regulating and repairing serum formulated for skin prone to excess oil and shine (avoid direct application on active inflammatory acne).",
  },
  "PRD-110": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Dermopore",
    quantity: "8ml",
    description:
      "Purifying serum that regulates sebum secretion, prevents excess oil buildup, and visibly tightens enlarged pores.",
  },
  "PRD-111": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Élastine",
    quantity: "8ml",
    description:
      "Exceptional anti-wrinkle plumping serum that softens deep wrinkles and expression lines—ideal for eye contours and skin lacking elasticity.",
  },
  "PRD-112": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Extraits Tissulaires",
    quantity: "8ml",
    description:
      "Essential hydrating serum ideal for seborrheic and oily-prone skin. Strengthens the skin barrier, protects against external aggressors, and sustains long-lasting hydration.",
  },
  "PRD-113": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Matriciel Visage",
    quantity: "30ml",
    description:
      "Targeted volumizing and redensifying serum formulated to restore facial structure, firmness, and skin tone.",
  },
  "PRD-114": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Oligo-Protéines Marines",
    quantity: "8ml",
    description:
      "Detoxifying and energizing biomarine serum recommended for stressed, asphyxiated, and blemish-prone skin.",
  },
  "PRD-115": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum ISO-Placenta",
    quantity: "8ml",
    description:
      "Regenerating serum that boosts microcirculation and accelerates tissue repair across all skin types.",
  },
  "PRD-116": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum 3R",
    quantity: "8ml",
    description:
      "Renewing, regenerating, and repairing serum that activates natural skin defenses—ideal for mature, prematurely aged, or devitalized skin.",
  },
  "PRD-117": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Splénodermine",
    quantity: "8ml",
    description:
      "Intensive firming anti-aging serum designed for mature or prematurely aged skin showing pronounced laxity.",
  },
  "PRD-118": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum T.E.W.L.",
    quantity: "8ml",
    description:
      "Lipid-restoring serum that reduces transepidermal water loss, protects, and reconditions severely dry and dehydrated skin.",
  },
  "PRD-119": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum VG Tensil",
    quantity: "8ml",
    description:
      "Instant lifting-effect serum that firms tissues, smooths wrinkles, and erases signs of fatigue—ideal for mature skin.",
  },
  "PRD-120": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Yall O2",
    quantity: "8ml",
    description:
      "Intensive plumping hydration serum that fills fine lines and oxygenates the epidermis—ideal for mature or dehydrated skin.",
  },
  "PRD-121": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Biomagic",
    quantity: "100ml",
    description:
      "Multifunction revitalizing mask for all skin types—especially devitalized, oily-prone skin with enlarged pores. Firms, evens tone, mattifies shine, tightens pores, and boosts luminosity.",
  },
  "PRD-122": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Biofixine",
    quantity: "100ml",
    description:
      "Lightweight anti-aging mask for early signs of aging that improves elasticity, instantly softens fine lines, boosts radiance, and defends against oxidative stress.",
  },
  "PRD-123": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque VIP O2",
    quantity: "100ml",
    description:
      "Anti-pollution oxygenating mask for fatigued, stressed, or sensitive skin. Boosts antioxidant defenses, hydrates, calms, brightens dark circles, and tones eyelids.",
  },
  "PRD-124": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Visolastine +",
    quantity: "100ml",
    description:
      "Intensive repairing mask for dry and dehydrated skin delivering immediate, long-lasting hydration while reinforcing the epidermal barrier for greater comfort and elasticity.",
  },
  "PRD-125": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Vivant",
    quantity: "100ml",
    description:
      "Purifying and firming treatment mask ideal for oily or laxity-prone skin. Balances and tightens pores, absorbs excess sebum, firms tissues, and unifies skin tone.",
  },
  "PRD-126": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Bain de Plantes",
    quantity: "100ml",
    description:
      "Fluid purifying mask for oily, congested, or asphyxiated skin. Removes excess sebum, detoxifies, decongests, and evens tone; may also be used on the scalp to balance oil and flaking.",
  },
  "PRD-127": {
    brand: "Natura Bisse",
    category: "Crema",
    title: "Natura Bissé: C+C Vitamin Cream",
    quantity: "75ml",
    description:
      "Rich citrus-scented firming cream for dry skin powered by vitamins C and E to deliver instant radiance, elasticity, and antioxidant defense while stimulating collagen synthesis and targeting dark spots.",
  },
  "PRD-128": {
    brand: "Natura Bisse",
    category: "Crema",
    title: "Natura Bissé: C+C Vitamin Fluid",
    quantity: "50ml",
    description:
      "Ultra-light, fast-absorbing antioxidant fluid with a soft matte finish that firms, hydrates, and repairs sun-damaged or stressed skin.",
  },
  "PRD-129": {
    brand: "Natura Bisse",
    category: "Serum",
    title: "Natura Bissé: C+C Vitamin Complex",
    quantity: "30ml",
    description:
      "Highly concentrated vitamin C antioxidant serum that defends against free radicals, restores firmness and elasticity, and reveals luminous, energized skin.",
  },
  "PRD-130": {
    brand: "Natura Bisse",
    category: "Locion Spray",
    title: "Natura Bissé: C+C Vitamin Splash",
    quantity: "200ml",
    description:
      "Revitalizing vitamin C aromatherapy mist infused with Mediterranean citrus, rosemary, mint, rose, and lavender to instantly hydrate, tone, and energize face and body.",
  },
  "PRD-131": {
    brand: "Natura Bisse",
    category: "Contorno ojos",
    title: "Natura Bissé: C+C Vitamin Eye",
    quantity: "15ml",
    description:
      "Refreshing eye contour gel with vitamin C, ginseng, and caffeine to decongest puffiness, fade dark circles, smooth fine lines, and firm the delicate eye area.",
  },
  "PRD-132": {
    brand: "Natura Bisse",
    category: "Crema solar",
    title: "Natura Bissé: C+C Oil-Free Sun Protection SPF 30",
    quantity: "30ml",
    description:
      "Oil-free SPF 30 facial sunscreen formulated with fruit-derived Macro-Antioxidants® and pro-vitamin D for broad biological protection, elasticity, and anti-aging care.",
  },
  "PRD-133": {
    brand: "Natura Bisse",
    category: "Crema",
    title: "Natura Bissé: Diamond Cocoon Hydrating Essence",
    quantity: "200ml",
    description:
      "Prebiotic pre-treatment essence that strengthens skin against urban pollution and heavy metals, balances skin flora, delivers up to 72-hour hydration, and boosts absorption of subsequent skincare.",
  },
  "PRD-134": {
    brand: "Comfort Zone",
    category: "Parches Ojos",
    title: "Comfort Zone: Eye Patches",
    quantity: "1 unit",
    description:
      "Silicone-free revitalizing eye patches enriched with peptides and nourishing botanical oils to visibly relieve tired eyes, reduce puffiness, and soften fine lines.",
  },
  "PRD-135": {
    brand: "Comfort Zone",
    category: "Crema solar",
    title: "Comfort Zone: Sun Soul Face Cream SPF 30",
    quantity: "60ml",
    description:
      "Water-resistant, fast-absorbing dry-touch facial sunscreen with biomimetic DNA-defense peptides and acerola extract for broad-spectrum UVA/UVB anti-aging protection.",
  },
  "PRD-136": {
    brand: "Comfort Zone",
    category: "Desmaquillante ojos",
    title: "Comfort Zone: Eye Makeup Remover",
    quantity: "150ml",
    description:
      "Creamy foaming cleanser that gently dissolves makeup and impurities while respecting skin balance and restoring natural radiance.",
  },
  "PRD-137": {
    brand: "Carita",
    category: "Color",
    title: "Carita: Le Teint Personnel 01",
    quantity: "15ml",
    description: DESC.leTeint,
  },
  "PRD-138": {
    brand: "Carita",
    category: "Color",
    title: "Carita: Le Teint Personnel 02",
    quantity: "15ml",
    description: DESC.leTeint,
  },
  "PRD-139": {
    brand: "Carita",
    category: "Parches ojos",
    title: "Carita: Anti-Aging Eye Patches",
    quantity: "1 unit",
    description:
      "Anti-aging eye contour patches formulated to smooth delicate under-eye skin and visibly reduce puffiness and signs of fatigue.",
  },
  "PRD-140": {
    brand: "Carita",
    category: "Crema",
    title: "Carita: Progressif Néomorphose Cream",
    quantity: "50ml",
    description:
      "Regenerating and soothing facial cream powered by xylose derivatives and centella asiatica to deeply replenish dry, stressed skin and protect against external aggressors.",
  },
  "PRD-141": {
    brand: "Carita",
    category: "Crema",
    title: "Carita: Crème Contrôle",
    quantity: "50ml",
    description:
      "Fresh, lightweight hydrating and rebalancing facial cream with biotechnological flax extract to absorb excess sebum and leave combination to oily skin smooth and matte.",
  },
  "PRD-142": {
    brand: "Carita",
    category: "Serum",
    title: "Carita: Sérum Stimulift",
    quantity: "50ml",
    description:
      "Firming anti-aging lifting serum combining soy extract, wheat protein, and Cinetic technology to tone skin, redefine facial contours, and restore luminous radiance.",
  },
  "PRD-143": {
    brand: "Carita",
    category: "Mascarilla",
    title: "Carita: Progressif Mask",
    quantity: "1 unit",
    description:
      "Gentle exfoliating and pH-balancing mask that removes impurities in 10 minutes to leave skin clean, soft, fresh, and luminous.",
  },
  "PRD-144": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait VIP O2 (250ml)",
    quantity: "250ml",
    description: DESC.laitVipO2,
  },
  "PRD-145": {
    brand: "Matriskin",
    category: "Contorno de ojos",
    title: "Matriskin: Eye Contour Serum",
    quantity: "15ml",
    description:
      "Revitalizing anti-aging eye treatment rich in ceramides, proteins, and polysaccharides to regenerate cells, maintain elasticity, prevent fine lines, and restore youthful radiance.",
  },
  "PRD-146": {
    brand: "Prisma Natural",
    category: "Serum",
    title: "Prisma Natural: Eyelash & Brow Serum",
    quantity: "5ml",
    description:
      "Topical gel-emulsion serum formulated with X 10 LASH™, panthenol, and hyaluronic acid to nourish hair follicles and support fuller, longer, stronger lashes and brows.",
  },
  "PRD-147": {
    brand: "Biologique Recherche",
    category: "Serum",
    title: "Biologique Recherche: Sérum de Teint N°2",
    quantity: "30ml",
    description: DESC.serumTeint,
  },
  "PRD-148": {
    brand: "Biologique Recherche",
    category: "Serum",
    title: "Biologique Recherche: Sérum de Teint N°3",
    quantity: "30ml",
    description: DESC.serumTeint,
  },
  "PRD-149": {
    brand: "Prisma Natural",
    category: "Mascarilla",
    title: "Prisma Natural: Detox White Clay Mask",
    quantity: "1 unit",
    description:
      "Cream-gel detox mask with over 90% natural ingredients including kaolin, bentonite, rice starch, and Affipore™ to deeply cleanse pores, balance oil, calm sensitive skin, and brighten complexion (25ml single-use sachet).",
  },
  "PRD-150": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50 (250ml)",
    quantity: "250ml",
    description: DESC.lotionP50,
  },
  "PRD-151": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50W (250ml)",
    quantity: "250ml",
    description: DESC.lotionP50W,
  },
  "PRD-152": {
    brand: "Biologique Recherche",
    category: "Crema Manos",
    title: "Biologique Recherche: Émulsion Rénovatrice Mains",
    quantity: "75ml",
    description:
      "Hydrating and repairing hand emulsion that corrects dryness, softens cuticles, strengthens nails, and restores comfort to all skin types.",
  },
  "PRD-153": {
    brand: "Biologique Recherche",
    category: "Accesorio",
    title: "Biologique Recherche: Facial Massage Glove",
    quantity: "1 unit",
    description:
      "Dual-sided silicone facial massage glove designed to optimize skincare application—the coarser side stimulates circulation while the finer side boosts active ingredient absorption.",
  },
  "PRD-154": {
    brand: "Biologique Recherche",
    category: "Accesorio",
    title: "Biologique Recherche: Body Massage Glove",
    quantity: "1 unit",
    description:
      "Dual-sided silicone body massage glove designed to enhance body care rituals—the coarser side stimulates circulation and the finer side promotes deeper active absorption.",
  },
  "PRD-161": {
    brand: "Biologique Recherche",
    category: "Serum",
    title: "Biologique Recherche: Sérum Biosensible",
    quantity: "30ml",
    description:
      "Soothing serum for irritated, damaged, fragile, and sensitized skin. Instantly restores comfort, hydrates, calms redness, and respects physiological skin balance from the first application.",
  },
  "PRD-162": {
    brand: "Biologique Recherche",
    category: "Serum",
    title: "Biologique Recherche: Sérum Érythros",
    quantity: "30ml",
    description:
      "Targeted anti-redness serum acting on superficial capillaries to reduce visible flushing—ideal for sensitive skin prone to couperose or rosacea.",
  },
  "PRD-164": {
    brand: "Ancient and Brave",
    category: "Nutri cosmetica",
    title: "Ancient and Brave: Naked Collagyn for Body",
    quantity: "250g",
    description:
      "Neutral-tasting vegan collagen-support blend with collagen-specific amino acids, plant proteins, MCT, MSM, glucosamine, prebiotic fiber, choline, iodine, vitamin D, and buffered vitamin C to support collagen renewal, muscle tone, and active lifestyles.",
  },
  "PRD-165": {
    brand: "Ancient and Brave",
    category: "Nutri cosmetica",
    title: "Ancient and Brave: Inspired Collagyn for Brain",
    quantity: "250g",
    description:
      "Warming Ayurvedic-inspired blend of turmeric, ginger, cinnamon, cardamom, black pepper, and restorative ashwagandha combined with vegan collagen-specific amino acids, prebiotic fiber, choline, iodine, and vitamin D to support cognitive function, stress resilience, and daily vitality.",
  },
  "PRD-166": {
    brand: "Ancient and Brave",
    category: "Nutri cosmetica",
    title: "Ancient and Brave: True MCT Oil",
    quantity: "500 ml",
    description:
      "Clean, light, flavorless 100% coconut-derived MCT oil balancing 60% C8 caprylic acid and 40% C10 capric acid—solvent-free and palm-free for rapid cellular energy and ketogenic or cognitive support.",
  },
  "PRD-167": {
    brand: "Ancient and Brave",
    category: "Nutri cosmetica",
    title: "Ancient and Brave: True Collagen Powder",
    quantity: "200g",
    description:
      "Tasteless, odorless clinically researched Type 1 hydrolyzed collagen peptides that dissolve effortlessly into hot or cold drinks and smoothies to nourish skin elasticity, cartilage, bones, and healthy aging from within.",
  },
  "PRD-169": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50 PIGM 400 (250ml)",
    quantity: "250ml",
    description: DESC.lotionP50Pig400,
  },
  "PRD-170": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Lait E.V. (250ml)",
    quantity: "250ml",
    description: DESC.laitEV,
  },
  "PRD-171": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50 (50ml)",
    quantity: "50ml",
    description: DESC.lotionP50,
  },
  "PRD-172": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait VIP O2 (50ml)",
    quantity: "50ml",
    description: DESC.laitVipO2,
  },
  "PRD-173": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Émulsion Gel Biosensible",
    quantity: "50ml",
    description:
      "Hypoallergenic soothing gel-emulsion formulated for sensitive, sensitized, or irritated skin to restore immediate comfort.",
  },
  "PRD-174": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Liftkiss",
    quantity: "1 unit",
    description: "Plumping and smoothing lip care treatment.",
  },
  "PRD-175": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Émulsion Gel Biosensible S.R.",
    quantity: "50ml",
    description:
      "Soothing, sebum-regulating gel-emulsion for sensitive and reactive combination skin.",
  },
  "PRD-176": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème Toleskin [C]",
    quantity: "40ml",
    description: "Soothing barrier-repair cream formulated for intolerant and atopic-prone skin.",
  },
  "PRD-177": {
    brand: "Biologique Recherche",
    category: "Leche",
    title: "Biologique Recherche: Lait U (250ml)",
    quantity: "250ml",
    description:
      "Botanical cleansing milk that gently removes impurities while preserving the epidermis's natural hydration.",
  },
  "PRD-178": {
    brand: "Biologique Recherche",
    category: "Locion",
    title: "Biologique Recherche: Lotion P50V (250ml)",
    quantity: "250ml",
    description:
      "Vitamin-enriched exfoliating lotion for mature or devitalized skin needing tone and radiance.",
  },
  "PRD-179": {
    brand: "Biologique Recherche",
    category: "Sueros",
    title: "Biologique Recherche: Sérum Collagène Originel",
    quantity: "8ml",
    description: "Targeted firming and plumping serum powered by original Type-0 collagen.",
  },
  "PRD-180": {
    brand: "Biologique Recherche",
    category: "Contorno de ojos",
    title: "Biologique Recherche: Patchs Défatigants",
    quantity: "1 pair",
    description:
      "Anti-fatigue under-eye patches that visibly smooth, decongest, and brighten tired eyes.",
  },
  "PRD-181": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Crème R-Stria",
    quantity: "200ml",
    description: "Restructuring body cream designed to target and prevent stretch marks.",
  },
  "PRD-182": {
    brand: "Biologique Recherche",
    category: "Crema",
    title: "Biologique Recherche: Émulsion Originelle Régénérante",
    quantity: "50ml",
    description: "Lipid-replenishing, regenerating emulsion for dry and delicate skin.",
  },
  "PRD-183": {
    brand: "Biologique Recherche",
    category: "Mascarilla",
    title: "Biologique Recherche: Masque Toleskin [M]",
    quantity: "1 unit",
    description: "Sterile calming sheet mask formulated for ultra-sensitive and reactive skin.",
  },
};

/** Complete English translations dictionary keyed by product code (`PRD-*`). */
export const PRODUCT_TRANSLATIONS_EN: Record<string, ProductTranslation> = Object.fromEntries(
  Object.entries(RAW_TRANSLATIONS).map(([id, entry]) => {
    const trimmedBrand = entry.brand.trim();
    const trimmedCategory = entry.category.trim();
    return [
      id,
      {
        brand: PRODUCT_BRAND_TRANSLATIONS_EN[trimmedBrand] ?? trimmedBrand,
        category: PRODUCT_CATEGORY_TRANSLATIONS_EN[trimmedCategory] ?? trimmedCategory,
        title: entry.title.trim(),
        quantity: entry.quantity.trim(),
        description: entry.description,
      },
    ];
  }),
);
