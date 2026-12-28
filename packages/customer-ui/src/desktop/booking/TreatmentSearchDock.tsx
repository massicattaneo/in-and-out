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
    <div class="mt-4 rounded-2xl border border-[#1c2e16]/12 bg-[linear-gradient(125deg,#f3f9f1_0%,#e5f2e0_55%,#d5e8cd_100%)] p-3 text-[#142010] shadow-xs sm:mt-5 sm:p-4">
      <div class="relative">
        <svg
          class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#2d6912]"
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
          class="w-full rounded-xl border border-[#1c2e16]/12 bg-white/90 py-2.5 pr-16 pl-10 text-sm text-[#142010] shadow-2xs transition-colors placeholder:text-[#5b7152] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
        <Show when={props.searchQuery.trim().length > 0}>
          <div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
            <span class="rounded-full bg-[#e3f2da] px-2 py-0.5 text-[10px] font-bold text-[#2d6912] tabular-nums">
              {props.filteredCount}
            </span>
            <button
              type="button"
              onClick={() => props.onSearchInput("")}
              aria-label={t(COPY.nav.searchClose)}
              class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-[#1c2e16]/8 text-xs font-bold text-[#283823] transition-colors hover:bg-[#1c2e16]/15 hover:text-[#142010]"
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
                class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#1c2e16]/12 bg-white/75 text-xs text-[#283823] transition-colors hover:bg-white hover:text-[#142010] sm:inline-flex"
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
                    ? "bg-[#56ab29] text-white shadow-xs"
                    : "border border-[#1c2e16]/12 bg-white/75 text-[#283823] hover:bg-white hover:text-[#142010]"
                }`}
              >
                {t(COPY.booking.allCategories)}{" "}
                <span class="tabular-nums opacity-80">({props.onlineCount})</span>
              </button>
              <For each={props.categoryTabs}>
                {(tab) => (
                  <button
                    type="button"
                    onClick={() => props.onSelectCategory(tab.type)}
                    class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                      props.activeCategory === tab.type
                        ? "bg-[#56ab29] text-white shadow-xs"
                        : "border border-[#1c2e16]/12 bg-white/75 text-[#283823] hover:bg-white hover:text-[#142010]"
                    }`}
                  >
                    {tab.displayType} <span class="tabular-nums opacity-75">({tab.count})</span>
                  </button>
                )}
              </For>
            </div>
            <Show when={props.categoryTabs.length > 4}>
              <button
                type="button"
                onClick={() => scrollElementBy(categoryStripRef, 220)}
                aria-label="Scroll categories right"
                class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#1c2e16]/12 bg-white/75 text-xs text-[#283823] transition-colors hover:bg-white hover:text-[#142010] sm:inline-flex"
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
