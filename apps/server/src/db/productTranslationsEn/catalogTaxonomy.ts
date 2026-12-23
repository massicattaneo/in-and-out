export interface RawProductTranslationEntry {
  brand: string;
  category: string;
  title: string;
  quantity: string;
  description: string;
}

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

export const SHARED_PRODUCT_DESCRIPTIONS = {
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
