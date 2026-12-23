import type { PublicProduct } from "@in-and-out/domain";
import type { Locale } from "../i18n";

export const DEFAULT_PRODUCT_DETAIL_IMAGE = "/assets/images/product-serum.jpg";

export function selectRelatedProducts(
  product: PublicProduct | undefined,
  products: readonly PublicProduct[],
): PublicProduct[] {
  if (!product) return [];
  const currentBrand = product.brand.trim() || product.brand;
  return products
    .filter((item) => (item.brand.trim() || item.brand) === currentBrand && item.id !== product.id)
    .slice(0, 3);
}

export function hasProductPromotion(
  product: PublicProduct | undefined,
  priceVisible: boolean,
): boolean {
  if (!product || !priceVisible) return false;
  return (
    product.price !== undefined &&
    product.promoPrice !== undefined &&
    product.promoPrice < product.price
  );
}

export function buildProductSeoDescription(params: {
  title: string;
  brand: string;
  cleanDescription: string;
  locale: Locale;
}): string {
  if (params.cleanDescription.length > 0) {
    return params.cleanDescription.length > 160
      ? `${params.cleanDescription.slice(0, 157).trimEnd()}...`
      : params.cleanDescription;
  }
  return params.locale === "en"
    ? `${params.title} by ${params.brand} · In&Out Belleza Málaga.`
    : `${params.title} de ${params.brand} · In&Out Belleza Málaga.`;
}

export function buildProductSchemaJsonLd(params: {
  product: PublicProduct;
  title: string;
  brand: string;
  category: string;
  description: string;
  image: string;
  priceAllowed: boolean;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: params.title,
    brand: {
      "@type": "Brand",
      name: params.brand,
    },
    category: params.category || undefined,
    description: params.description,
    image: params.image,
    ...(params.priceAllowed
      ? {
          offers: {
            "@type": "Offer",
            price: params.product.promoPrice ?? params.product.price,
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
          },
        }
      : {}),
  };
}
