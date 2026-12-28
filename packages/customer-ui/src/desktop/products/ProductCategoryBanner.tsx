import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getProductsBasePath, type ProductBrandTab } from "../productHelpers";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface ProductCategoryBannerProps {
  activeBrand?: ProductBrandTab;
}

export function ProductCategoryBanner(props: ProductCategoryBannerProps) {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner seasonalHost class="py-12 md:py-14">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-[#3b5233]"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getProductsBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.productsPage.title)}
          </a>
          <Show when={props.activeBrand}>
            {(brand) => (
              <>
                <span aria-hidden="true">/</span>
                <span class="font-semibold text-[#2d6912]">{brand().displayBrand}</span>
              </>
            )}
          </Show>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <a
              href={getProductsBasePath(locale())}
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d6912] transition-colors hover:text-[#142010]"
            >
              <span aria-hidden="true">←</span>
              <span>{t(COPY.productsPage.backToShop)}</span>
            </a>
            <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {props.activeBrand?.displayBrand ?? t(COPY.productsPage.title)}
            </h1>
          </div>

          <Show when={props.activeBrand}>
            {(brand) => (
              <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
                <span class="inline-flex items-center gap-2 rounded-full border border-[#1c2e16]/12 bg-white/75 px-4 py-2 text-xs font-semibold text-[#142010] shadow-2xs backdrop-blur-md">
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
    </PageHeroBanner>
  );
}
