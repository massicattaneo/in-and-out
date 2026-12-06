import type { PublicProduct } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { ProductCard } from "./ProductCard";
import {
  findProductBrandBySlug,
  findProductBySlugs,
  getLocalizedProductBrand,
  getLocalizedProductCategory,
  getLocalizedProductDescription,
  getLocalizedProductQuantity,
  getLocalizedProductTitle,
  getProductBrandHref,
  getProductHref,
  getProductsBasePath,
  isProductPriceVisible,
  resolveBrandImage,
  resolveProductImage,
} from "./productHelpers";
import { useProducts } from "./productsStore";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getLocaleBasePath,
  getLoginBasePath,
} from "./treatmentHelpers";

export interface DesktopProductDetailPageProps {
  categorySlug?: string;
  productSlug?: string;
  products?: PublicProduct[];
}

function DesktopProductDetailPageContent(props: DesktopProductDetailPageProps) {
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

  const relatedProducts = createMemo(() => {
    const current = product();
    if (!current) return [];
    const currentBrand = current.brand.trim() || current.brand;
    return products()
      .filter((p) => (p.brand.trim() || p.brand) === currentBrand && p.id !== current.id)
      .slice(0, 3);
  });

  const displayTitle = () => {
    const current = product();
    return current ? getLocalizedProductTitle(current, locale()) : "";
  };

  const displayBrand = () => {
    const current = product();
    return current ? getLocalizedProductBrand(current, locale()) : (brandTab()?.displayBrand ?? "");
  };

  const displayCategory = () => {
    const current = product();
    return current ? getLocalizedProductCategory(current, locale()) : "";
  };

  const displayQuantity = () => {
    const current = product();
    return current ? getLocalizedProductQuantity(current, locale()) : "";
  };

  const cleanDescription = () => {
    const current = product();
    if (!current) return "";
    return formatTreatmentDescription(getLocalizedProductDescription(current, locale()));
  };

  const seoDescription = () => {
    const current = product();
    if (!current) return t(COPY.productsPage.subtitle);
    const cleaned = cleanDescription();
    if (cleaned.length > 0) {
      return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
    }
    const title = displayTitle();
    const brand = displayBrand();
    return locale() === "en"
      ? `${title} by ${brand} · In&Out Belleza Málaga.`
      : `${title} de ${brand} · In&Out Belleza Málaga.`;
  };

  const canonicalPath = () => {
    const current = product();
    if (!current) return `${getProductsBasePath(locale())}/${categorySlug()}/${productSlug()}`;
    return getProductHref(current, products(), locale());
  };

  const resolvedSrc = () => {
    const current = product();
    return current
      ? resolveProductImage(current, platform().apiBaseUrl)
      : "/assets/images/product-serum.jpg";
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());
  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const showPrice = () => {
    const current = product();
    if (!current) return false;
    return isProductPriceVisible(current, auth.authenticated());
  };

  const effectivePrice = () => {
    const current = product();
    if (!current) return 0;
    return current.promoPrice ?? current.price ?? 0;
  };

  const hasPromo = () => {
    const current = product();
    if (!current || !showPrice()) return false;
    return (
      current.price !== undefined &&
      current.promoPrice !== undefined &&
      current.promoPrice < current.price
    );
  };

  const isInCart = () => {
    const current = product();
    if (!current) return false;
    return items().some((item) => item.id === current.id);
  };

  const loginRedirectHref = () =>
    `${getLoginBasePath(locale())}?redirect=${encodeURIComponent(canonicalPath())}`;

  const handleAddToCart = () => {
    const current = product();
    if (!current || !showPrice()) return;
    addItem({
      id: current.id,
      kind: "product",
      title: { es: current.title, en: getLocalizedProductTitle(current, "en") },
      subtitle: {
        es: [current.brand, current.quantity].filter(Boolean).join(" · "),
        en: [getLocalizedProductBrand(current, "en"), getLocalizedProductQuantity(current, "en")]
          .filter(Boolean)
          .join(" · "),
      },
      price: effectivePrice(),
      originalPrice: hasPromo() ? current.price : undefined,
      image: imgSrc(),
    });
  };

  const jsonLd = createMemo(() => {
    const current = product();
    if (!current) return undefined;
    const priceAllowed = isProductPriceVisible(current, auth.authenticated());
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: displayTitle(),
      brand: {
        "@type": "Brand",
        name: displayBrand(),
      },
      category: displayCategory() || undefined,
      description: seoDescription(),
      image: resolvedSrc(),
      ...(priceAllowed
        ? {
            offers: {
              "@type": "Offer",
              price: current.promoPrice ?? current.price,
              priceCurrency: "EUR",
              availability: "https://schema.org/InStock",
            },
          }
        : {}),
    };
  });

  return (
    <>
      <Show when={product()}>
        {(current) => (
          <SeoHead
            title={`${displayTitle()} · ${displayBrand()} | In&Out Belleza Málaga`}
            description={seoDescription()}
            canonicalPath={canonicalPath()}
            alternates={{
              es: getProductHref(current(), products(), "es"),
              en: getProductHref(current(), products(), "en"),
            }}
            image={resolvedSrc()}
            ogType="product"
            jsonLd={jsonLd()}
          />
        )}
      </Show>

      <section class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <a href={getProductsBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.productsPage.title)}
            </a>
            <Show when={product() || brandTab()}>
              <span aria-hidden="true">/</span>
              <a
                href={
                  product()
                    ? getProductBrandHref(product()!, locale())
                    : getProductBrandHref(brandTab()!, locale())
                }
                class="transition-colors hover:text-white"
              >
                {displayBrand()}
              </a>
            </Show>
            <Show when={product()}>
              <>
                <span aria-hidden="true">/</span>
                <span class="text-[#d3ff00]">{displayTitle()}</span>
              </>
            </Show>
          </nav>
        </div>
      </section>

      <section class="mx-auto max-w-7xl px-6 py-12 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.productsPage.error)}</p>
              <button
                type="button"
                onClick={() => productsStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.productsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || products().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.productsPage.loading)}
              </div>
            }
          >
            <Show
              when={product()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.productsPage.productNotFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">
                    {t(COPY.productsPage.productNotFoundDesc)}
                  </p>
                  <div class="mt-6 flex flex-wrap justify-center gap-3">
                    <Show when={brandTab()}>
                      {(brand) => (
                        <a
                          href={getProductBrandHref(brand(), locale())}
                          class="inline-flex items-center gap-2 rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                        >
                          <span aria-hidden="true">←</span>
                          <span>{brand().displayBrand}</span>
                        </a>
                      )}
                    </Show>
                    <a
                      href={getProductsBasePath(locale())}
                      class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                    >
                      <span>{t(COPY.productsPage.backToShop)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(current) => {
                const backBrandHref = () => getProductBrandHref(current(), locale());
                return (
                  <>
                    <article class="grid grid-cols-1 gap-8 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-10 lg:grid-cols-12">
                      <div class="relative overflow-hidden rounded-2xl bg-[#f7f7f6] lg:col-span-5">
                        <img
                          src={imgSrc()}
                          alt={displayTitle()}
                          onError={() => {
                            const fallback = resolveBrandImage(current().brand);
                            if (imgSrc() !== fallback) {
                              setImgSrc(fallback);
                            }
                          }}
                          class="aspect-square h-full w-full object-contain p-6"
                        />
                        <div class="absolute top-4 left-4 flex flex-wrap gap-2">
                          <a
                            href={backBrandHref()}
                            class="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#36671b] backdrop-blur-xs transition-colors hover:bg-white"
                          >
                            {displayBrand()}
                          </a>
                          <Show when={hasPromo()}>
                            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-xs font-bold text-[#111111] uppercase">
                              {current().promotionTitle ?? t(COPY.productsPage.inPromo)}
                            </span>
                          </Show>
                        </div>
                      </div>

                      <div class="flex flex-col justify-between lg:col-span-7">
                        <div>
                          <a
                            href={backBrandHref()}
                            class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
                          >
                            <span aria-hidden="true">←</span>
                            <span>{displayBrand()}</span>
                          </a>

                          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
                            {displayTitle()}
                          </h1>

                          <p class="mt-5 text-sm leading-relaxed text-[#555555] md:text-base">
                            {cleanDescription() || t(COPY.productsPage.defaultProductDesc)}
                          </p>

                          <dl class="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
                            <div>
                              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                {t(COPY.productsPage.brandLabel)}
                              </dt>
                              <dd class="mt-1 text-sm font-bold text-[#111111]">
                                {displayBrand()}
                              </dd>
                            </div>
                            <div>
                              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                {t(COPY.productsPage.quantityLabel)}
                              </dt>
                              <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
                                {displayQuantity() || "—"}
                              </dd>
                            </div>
                            <div>
                              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                {t(COPY.productsPage.categoryLabel)}
                              </dt>
                              <dd class="mt-1 text-sm font-bold text-[#111111]">
                                {displayCategory() || t(COPY.productsPage.inStockOnline)}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div class="mt-8 border-t border-stone-200 pt-6">
                          <Show
                            when={showPrice()}
                            fallback={
                              <Show
                                when={current().priceRequiresAuth && !auth.authenticated()}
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
                                    <p class="mt-1 text-sm text-[#555555]">
                                      {t(COPY.productsPage.signInForPriceDesc)}
                                    </p>
                                  </div>
                                  <a
                                    href={loginRedirectHref()}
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
                                  {formatEuroPrice(effectivePrice())}
                                </span>
                                <Show when={hasPromo()}>
                                  <span class="text-base text-[#7d7d7d] tabular-nums line-through">
                                    {formatEuroPrice(current().price!)}
                                  </span>
                                </Show>
                              </div>

                              <button
                                type="button"
                                onClick={handleAddToCart}
                                class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
                                  isInCart()
                                    ? "bg-[#d3edc4] text-[#36671b]"
                                    : "bg-[#56ab29] text-white hover:bg-[#36671b]"
                                }`}
                              >
                                {isInCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
                              </button>
                            </div>
                          </Show>
                        </div>
                      </div>
                    </article>

                    <Show when={relatedProducts().length > 0}>
                      <div class="mt-14">
                        <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
                          <div>
                            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                              {t(COPY.productsPage.relatedEyebrow)}
                            </p>
                            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                              {t(COPY.productsPage.relatedTitle)}
                            </h2>
                          </div>
                          <a
                            href={backBrandHref()}
                            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
                          >
                            {t(COPY.productsPage.viewBrand)} →
                          </a>
                        </div>

                        <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <For each={relatedProducts()}>
                            {(rel) => <ProductCard product={rel} />}
                          </For>
                        </div>
                      </div>
                    </Show>
                  </>
                );
              }}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedProductDetailPageContent(
  props: Omit<DesktopProductDetailPageProps, "categorySlug" | "productSlug">,
) {
  const params = useParams<{ categorySlug: string; productSlug: string }>();
  return (
    <DesktopProductDetailPageContent
      categorySlug={params.categorySlug ?? ""}
      productSlug={params.productSlug ?? ""}
      products={props.products}
    />
  );
}

/** SEO-ready individual product detail page displaying database photo, description, pricing visibility policy, bag action, and Schema.org Product JSON-LD. */
export function DesktopProductDetailPage(props: DesktopProductDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.productsPage.loading)}
          </div>
        }
      >
        <Show
          when={props.categorySlug !== undefined && props.productSlug !== undefined}
          fallback={<RoutedProductDetailPageContent products={props.products} />}
        >
          <DesktopProductDetailPageContent
            categorySlug={props.categorySlug}
            productSlug={props.productSlug}
            products={props.products}
          />
        </Show>
      </Suspense>
    </div>
  );
}
