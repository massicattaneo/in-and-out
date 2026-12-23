import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getProductBrandHref, getProductsBasePath, type ProductBrandTab } from "../productHelpers";

export interface ProductBrandSwitcherProps {
  brands: readonly ProductBrandTab[];
  activeBrand?: ProductBrandTab;
  totalProductCount: number;
  onSelectBrand: () => void;
}

export function ProductBrandSwitcher(props: ProductBrandSwitcherProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.brands.length > 0}>
      <div class="mb-6 flex flex-wrap gap-2">
        <a
          href={getProductsBasePath(locale())}
          class="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#555555] ring-1 ring-black/10 transition-colors hover:text-[#111111]"
        >
          {t(COPY.productsPage.allFilter)} ({props.totalProductCount})
        </a>
        <For each={props.brands}>
          {(tab) => {
            const isActive = () => props.activeBrand?.brand === tab.brand;
            return (
              <a
                href={getProductBrandHref(tab, locale())}
                aria-current={isActive() ? "page" : undefined}
                onClick={() => props.onSelectBrand()}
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
  );
}
