import type { PublicProduct } from "@in-and-out/domain";
import { Show } from "solid-js";
import { getLocalizedItemPromotionTitle } from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";

export interface ProductDetailArticleProps {
  product: PublicProduct;
  brandHref: string;
  displayTitle: string;
  displayBrand: string;
  displayCategory: string;
  displayQuantity: string;
  cleanDescription: string;
  imgSrc: string;
  showPrice: boolean;
  effectivePrice: number;
  hasPromo: boolean;
  isAuthenticated: boolean;
  isInCart: boolean;
  loginRedirectHref: string;
  onImageError: () => void;
  onAddToCart: () => void;
}

interface ProductDetailPricingBarProps {
  product: PublicProduct;
  showPrice: boolean;
  effectivePrice: number;
  hasPromo: boolean;
  isAuthenticated: boolean;
  isInCart: boolean;
  loginRedirectHref: string;
  onAddToCart: () => void;
}

function ProductDetailPricingBar(props: ProductDetailPricingBarProps) {
  const { t } = useLocale();

  return (
    <div class="mt-8 border-t border-stone-200 pt-6">
      <Show
        when={props.showPrice}
        fallback={
          <Show
            when={props.product.priceRequiresAuth && !props.isAuthenticated}
            fallback={
              <div class="text-base font-semibold text-[#7d7d7d] italic">
                {t(COPY.productsPage.priceConsultOnly)}
              </div>
            }
          >
            <div class="flex flex-col justify-between gap-4 rounded-2xl border border-[#111111]/10 bg-[#f7f7f6] p-5 sm:flex-row sm:items-center">
              <div>
                <div class="text-xs font-bold tracking-wider text-[#36671b] uppercase">
                  {t(COPY.productsPage.membersOnlyBadge)}
                </div>
                <p class="mt-1 text-sm text-[#555555]">{t(COPY.productsPage.signInForPriceDesc)}</p>
              </div>
              <a
                href={props.loginRedirectHref}
                class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
              >
                {t(COPY.productsPage.signInCta)} →
              </a>
            </div>
          </Show>
        }
      >
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="flex items-baseline gap-3">
            <span class="font-display text-3xl font-bold text-[#111111] tabular-nums md:text-4xl">
              {formatEuroPrice(props.effectivePrice)}
            </span>
            <Show when={props.hasPromo && props.product.price !== undefined}>
              <span class="text-base text-[#7d7d7d] tabular-nums line-through">
                {formatEuroPrice(props.product.price ?? 0)}
              </span>
            </Show>
          </div>

          <button
            type="button"
            onClick={() => props.onAddToCart()}
            class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
              props.isInCart
                ? "bg-[#d3edc4] text-[#36671b]"
                : "bg-[#56ab29] text-white hover:bg-[#36671b]"
            }`}
          >
            {props.isInCart ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
          </button>
        </div>
      </Show>
    </div>
  );
}

export function ProductDetailArticle(props: ProductDetailArticleProps) {
  const { locale, t } = useLocale();

  return (
    <article class="grid grid-cols-1 gap-3 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:gap-8 md:p-10 lg:grid-cols-12">
      <div class="relative overflow-hidden rounded-2xl bg-[#f7f7f6] lg:col-span-5">
        <img
          src={props.imgSrc}
          alt={props.displayTitle}
          onError={() => props.onImageError()}
          class="aspect-square h-full w-full object-contain p-6"
        />
        <div class="absolute top-4 left-4 flex flex-wrap gap-2">
          <a
            href={props.brandHref}
            class="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#36671b] backdrop-blur-xs transition-colors hover:bg-white"
          >
            {props.displayBrand}
          </a>
          <Show when={props.hasPromo}>
            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-xs font-bold text-[#111111] uppercase">
              {getLocalizedItemPromotionTitle(props.product, locale()) ??
                t(COPY.productsPage.inPromo)}
            </span>
          </Show>
        </div>
      </div>

      <div class="flex flex-col justify-between lg:col-span-7">
        <div>
          <a
            href={props.brandHref}
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
          >
            <span aria-hidden="true">←</span>
            <span>{props.displayBrand}</span>
          </a>

          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
            {props.displayTitle}
          </h1>

          <p class="mt-5 text-sm leading-relaxed text-[#555555] md:text-base">
            {props.cleanDescription || t(COPY.productsPage.defaultProductDesc)}
          </p>

          <dl class="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.productsPage.brandLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111]">{props.displayBrand}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.productsPage.quantityLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
                {props.displayQuantity || "—"}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {t(COPY.productsPage.categoryLabel)}
              </dt>
              <dd class="mt-1 text-sm font-bold text-[#111111]">
                {props.displayCategory || t(COPY.productsPage.inStockOnline)}
              </dd>
            </div>
          </dl>
        </div>

        <ProductDetailPricingBar
          product={props.product}
          showPrice={props.showPrice}
          effectivePrice={props.effectivePrice}
          hasPromo={props.hasPromo}
          isAuthenticated={props.isAuthenticated}
          isInCart={props.isInCart}
          loginRedirectHref={props.loginRedirectHref}
          onAddToCart={props.onAddToCart}
        />
      </div>
    </article>
  );
}
