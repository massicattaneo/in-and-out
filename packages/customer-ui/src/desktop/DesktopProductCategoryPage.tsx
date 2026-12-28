import type { PublicProduct } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { BotanicalSageBackdrop } from "./PageHeroBanner";
import { ProductCard } from "./ProductCard";
import { getProductBrandHref, getProductsBasePath } from "./productHelpers";
import { createProductCategoryState } from "./products/createProductCategoryState";
import { ProductBrandSwitcher } from "./products/ProductBrandSwitcher";
import { ProductCategoryBanner } from "./products/ProductCategoryBanner";
import { ProductCategoryFilters } from "./products/ProductCategoryFilters";
import { SeoHead } from "./seo";

export interface DesktopProductCategoryPageProps {
  categorySlug?: string;
  products?: PublicProduct[];
}

function BrandNotFoundCard() {
  const { locale, t } = useLocale();
  return (
    <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
      <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
        {t(COPY.productsPage.brandNotFoundTitle)}
      </h2>
      <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.productsPage.brandNotFoundDesc)}</p>
      <a
        href={getProductsBasePath(locale())}
        class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
      >
        <span aria-hidden="true">←</span>
        <span>{t(COPY.productsPage.backToShop)}</span>
      </a>
    </div>
  );
}

function MembersOnlyPricingBanner(props: { loginHref: string }) {
  const { t } = useLocale();
  return (
    <div class="relative mb-6 flex flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-6 text-[#142010] shadow-sm md:flex-row md:items-center">
      <BotanicalSageBackdrop />
      <div class="relative">
        <span class="inline-block rounded-full border border-[#56ab29]/25 bg-white/80 px-3 py-0.5 text-[11px] font-bold text-[#2d6912] uppercase backdrop-blur-md">
          {t(COPY.productsPage.membersOnlyBadge)}
        </span>
        <p class="mt-2 text-sm text-[#283823]">{t(COPY.productsPage.signInForPriceDesc)}</p>
      </div>
      <a
        href={props.loginHref}
        class="relative inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#36671b]"
      >
        {t(COPY.productsPage.signInCta)} →
      </a>
    </div>
  );
}

function DesktopProductCategoryPageContent(props: DesktopProductCategoryPageProps) {
  const { locale, t } = useLocale();
  const state = createProductCategoryState(props);

  return (
    <>
      <Show when={state.activeBrand()}>
        {(brand) => (
          <SeoHead
            title={`${brand().displayBrand} · ${t(COPY.productsPage.seoTitle)}`}
            description={`${brand().displayBrand}: ${brand().count} ${t(COPY.productsPage.productsCount)} · ${t(COPY.productsPage.subtitle)}`}
            canonicalPath={getProductBrandHref(brand(), locale())}
            alternates={{
              es: getProductBrandHref(brand(), "es"),
              en: getProductBrandHref(brand(), "en"),
            }}
            image={brand().image}
          />
        )}
      </Show>

      <ProductCategoryBanner activeBrand={state.activeBrand()} />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!state.hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.productsPage.error)}</p>
              <button
                type="button"
                onClick={() => state.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.productsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!state.isLoading() || state.products().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.productsPage.loading)}
              </div>
            }
          >
            <ProductBrandSwitcher
              brands={state.brands()}
              activeBrand={state.activeBrand()}
              totalProductCount={state.products().length}
              onSelectBrand={state.resetFilters}
            />

            <Show
              when={state.activeBrand() && state.brandProducts().length > 0}
              fallback={<BrandNotFoundCard />}
            >
              <Show when={state.hasAuthProtectedProducts() && !state.authenticated()}>
                <MembersOnlyPricingBanner loginHref={state.loginHref()} />
              </Show>

              <Show when={state.brandProducts().length > 4 || state.subCategories().length > 1}>
                <ProductCategoryFilters
                  searchQuery={state.searchQuery()}
                  onSearchInput={state.setSearchQuery}
                  selectedSubCategory={state.selectedSubCategory()}
                  onSelectSubCategory={state.setSelectedSubCategory}
                  subCategories={state.subCategories()}
                  totalBrandProductCount={state.brandProducts().length}
                />
              </Show>

              <Show
                when={state.filteredProducts().length > 0}
                fallback={
                  <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                    <p class="text-sm text-[#7d7d7d]">{t(COPY.productsPage.empty)}</p>
                    <button
                      type="button"
                      onClick={() => state.resetFilters()}
                      class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                    >
                      {t(COPY.productsPage.resetFilters)}
                    </button>
                  </div>
                }
              >
                <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <For each={state.filteredProducts()}>
                    {(product) => <ProductCard product={product} />}
                  </For>
                </div>
              </Show>
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedProductCategoryPageContent(
  props: Omit<DesktopProductCategoryPageProps, "categorySlug">,
) {
  const params = useParams<{ categorySlug: string }>();
  return (
    <DesktopProductCategoryPageContent
      categorySlug={params.categorySlug ?? ""}
      products={props.products}
    />
  );
}

/** Dedicated subpage displaying all products within a single selected skincare brand. */
export function DesktopProductCategoryPage(props: DesktopProductCategoryPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.productsPage.loading)}
          </div>
        }
      >
        <Show
          when={props.categorySlug !== undefined}
          fallback={<RoutedProductCategoryPageContent products={props.products} />}
        >
          <DesktopProductCategoryPageContent
            categorySlug={props.categorySlug}
            products={props.products}
          />
        </Show>
      </Suspense>
    </div>
  );
}
