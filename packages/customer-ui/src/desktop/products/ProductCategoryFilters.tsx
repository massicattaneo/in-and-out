import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { ProductSubCategoryCount } from "./createProductCategoryState";

export interface ProductCategoryFiltersProps {
  searchQuery: string;
  onSearchInput: (value: string) => void;
  selectedSubCategory: string;
  onSelectSubCategory: (subCategory: string) => void;
  subCategories: readonly ProductSubCategoryCount[];
  totalBrandProductCount: number;
}

export function ProductCategoryFilters(props: ProductCategoryFiltersProps) {
  const { t } = useLocale();

  return (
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
          value={props.searchQuery}
          onInput={(e) => props.onSearchInput(e.currentTarget.value)}
          placeholder={t(COPY.productsPage.searchPlaceholder)}
          aria-label={t(COPY.productsPage.searchPlaceholder)}
          class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
        />
      </div>

      <Show when={props.subCategories.length > 1}>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => props.onSelectSubCategory("all")}
            aria-pressed={props.selectedSubCategory === "all"}
            class={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              props.selectedSubCategory === "all"
                ? "bg-[#111111] text-white"
                : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
            }`}
          >
            {t(COPY.productsPage.allCategoriesFilter)} ({props.totalBrandProductCount})
          </button>
          <For each={props.subCategories}>
            {(cat) => {
              const active = () => props.selectedSubCategory === cat.name;
              return (
                <button
                  type="button"
                  onClick={() => props.onSelectSubCategory(cat.name)}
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
  );
}
