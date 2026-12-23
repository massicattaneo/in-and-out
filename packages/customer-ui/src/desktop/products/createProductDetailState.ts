import type { PublicProduct } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth } from "../authStore";
import { productToCartItem } from "../cartHelpers";
import { useCart, type CartItem } from "../cartStore";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import {
  findProductBrandBySlug,
  findProductBySlugs,
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductDescription,
  getLocalizedProductQuantity,
  getLocalizedProductTitle,
  getProductHref,
  getProductsBasePath,
  isProductPriceVisible,
  resolveBrandImage,
  resolveProductImage,
  type ProductBrandTab,
} from "../productHelpers";
import { useProducts } from "../productsStore";
import { formatTreatmentDescription, getLoginBasePath } from "../treatmentHelpers";
import {
  buildProductSchemaJsonLd,
  buildProductSeoDescription,
  DEFAULT_PRODUCT_DETAIL_IMAGE,
  hasProductPromotion,
  selectRelatedProducts,
} from "./productDetailSeo";

export interface ProductDetailStateSourceProps {
  categorySlug?: string;
  productSlug?: string;
  products?: PublicProduct[];
}

function createProductCopyMemos(params: {
  product: Accessor<PublicProduct | undefined>;
  brandTab: Accessor<ProductBrandTab | undefined>;
  locale: Accessor<Locale>;
}) {
  const displayTitle = () => {
    const current = params.product();
    return current ? getLocalizedProductTitle(current, params.locale()) : "";
  };
  const displayBrand = () => {
    const current = params.product();
    return current
      ? getLocalizedProductBrand(current, params.locale())
      : (params.brandTab()?.displayBrand ?? "");
  };
  const displayCategory = () => {
    const current = params.product();
    return current ? getLocalizedProductCategory(current, params.locale()) : "";
  };
  const displayQuantity = () => {
    const current = params.product();
    return current ? getLocalizedProductQuantity(current, params.locale()) : "";
  };
  const cleanDescription = () => {
    const current = params.product();
    return current
      ? formatTreatmentDescription(getLocalizedProductDescription(current, params.locale()))
      : "";
  };

  return {
    displayTitle,
    displayBrand,
    displayCategory,
    displayQuantity,
    cleanDescription,
  };
}

function createProductImageState(params: {
  product: Accessor<PublicProduct | undefined>;
  apiBaseUrl: Accessor<string | undefined>;
}) {
  const resolvedSrc = () => {
    const current = params.product();
    return current
      ? resolveProductImage(current, params.apiBaseUrl())
      : DEFAULT_PRODUCT_DETAIL_IMAGE;
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const handleImageError = () => {
    const current = params.product();
    if (!current) return;
    const fallback = resolveBrandImage(current.brand);
    if (imgSrc() !== fallback) {
      setImgSrc(fallback);
    }
  };

  return { resolvedSrc, imgSrc, handleImageError };
}

function createProductSeoMemos(params: {
  product: Accessor<PublicProduct | undefined>;
  products: Accessor<PublicProduct[]>;
  categorySlug: Accessor<string>;
  productSlug: Accessor<string>;
  displayTitle: Accessor<string>;
  displayBrand: Accessor<string>;
  displayCategory: Accessor<string>;
  cleanDescription: Accessor<string>;
  resolvedSrc: Accessor<string>;
  authenticated: Accessor<boolean>;
  locale: Accessor<Locale>;
  t: (text: LocalizedText) => string;
}) {
  const seoDescription = () => {
    const current = params.product();
    if (!current) return params.t(COPY.productsPage.subtitle);
    return buildProductSeoDescription({
      title: params.displayTitle(),
      brand: params.displayBrand(),
      cleanDescription: params.cleanDescription(),
      locale: params.locale(),
    });
  };

  const canonicalPath = () => {
    const current = params.product();
    if (!current) {
      return `${getProductsBasePath(params.locale())}/${params.categorySlug()}/${params.productSlug()}`;
    }
    return getProductHref(current, params.products(), params.locale());
  };

  const jsonLd = createMemo(() => {
    const current = params.product();
    if (!current) return undefined;
    return buildProductSchemaJsonLd({
      product: current,
      title: params.displayTitle(),
      brand: params.displayBrand(),
      category: params.displayCategory(),
      description: seoDescription(),
      image: params.resolvedSrc(),
      priceAllowed: isProductPriceVisible(current, params.authenticated()),
    });
  });

  return { seoDescription, canonicalPath, jsonLd };
}

function createProductPricingState(params: {
  product: Accessor<PublicProduct | undefined>;
  authenticated: Accessor<boolean>;
  canonicalPath: Accessor<string>;
  locale: Accessor<Locale>;
  apiBaseUrl: Accessor<string | undefined>;
  imgSrc: Accessor<string>;
  items: Accessor<CartItem[]>;
  addItem: (item: Omit<CartItem, "quantity">) => void;
}) {
  const showPrice = () => {
    const current = params.product();
    return current ? isProductPriceVisible(current, params.authenticated()) : false;
  };
  const effectivePrice = () => {
    const current = params.product();
    return current ? (current.promoPrice ?? current.price ?? 0) : 0;
  };
  const hasPromo = () => hasProductPromotion(params.product(), showPrice());
  const isInCart = () => {
    const current = params.product();
    return current ? params.items().some((item) => item.id === current.id) : false;
  };
  const loginRedirectHref = () =>
    `${getLoginBasePath(params.locale())}?redirect=${encodeURIComponent(params.canonicalPath())}`;

  const handleAddToCart = () => {
    const current = params.product();
    if (!current || !showPrice()) return;
    params.addItem(
      productToCartItem(current, params.apiBaseUrl(), params.authenticated(), params.imgSrc()),
    );
  };

  return {
    showPrice,
    effectivePrice,
    hasPromo,
    isInCart,
    loginRedirectHref,
    handleAddToCart,
  };
}

export function createProductDetailState(props: ProductDetailStateSourceProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const { addItem, items } = useCart();
  const productsStore = useProducts();
  const platform = useCustomerPlatform();

  const products = () => props.products ?? productsStore.products();
  const isLoading = () => (props.products ? false : productsStore.loading());
  const hasError = () => (props.products ? false : Boolean(productsStore.error()));
  const categorySlug = () => props.categorySlug ?? "";
  const productSlug = () => props.productSlug ?? "";

  const product = createMemo(() =>
    findProductBySlugs(products(), categorySlug(), productSlug(), locale()),
  );
  const brandTab = createMemo(() => findProductBrandBySlug(products(), categorySlug(), locale()));
  const relatedProducts = createMemo(() => selectRelatedProducts(product(), products()));

  const copyState = createProductCopyMemos({ product, brandTab, locale });
  const imageState = createProductImageState({
    product,
    apiBaseUrl: () => platform().apiBaseUrl,
  });
  const seoState = createProductSeoMemos({
    product,
    products,
    categorySlug,
    productSlug,
    ...copyState,
    resolvedSrc: imageState.resolvedSrc,
    authenticated: auth.authenticated,
    locale,
    t,
  });
  const pricingState = createProductPricingState({
    product,
    authenticated: auth.authenticated,
    canonicalPath: seoState.canonicalPath,
    locale,
    apiBaseUrl: () => platform().apiBaseUrl,
    imgSrc: imageState.imgSrc,
    items,
    addItem,
  });

  return {
    products,
    isLoading,
    hasError,
    refetch: () => productsStore.refetch(),
    authenticated: auth.authenticated,
    product,
    brandTab,
    relatedProducts,
    ...copyState,
    ...imageState,
    ...seoState,
    ...pricingState,
  };
}

export type ProductDetailState = ReturnType<typeof createProductDetailState>;
