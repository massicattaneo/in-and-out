import type { PublicProduct } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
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
    <PageHeroBanner seasonalHost class="py-10 md:py-12">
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
          <Show when={brandTarget()}>
            {(target) => (
              <>
                <span aria-hidden="true">/</span>
                <a
                  href={getProductBrandHref(target(), locale())}
                  class="transition-colors hover:text-[#142010]"
                >
                  {props.displayBrand}
                </a>
              </>
            )}
          </Show>
          <Show when={props.product}>
            <>
              <span aria-hidden="true">/</span>
              <span class="font-semibold text-[#2d6912]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>
      </div>
    </PageHeroBanner>
  );
}
