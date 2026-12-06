import type { PublicProduct } from "@in-and-out/domain";
import { canViewProductPrice, normalizeBrandKey } from "@in-and-out/domain/pricing";
import type { Locale } from "./i18n";
import { slugifyText } from "./treatmentHelpers";

export interface ProductBrandTab {
  brand: string;
  displayBrand: string;
  slug: string;
  esSlug: string;
  enSlug: string;
  count: number;
  promoCount: number;
  requiresAuthCount: number;
  image: string;
}

const BRAND_IMAGE_MAP: Record<string, string> = {
  "ancient-and-brave": "/assets/product-brands/ancient-and-brave.png",
  "biologique-recherche": "/assets/product-brands/biologique-recherche.png",
  carita: "/assets/product-brands/carita.png",
  "comfort-zone": "/assets/product-brands/comfort-zone.png",
  decleor: "/assets/product-brands/decleor.png",
  fedua: "/assets/product-brands/fedua.png",
  "in-out": "/assets/product-brands/in-and-out.png",
  "in-and-out": "/assets/product-brands/in-and-out.png",
  "make-up-eraser": "/assets/product-brands/make-up-eraser.png",
  matriskin: "/assets/product-brands/matriskin.png",
  "natura-bisse": "/assets/product-brands/natura-bisse.png",
  opi: "/assets/product-brands/opi.png",
  "prisma-natural": "/assets/product-brands/prisma-natural.png",
};

const DEFAULT_PRODUCT_IMAGE = "/assets/images/product-serum.jpg";

/** Returns the localized products catalog index path (`/es/productos` or `/en/products`). */
export function getProductsBasePath(locale: Locale): string {
  return locale === "en" ? "/en/products" : "/es/productos";
}

/** Returns the product brand display label in the active locale. */
export function getLocalizedProductBrand(
  product: Pick<PublicProduct, "brand" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && product.translations?.en.brand) {
    return product.translations.en.brand;
  }
  return product.brand;
}

/** Returns the product category label in the active locale. */
export function getLocalizedProductCategory(
  product: Pick<PublicProduct, "category" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && product.translations?.en.category !== undefined) {
    return product.translations.en.category;
  }
  return product.category;
}

/** Returns the product title in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedProductTitle(
  product: Pick<PublicProduct, "title" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && product.translations?.en.title) {
    return product.translations.en.title;
  }
  return product.title;
}

/** Returns the product quantity label in the active locale. */
export function getLocalizedProductQuantity(
  product: Pick<PublicProduct, "quantity" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && product.translations?.en.quantity !== undefined) {
    return product.translations.en.quantity;
  }
  return product.quantity;
}

/** Returns the product description in the active locale, falling back to Spanish when English is missing. */
export function getLocalizedProductDescription(
  product: Pick<PublicProduct, "description" | "translations">,
  locale: Locale,
): string {
  if (locale === "en" && product.translations?.en.description !== undefined) {
    return product.translations.en.description;
  }
  return product.description;
}

/** Resolves a brand showcase image path for a brand name. */
export function resolveBrandImage(brand: string): string {
  const key = normalizeBrandKey(brand);
  return BRAND_IMAGE_MAP[key] ?? DEFAULT_PRODUCT_IMAGE;
}

/** Resolves a product image URL from the database `photo` field, supporting remote URLs, `/assets/`, and proxied legacy `/google/drive/` paths. */
export function resolveProductImage(
  product: Pick<PublicProduct, "photo" | "brand">,
  apiBaseUrl?: string,
): string {
  const photo = product.photo.trim();
  if (photo && !photo.includes("ninguna-foto-de-producto")) {
    if (
      photo.startsWith("http://") ||
      photo.startsWith("https://") ||
      photo.startsWith("/assets/")
    ) {
      return photo;
    }
    if (
      photo.startsWith("/google/drive/") ||
      photo.startsWith("/uploads/") ||
      photo.startsWith("/wp-uploads/")
    ) {
      const base = apiBaseUrl?.trim().replace(/\/+$/, "");
      return base ? `${base}${photo}` : photo;
    }
  }
  return resolveBrandImage(product.brand);
}

/** Returns the URL slug for a product's brand in the specified locale. */
export function getProductBrandSlug(
  product: Pick<PublicProduct, "brand" | "translations">,
  locale: Locale = "es",
): string {
  return slugifyText(getLocalizedProductBrand(product, locale));
}

/** Returns the canonical brand category subpage href for a product or brand tab. */
export function getProductBrandHref(
  target:
    Pick<PublicProduct, "brand" | "translations"> | Pick<ProductBrandTab, "esSlug" | "enSlug">,
  locale: Locale = "es",
): string {
  const slug =
    "esSlug" in target
      ? locale === "en"
        ? target.enSlug
        : target.esSlug
      : getProductBrandSlug(target, locale);
  return `${getProductsBasePath(locale)}/${slug}`;
}

/** Returns a deterministic, collision-safe SEO slug for a product within its brand catalog for the given locale. */
export function getProductSlug(
  product: Pick<PublicProduct, "id" | "title" | "brand" | "translations">,
  allProducts: readonly Pick<PublicProduct, "id" | "title" | "brand" | "translations">[] = [],
  locale: Locale = "es",
): string {
  const localizedTitle = getLocalizedProductTitle(product, locale);
  const baseSlug = slugifyText(localizedTitle) || slugifyText(product.id);
  const brandSlug = getProductBrandSlug(product, locale);
  const duplicates = allProducts.filter((other) => {
    const otherTitle = getLocalizedProductTitle(other, locale);
    return (
      getProductBrandSlug(other, locale) === brandSlug &&
      (slugifyText(otherTitle) || slugifyText(other.id)) === baseSlug
    );
  });
  if (duplicates.length > 1) {
    return `${baseSlug}-${slugifyText(product.id)}`;
  }
  return baseSlug;
}

/** Returns the canonical SEO path for a product detail page in the given locale. */
export function getProductHref(
  product: Pick<PublicProduct, "id" | "title" | "brand" | "translations">,
  allProducts: readonly Pick<PublicProduct, "id" | "title" | "brand" | "translations">[] = [],
  locale: Locale = "es",
): string {
  return `${getProductsBasePath(locale)}/${getProductBrandSlug(product, locale)}/${getProductSlug(product, allProducts, locale)}`;
}

/** Returns distinct product brand categories sorted by count descending. */
export function getProductBrandTabs(
  products: readonly PublicProduct[],
  locale: Locale = "es",
): ProductBrandTab[] {
  const buckets = new Map<
    string,
    { count: number; promoCount: number; requiresAuthCount: number; enBrand?: string }
  >();

  for (const product of products) {
    const brand = product.brand.trim() || product.brand;
    const entry = buckets.get(brand) ?? {
      count: 0,
      promoCount: 0,
      requiresAuthCount: 0,
      enBrand: product.translations?.en.brand,
    };
    entry.count += 1;
    if (!entry.enBrand && product.translations?.en.brand) {
      entry.enBrand = product.translations.en.brand;
    }
    if (
      product.price !== undefined &&
      product.promoPrice !== undefined &&
      product.promoPrice < product.price
    ) {
      entry.promoCount += 1;
    }
    if (product.priceRequiresAuth) {
      entry.requiresAuthCount += 1;
    }
    buckets.set(brand, entry);
  }

  return Array.from(buckets.entries())
    .map(([brand, info]) => {
      const esSlug = slugifyText(brand);
      const enSlug = slugifyText(info.enBrand ?? brand);
      return {
        brand,
        displayBrand: locale === "en" && info.enBrand ? info.enBrand : brand,
        slug: locale === "en" ? enSlug : esSlug,
        esSlug,
        enSlug,
        count: info.count,
        promoCount: info.promoCount,
        requiresAuthCount: info.requiresAuthCount,
        image: resolveBrandImage(brand),
      };
    })
    .sort((a, b) => b.count - a.count || a.displayBrand.localeCompare(b.displayBrand));
}

/** Finds the brand tab metadata matching a URL slug in either locale. */
export function findProductBrandBySlug(
  products: readonly PublicProduct[],
  slug: string,
  locale: Locale = "es",
): ProductBrandTab | undefined {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return undefined;
  return getProductBrandTabs(products, locale).find(
    (tab) =>
      tab.slug === normalizedSlug || tab.esSlug === normalizedSlug || tab.enSlug === normalizedSlug,
  );
}

/** Finds a product matching brand and product URL slugs (checking active locale first, then alternate locale and ID). */
export function findProductBySlugs(
  products: readonly PublicProduct[],
  brandSlug: string,
  productSlug: string,
  locale: Locale = "es",
): PublicProduct | undefined {
  const normalizedBrand = brandSlug.trim().toLowerCase();
  const normalizedProduct = productSlug.trim().toLowerCase();
  if (!normalizedBrand || !normalizedProduct) return undefined;

  const altLocale: Locale = locale === "en" ? "es" : "en";

  const matchInLocale = (targetLocale: Locale) =>
    products.find((product) => {
      if (getProductBrandSlug(product, targetLocale) !== normalizedBrand) return false;
      return (
        getProductSlug(product, products, targetLocale) === normalizedProduct ||
        slugifyText(product.id) === normalizedProduct
      );
    });

  return matchInLocale(locale) ?? matchInLocale(altLocale);
}

/** Returns true when the current viewer is permitted to view the product price and a valid numeric price exists. */
export function isProductPriceVisible(
  product: Pick<PublicProduct, "brand" | "price" | "priceRequiresAuth">,
  authenticated: boolean,
): boolean {
  if (product.priceRequiresAuth && !authenticated) return false;
  if (!canViewProductPrice({ brand: product.brand }, authenticated)) return false;
  return typeof product.price === "number" && product.price > 0;
}
