import { For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { TreatmentTypeTab } from "../treatmentHelpers";
import { scrollElementBy } from "./bookingSchedule";

export interface TreatmentSearchDockProps {
  searchQuery: string;
  filteredCount: number;
  onlineCount: number;
  activeCategory: string;
  categoryTabs: TreatmentTypeTab[];
  onSearchInput: (query: string) => void;
  onSelectCategory: (category: string) => void;
}

export function TreatmentSearchDock(props: TreatmentSearchDockProps) {
  const { t } = useLocale();
  let categoryStripRef: HTMLDivElement | undefined;

  return (
    <div class="mt-4 rounded-2xl bg-[#111111] p-3 text-white shadow-sm sm:mt-5 sm:p-4">
      <div class="relative">
        <svg
          class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#d3ff00]"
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
          placeholder={t(COPY.booking.searchPlaceholder)}
          aria-label={t(COPY.booking.searchPlaceholder)}
          class="w-full rounded-xl border border-white/15 bg-white/10 py-2.5 pr-16 pl-10 text-sm text-white transition-colors placeholder:text-stone-400 focus:border-[#d3ff00] focus:bg-white/15 focus:outline-none"
        />
        <Show when={props.searchQuery.trim().length > 0}>
          <div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
            <span class="rounded-full bg-[#d3ff00]/20 px-2 py-0.5 text-[10px] font-bold text-[#d3ff00] tabular-nums">
              {props.filteredCount}
            </span>
            <button
              type="button"
              onClick={() => props.onSearchInput("")}
              aria-label={t(COPY.nav.searchClose)}
              class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-stone-200 transition-colors hover:bg-white/25 hover:text-white"
            >
              ×
            </button>
          </div>
        </Show>
      </div>

      <Suspense>
        <Show when={props.categoryTabs.length > 0}>
          <div class="mt-2.5 flex items-center gap-1.5">
            <Show when={props.categoryTabs.length > 4}>
              <button
                type="button"
                onClick={() => scrollElementBy(categoryStripRef, -220)}
                aria-label="Scroll categories left"
                class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/8 text-xs text-stone-200 transition-colors hover:bg-white/20 hover:text-white sm:inline-flex"
              >
                ‹
              </button>
            </Show>
            <div
              ref={categoryStripRef}
              class="flex flex-1 [scrollbar-width:none] items-center gap-1.5 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden"
            >
              <button
                type="button"
                onClick={() => props.onSelectCategory("all")}
                class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  props.activeCategory === "all"
                    ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                    : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                }`}
              >
                {t(COPY.booking.allCategories)}{" "}
                <span class="tabular-nums opacity-75">({props.onlineCount})</span>
              </button>
              <For each={props.categoryTabs}>
                {(tab) => (
                  <button
                    type="button"
                    onClick={() => props.onSelectCategory(tab.type)}
                    class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                      props.activeCategory === tab.type
                        ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                        : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                    }`}
                  >
                    {tab.displayType} <span class="tabular-nums opacity-70">({tab.count})</span>
                  </button>
                )}
              </For>
            </div>
            <Show when={props.categoryTabs.length > 4}>
              <button
                type="button"
                onClick={() => scrollElementBy(categoryStripRef, 220)}
                aria-label="Scroll categories right"
                class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/8 text-xs text-stone-200 transition-colors hover:bg-white/20 hover:text-white sm:inline-flex"
              >
                ›
              </button>
            </Show>
          </div>
        </Show>
      </Suspense>
    </div>
  );
}
