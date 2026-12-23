import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getProductsBasePath, type ProductBrandTab } from "../productHelpers";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface ProductCategoryBannerProps {
  activeBrand?: ProductBrandTab;
}

export function ProductCategoryBanner(props: ProductCategoryBannerProps) {
  const { locale, t } = useLocale();

  return (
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
          <Show when={props.activeBrand}>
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
              {props.activeBrand?.displayBrand ?? t(COPY.productsPage.title)}
            </h1>
          </div>

          <Show when={props.activeBrand}>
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
  );
}
