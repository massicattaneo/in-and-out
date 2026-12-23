import type { PublicProduct } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { useCart } from "./cartStore";
import { productToCartItem } from "./cartHelpers";
import { getLocalizedItemPromotionTitle } from "./highlightHelpers";
import { COPY, useLocale } from "./i18n";
import {
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductDescription,
  getLocalizedProductQuantity,
  getLocalizedProductTitle,
  getProductBrandHref,
  getProductHref,
  isProductPriceVisible,
  resolveBrandImage,
  resolveProductImage,
} from "./productHelpers";
import { useProducts } from "./productsStore";
import { formatEuroPrice, formatTreatmentDescription, getLoginBasePath } from "./treatmentHelpers";

export interface ProductCardProps {
  product: PublicProduct;
  rank?: number;
  class?: string;
}

interface ProductCardMediaProps {
  product: PublicProduct;
  rank?: number;
  productHref: string;
  imgSrc: string;
  displayTitle: string;
  hasPromo: boolean;
  authenticated: boolean;
  onImageError: () => void;
}

function ProductCardMedia(props: ProductCardMediaProps) {
  const { locale, t } = useLocale();

  return (
    <a href={props.productHref} class="relative block aspect-[4/3] overflow-hidden bg-[#f7f7f6]">
      <img
        src={props.imgSrc}
        alt={props.displayTitle}
        loading="lazy"
        decoding="async"
        onError={() => props.onImageError()}
        class="card-photo-zoom h-full w-full object-contain p-4"
      />
      <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
        <Show when={props.rank !== undefined}>
          <span class="rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-semibold text-[#d3ff00] tabular-nums">
            {t(COPY.productsPage.bestSellerBadge)} #{props.rank}
          </span>
        </Show>
        <Show when={props.hasPromo}>
          <span class="rounded-full bg-[#d3ff00] px-2.5 py-0.5 text-[11px] font-bold text-[#111111] uppercase">
            {getLocalizedItemPromotionTitle(props.product, locale()) ??
              t(COPY.productsPage.inPromo)}
          </span>
        </Show>
        <Show when={props.product.priceRequiresAuth && !props.authenticated}>
          <span class="rounded-full bg-[#111111]/85 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
            {t(COPY.productsPage.membersOnlyBadge)}
          </span>
        </Show>
      </div>
    </a>
  );
}

interface ProductCardFooterProps {
  product: PublicProduct;
  showPrice: boolean;
  hasPromo: boolean;
  effectivePrice: number;
  authenticated: boolean;
  inCart: boolean;
  imgSrc: string;
  loginRedirectHref: string;
  onAddToCart: () => void;
}

function ProductCardFooter(props: ProductCardFooterProps) {
  const { t } = useLocale();

  return (
    <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-5 pt-3.5 pb-5">
      <Show
        when={props.showPrice}
        fallback={
          <Show
            when={props.product.priceRequiresAuth && !props.authenticated}
            fallback={
              <span class="text-xs font-semibold text-[#7d7d7d] italic">
                {t(COPY.productsPage.priceConsultOnly)}
              </span>
            }
          >
            <div class="flex w-full items-center justify-between gap-2">
              <span class="text-xs font-medium text-[#7d7d7d]">
                {t(COPY.productsPage.priceMembersOnly)}
              </span>
              <a
                href={props.loginRedirectHref}
                class="inline-flex shrink-0 items-center rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
              >
                {t(COPY.productsPage.signInForPrice)}
              </a>
            </div>
          </Show>
        }
      >
        <div class="flex items-baseline gap-2">
          <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.effectivePrice)}
          </span>
          <Show when={props.hasPromo}>
            <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
              {formatEuroPrice(props.product.price!)}
            </span>
          </Show>
        </div>

        <button
          type="button"
          onClick={() => props.onAddToCart()}
          data-product-photo={props.imgSrc}
          class={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
            props.inCart
              ? "bg-[#d3edc4] text-[#36671b]"
              : "bg-[#111111] text-white hover:bg-[#56ab29]"
          }`}
        >
          {props.inCart ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
        </button>
      </Show>
    </div>
  );
}

/** Displays a single public skincare product card with DB image, brand/detail links, extensible price visibility gate, and add-to-bag action. */
export function ProductCard(props: ProductCardProps) {
  const { locale } = useLocale();
  const auth = useAuth();
  const { addItem, items } = useCart();
  const { products } = useProducts();
  const platform = useCustomerPlatform();

  const resolvedSrc = () => resolveProductImage(props.product, platform().apiBaseUrl);
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());
  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const displayTitle = () => getLocalizedProductTitle(props.product, locale());
  const displayBrand = () => getLocalizedProductBrand(props.product, locale());
  const displayCategory = () => getLocalizedProductCategory(props.product, locale());
  const displayQuantity = () => getLocalizedProductQuantity(props.product, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedProductDescription(props.product, locale()));
  const brandHref = () => getProductBrandHref(props.product, locale());
  const productHref = () => getProductHref(props.product, products(), locale());

  const showPrice = () => isProductPriceVisible(props.product, auth.authenticated());
  const effectivePrice = () => props.product.promoPrice ?? props.product.price ?? 0;
  const hasPromo = () =>
    showPrice() &&
    props.product.price !== undefined &&
    props.product.promoPrice !== undefined &&
    props.product.promoPrice < props.product.price;
  const inCart = () => items().some((item) => item.id === props.product.id);
  const loginRedirectHref = () =>
    `${getLoginBasePath(locale())}?redirect=${encodeURIComponent(productHref())}`;

  const handleImageError = () => {
    const fallback = resolveBrandImage(props.product.brand);
    if (imgSrc() !== fallback) {
      setImgSrc(fallback);
    }
  };

  const handleAddToCart = () => {
    if (!showPrice()) return;
    addItem(
      productToCartItem(props.product, platform().apiBaseUrl, auth.authenticated(), imgSrc()),
    );
  };

  return (
    <article
      class={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-black/8 bg-white shadow-2xs transition-shadow hover:shadow-sm ${props.class ?? ""}`}
    >
      <div>
        <ProductCardMedia
          product={props.product}
          rank={props.rank}
          productHref={productHref()}
          imgSrc={imgSrc()}
          displayTitle={displayTitle()}
          hasPromo={hasPromo()}
          authenticated={auth.authenticated()}
          onImageError={handleImageError}
        />

        <div class="p-5 pb-0">
          <div class="flex items-center justify-between gap-2 text-[11px] font-semibold">
            <div class="flex flex-wrap items-center gap-1.5">
              <a
                href={brandHref()}
                class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[#36671b] transition-colors hover:bg-[#d3edc4]"
              >
                {displayBrand()}
              </a>
              <Show when={displayCategory()}>
                <span class="text-[#7d7d7d]">{displayCategory()}</span>
              </Show>
            </div>
            <Show when={displayQuantity()}>
              <span class="shrink-0 text-[#7d7d7d] tabular-nums">{displayQuantity()}</span>
            </Show>
          </div>

          <a href={productHref()} class="group/card mt-3 block">
            <h3 class="text-base font-bold text-[#111111] transition-colors group-hover/card:text-[#36671b]">
              {displayTitle()}
            </h3>
            <Show when={cleanDescription().length > 0}>
              <p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#7d7d7d]">
                {cleanDescription()}
              </p>
            </Show>
          </a>
        </div>
      </div>

      <ProductCardFooter
        product={props.product}
        showPrice={showPrice()}
        hasPromo={hasPromo()}
        effectivePrice={effectivePrice()}
        authenticated={auth.authenticated()}
        inCart={inCart()}
        imgSrc={imgSrc()}
        loginRedirectHref={loginRedirectHref()}
        onAddToCart={handleAddToCart}
      />
    </article>
  );
}
