import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { BonusCategoryTab } from "./bonusesCatalog";

export interface BonusesFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  categories: readonly BonusCategoryTab[];
  totalCount: number;
}

export function BonusesFilterBar(props: BonusesFilterBarProps) {
  const { t } = useLocale();

  return (
    <div class="flex flex-col gap-4 rounded-3xl border border-black/8 bg-white p-5 shadow-2xs">
      <div class="flex items-center gap-3 rounded-2xl border border-black/10 bg-[#f7f7f6] px-4 py-2.5 focus-within:border-[#56ab29] focus-within:bg-white">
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
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder={t(COPY.bonusesPage.searchPlaceholder)}
          aria-label={t(COPY.bonusesPage.searchPlaceholder)}
          class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
        />
        <Show when={props.searchQuery.trim().length > 0}>
          <button
            type="button"
            onClick={() => props.onSearchChange("")}
            aria-label={t(COPY.nav.searchClose)}
            class="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold text-[#7d7d7d] hover:bg-black/5 hover:text-[#111111]"
          >
            ×
          </button>
        </Show>
      </div>

      <Show when={props.categories.length > 1}>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => props.onCategoryChange("all")}
            aria-pressed={props.selectedCategory === "all"}
            class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              props.selectedCategory === "all"
                ? "bg-[#111111] text-white"
                : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
            }`}
          >
            {t(COPY.bonusesPage.allFilter)} ({props.totalCount})
          </button>
          <For each={props.categories}>
            {(cat) => {
              const active = () => props.selectedCategory === cat.key;
              return (
                <button
                  type="button"
                  onClick={() => props.onCategoryChange(cat.key)}
                  aria-pressed={active()}
                  class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active()
                      ? "bg-[#111111] text-white"
                      : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
                  }`}
                >
                  {cat.label} ({cat.count})
                </button>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}
