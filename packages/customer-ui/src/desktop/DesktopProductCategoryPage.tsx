import type { PublicProduct } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { ProductCard } from "./ProductCard";
import {
  findProductBrandBySlug,
  getLocalizedProductCategory,
  getLocalizedProductDescription,
  getLocalizedProductTitle,
  getProductBrandHref,
  getProductBrandTabs,
  getProductsBasePath,
} from "./productHelpers";
import { useProducts } from "./productsStore";
import { SeoHead } from "./seo";
import {
  formatTreatmentDescription,
  getLocaleBasePath,
  getLoginBasePath,
} from "./treatmentHelpers";

export interface DesktopProductCategoryPageProps {
  categorySlug?: string;
  products?: PublicProduct[];
}

function DesktopProductCategoryPageContent(props: DesktopProductCategoryPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const productsStore = useProducts();

  const [selectedSubCategory, setSelectedSubCategory] = createSignal("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  const products = () => props.products ?? productsStore.products();
  const isLoading = () => (props.products ? false : productsStore.loading());
  const hasError = () => (props.products ? false : Boolean(productsStore.error()));

  const brands = createMemo(() => getProductBrandTabs(products(), locale()));
  const activeBrand = createMemo(() =>
    findProductBrandBySlug(products(), props.categorySlug ?? "", locale()),
  );

  const brandProducts = createMemo(() => {
    const brand = activeBrand();
    if (!brand) return [];
    return products().filter((p) => (p.brand.trim() || p.brand) === brand.brand);
  });

  const subCategories = createMemo(() => {
    const activeLocale = locale();
    const map = new Map<string, number>();
    for (const p of brandProducts()) {
      const cat = getLocalizedProductCategory(p, activeLocale).trim();
      if (!cat) continue;
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  });

  const filteredProducts = createMemo(() => {
    const subCat = selectedSubCategory();
    const query = searchQuery().trim().toLowerCase();
    const activeLocale = locale();

    return brandProducts().filter((product) => {
      if (
        subCat !== "all" &&
        getLocalizedProductCategory(product, activeLocale).trim() !== subCat
      ) {
        return false;
      }
      if (!query) return true;
      const title = getLocalizedProductTitle(product, activeLocale).toLowerCase();
      const cat = getLocalizedProductCategory(product, activeLocale).toLowerCase();
      const desc = formatTreatmentDescription(
        getLocalizedProductDescription(product, activeLocale),
      ).toLowerCase();
      return (
        title.includes(query) ||
        cat.includes(query) ||
        desc.includes(query) ||
        product.title.toLowerCase().includes(query)
      );
    });
  });

  const hasAuthProtectedProducts = createMemo(() =>
    brandProducts().some((product) => product.priceRequiresAuth),
  );

  const loginHref = () => {
    const brand = activeBrand();
    const currentPath = brand
      ? getProductBrandHref(brand, locale())
      : getProductsBasePath(locale());
    return `${getLoginBasePath(locale())}?redirect=${encodeURIComponent(currentPath)}`;
  };

  return (
    <>
      <Show when={activeBrand()}>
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

      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-12 text-white md:py-14"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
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
            <Show when={activeBrand()}>
              {(brand) => (
                <>
                  <span aria-hidden="true">/</span>
                  <span class="text-[#d3ff00]">{brand().displayBrand}</span>
                </>
              )}
            </Show>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <a
                href={getProductsBasePath(locale())}
                class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d3ff00] transition-colors hover:text-white"
              >
                <span aria-hidden="true">←</span>
                <span>{t(COPY.productsPage.backToShop)}</span>
              </a>
              <h1 class="font-display mt-3 text-3xl font-bold tracking-tight uppercase md:text-5xl">
                {activeBrand()?.displayBrand ?? t(COPY.productsPage.title)}
              </h1>
            </div>

            <Show when={activeBrand()}>
              {(brand) => (
                <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
                  <span class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white">
                    <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                    <span>
                      {brand().count} {t(COPY.productsPage.productsCount)}
                    </span>
                  </span>
                  <Show when={brand().promoCount > 0}>
                    <span class="rounded-full bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white">
                      {brand().promoCount} {t(COPY.productsPage.inPromo)}
                    </span>
                  </Show>
                </div>
              )}
            </Show>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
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
            {/* Quick brand subpage switcher */}
            <Show when={brands().length > 0}>
              <div class="mb-6 flex flex-wrap gap-2">
                <a
                  href={getProductsBasePath(locale())}
                  class="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#555555] ring-1 ring-black/10 transition-colors hover:text-[#111111]"
                >
                  {t(COPY.productsPage.allFilter)} ({products().length})
                </a>
                <For each={brands()}>
                  {(tab) => {
                    const isActive = () => activeBrand()?.brand === tab.brand;
                    return (
                      <a
                        href={getProductBrandHref(tab, locale())}
                        aria-current={isActive() ? "page" : undefined}
                        onClick={() => {
                          setSelectedSubCategory("all");
                          setSearchQuery("");
                        }}
                        class={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          isActive()
                            ? "bg-[#111111] text-white"
                            : "bg-white text-[#555555] ring-1 ring-black/10 hover:text-[#111111]"
                        }`}
                      >
                        {tab.displayBrand} ({tab.count})
                      </a>
                    );
                  }}
                </For>
              </div>
            </Show>

            <Show
              when={activeBrand() && brandProducts().length > 0}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
                    {t(COPY.productsPage.brandNotFoundTitle)}
                  </h2>
                  <p class="mt-2 text-sm text-[#7d7d7d]">
                    {t(COPY.productsPage.brandNotFoundDesc)}
                  </p>
                  <a
                    href={getProductsBasePath(locale())}
                    class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    <span aria-hidden="true">←</span>
                    <span>{t(COPY.productsPage.backToShop)}</span>
                  </a>
                </div>
              }
            >
              {/* Members-only pricing banner for protected brands (e.g. Biologique Recherche) */}
              <Show when={hasAuthProtectedProducts() && !auth.authenticated()}>
                <div class="mb-6 flex flex-col justify-between gap-4 rounded-3xl border border-[#111111]/15 bg-[#111111] p-6 text-white md:flex-row md:items-center">
                  <div>
                    <span class="inline-block rounded-full bg-[#d3ff00] px-3 py-0.5 text-[11px] font-bold text-[#111111] uppercase">
                      {t(COPY.productsPage.membersOnlyBadge)}
                    </span>
                    <p class="mt-2 text-sm text-stone-200">
                      {t(COPY.productsPage.signInForPriceDesc)}
                    </p>
                  </div>
                  <a
                    href={loginHref()}
                    class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                  >
                    {t(COPY.productsPage.signInCta)} →
                  </a>
                </div>
              </Show>

              {/* Search & product type sub-filter when useful */}
              <Show when={brandProducts().length > 4 || subCategories().length > 1}>
                <div class="mb-6 flex flex-col gap-3 rounded-3xl border border-black/8 bg-white p-4 shadow-2xs">
                  <div class="flex items-center gap-3 rounded-2xl border border-black/10 bg-[#f7f7f6] px-4 py-2 focus-within:border-[#56ab29] focus-within:bg-white">
                    <svg
                      class="h-4 w-4 shrink-0 text-[#56ab29]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      aria-hidden="true"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.3-4.3" />
                    </svg>
                    <input
                      type="search"
                      value={searchQuery()}
                      onInput={(e) => setSearchQuery(e.currentTarget.value)}
                      placeholder={t(COPY.productsPage.searchPlaceholder)}
                      aria-label={t(COPY.productsPage.searchPlaceholder)}
                      class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
                    />
                  </div>

                  <Show when={subCategories().length > 1}>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSubCategory("all")}
                        aria-pressed={selectedSubCategory() === "all"}
                        class={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          selectedSubCategory() === "all"
                            ? "bg-[#111111] text-white"
                            : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
                        }`}
                      >
                        {t(COPY.productsPage.allCategoriesFilter)} ({brandProducts().length})
                      </button>
                      <For each={subCategories()}>
                        {(cat) => {
                          const active = () => selectedSubCategory() === cat.name;
                          return (
                            <button
                              type="button"
                              onClick={() => setSelectedSubCategory(cat.name)}
                              aria-pressed={active()}
                              class={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                                active()
                                  ? "bg-[#111111] text-white"
                                  : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
                              }`}
                            >
                              {cat.name} ({cat.count})
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </Show>
                </div>
              </Show>

              <Show
                when={filteredProducts().length > 0}
                fallback={
                  <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                    <p class="text-sm text-[#7d7d7d]">{t(COPY.productsPage.empty)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedSubCategory("all");
                      }}
                      class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                    >
                      {t(COPY.productsPage.resetFilters)}
                    </button>
                  </div>
                }
              >
                <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <For each={filteredProducts()}>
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
