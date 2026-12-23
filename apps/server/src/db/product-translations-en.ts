import type { ProductTranslation } from "@in-and-out/domain";
import { BIOLOGIQUE_RECHERCHE_CORE_CARE_TRANSLATIONS } from "./productTranslationsEn/biologiqueRechercheCoreCare.js";
import { BIOLOGIQUE_RECHERCHE_EXTENDED_LINE_TRANSLATIONS } from "./productTranslationsEn/biologiqueRechercheExtendedLine.js";
import { BIOLOGIQUE_RECHERCHE_SERUMS_MASKS_TRANSLATIONS } from "./productTranslationsEn/biologiqueRechercheSerumsMasks.js";
import {
  PRODUCT_BRAND_TRANSLATIONS_EN,
  PRODUCT_CATEGORY_TRANSLATIONS_EN,
  type RawProductTranslationEntry,
} from "./productTranslationsEn/catalogTaxonomy.js";
import { PARTNER_BRANDS_TRANSLATIONS } from "./productTranslationsEn/partnerBrandsCatalog.js";

export { PRODUCT_BRAND_TRANSLATIONS_EN, PRODUCT_CATEGORY_TRANSLATIONS_EN };

const RAW_TRANSLATIONS: Record<string, RawProductTranslationEntry> = {
  ...PARTNER_BRANDS_TRANSLATIONS,
  ...BIOLOGIQUE_RECHERCHE_CORE_CARE_TRANSLATIONS,
  ...BIOLOGIQUE_RECHERCHE_SERUMS_MASKS_TRANSLATIONS,
  ...BIOLOGIQUE_RECHERCHE_EXTENDED_LINE_TRANSLATIONS,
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
