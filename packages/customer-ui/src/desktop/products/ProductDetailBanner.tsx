import type { PublicProduct } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getProductBrandHref, getProductsBasePath, type ProductBrandTab } from "../productHelpers";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface ProductDetailBannerProps {
  product?: PublicProduct;
  brandTab?: ProductBrandTab;
  displayBrand: string;
  displayTitle: string;
}

export function ProductDetailBanner(props: ProductDetailBannerProps) {
  const { locale, t } = useLocale();
  const brandTarget = () => props.product ?? props.brandTab;

  return (
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12"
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
          <Show when={brandTarget()}>
            {(target) => (
              <>
                <span aria-hidden="true">/</span>
                <a
                  href={getProductBrandHref(target(), locale())}
                  class="transition-colors hover:text-white"
                >
                  {props.displayBrand}
                </a>
              </>
            )}
          </Show>
          <Show when={props.product}>
            <>
              <span aria-hidden="true">/</span>
              <span class="text-[#d3ff00]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>
      </div>
    </section>
  );
}
