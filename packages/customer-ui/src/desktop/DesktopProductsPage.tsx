import type { PublicProduct } from "@in-and-out/domain";
import { createMemo, For, Show, Suspense } from "solid-js";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { ProductCard } from "./ProductCard";
import { getProductBrandHref, getProductBrandTabs, getProductsBasePath } from "./productHelpers";
import { useProducts } from "./productsStore";
import { SeoHead } from "./seo";
import { getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopProductsPageProps {
  products?: PublicProduct[];
  bestSellers?: PublicProduct[];
}

function DesktopProductsPageContent(props: DesktopProductsPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const productsStore = useProducts();

  const products = () => props.products ?? productsStore.products();
  const bestSellers = () => {
    if (props.bestSellers) return props.bestSellers.slice(0, 5);
    if (props.products) {
      return [...props.products].sort((a, b) => a.position - b.position).slice(0, 5);
    }
    return productsStore.bestSellers().slice(0, 5);
  };

  const isLoading = () => (props.products ? false : productsStore.loading());
  const hasError = () => (props.products ? false : Boolean(productsStore.error()));
  const brands = createMemo(() => getProductBrandTabs(products(), locale()));

  return (
    <>
      <SeoHead
        title={t(COPY.productsPage.seoTitle)}
        description={t(COPY.productsPage.seoDesc)}
        canonicalPath={getProductsBasePath(locale())}
        alternates={{ es: "/es/productos", en: "/en/products" }}
        image="/assets/images/product-serum.jpg"
      />
      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/10 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.productsPage.title)}</span>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                {t(COPY.productsPage.eyebrow)}
              </p>
              <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
                {t(COPY.productsPage.title)}
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
                {t(COPY.productsPage.subtitle)}
              </p>
            </div>

            <Show when={products().length > 0}>
              <div class="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white md:self-auto">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span>
                  {products().length} {t(COPY.productsPage.productsCount)}
                </span>
              </div>
            </Show>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-7xl px-2 sm:px-6 py-14 xl:px-8">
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
            when={!isLoading() || products().length > 0 || bestSellers().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.productsPage.loading)}
              </div>
            }
          >
            <Show
              when={products().length > 0 || bestSellers().length > 0}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                  {t(COPY.productsPage.empty)}
                </div>
              }
            >
              {/* Top 5 Best Sellers */}
              <Show when={bestSellers().length > 0}>
                <div>
                  <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                    <div>
                      <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                        {t(COPY.productsPage.bestSellersEyebrow)}
                      </p>
                      <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                        {t(COPY.productsPage.bestSellersTitle)}
                      </h2>
                    </div>
                    <p class="max-w-md text-sm text-[#7d7d7d]">
                      {t(COPY.productsPage.bestSellersSubtitle)}
                    </p>
                  </div>

                  <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
                    <For each={bestSellers()}>
                      {(product, index) => (
                        <ProductCard
                          product={product}
                          rank={index() + 1}
                          class={index() < 2 ? "lg:col-span-3" : "lg:col-span-2"}
                        />
                      )}
                    </For>
                  </div>
                </div>
              </Show>

              {/* Navigable Brand Categories */}
              <Show when={brands().length > 0}>
                <div id="brands" class="mt-16">
                  <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                    <div>
                      <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                        {t(COPY.productsPage.brandsSectionEyebrow)}
                      </p>
                      <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                        {t(COPY.productsPage.brandsSectionTitle)}
                      </h2>
                    </div>
                    <p class="max-w-md text-sm text-[#7d7d7d]">
                      {t(COPY.productsPage.brandsSectionSubtitle)}
                    </p>
                  </div>

                  <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    <For each={brands()}>
                      {(brand) => (
                        <a
                          href={getProductBrandHref(brand, locale())}
                          class="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-black/8 bg-white p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/40 hover:shadow-md"
                        >
                          <div class="flex items-start justify-between gap-3">
                            <img
                              src={brand.image}
                              alt={brand.displayBrand}
                              class="h-12 w-12 shrink-0 rounded-2xl bg-[#f7f7f6] object-contain p-1.5"
                            />
                            <div class="flex flex-wrap justify-end gap-1.5 text-[11px] font-semibold">
                              <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[#111111] tabular-nums">
                                {brand.count}
                              </span>
                              <Show when={brand.promoCount > 0}>
                                <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[#36671b]">
                                  {brand.promoCount} {t(COPY.productsPage.inPromo)}
                                </span>
                              </Show>
                              <Show when={brand.requiresAuthCount > 0 && !auth.authenticated()}>
                                <span class="rounded-full bg-[#111111] px-2.5 py-0.5 text-[#d3ff00]">
                                  {t(COPY.productsPage.membersOnlyBadge)}
                                </span>
                              </Show>
                            </div>
                          </div>

                          <div class="mt-5">
                            <h3 class="font-display text-lg font-bold tracking-tight text-[#111111] uppercase group-hover:text-[#36671b]">
                              {brand.displayBrand}
                            </h3>
                            <p class="mt-1 text-xs text-[#7d7d7d]">
                              {brand.count} {t(COPY.productsPage.productsCount)}
                            </p>
                          </div>

                          <div class="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-transform duration-200 group-hover:translate-x-1">
                            <span>{t(COPY.productsPage.viewBrand)}</span>
                            <span aria-hidden="true">→</span>
                          </div>
                        </a>
                      )}
                    </For>
                  </div>
                </div>
              </Show>
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

/** Dedicated products boutique catalog page showing the top 5 best sellers and navigable brand categories. */
export function DesktopProductsPage(props: DesktopProductsPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 sm:px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.productsPage.loading)}
          </div>
        }
      >
        <DesktopProductsPageContent {...props} />
      </Suspense>
    </div>
  );
}
