import type { PublicTreatment } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";

function GiftCatalogFilterDock(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <div class="mt-3 rounded-2xl border border-[#1c2e16]/12 bg-[linear-gradient(125deg,#f3f9f1_0%,#e5f2e0_55%,#d5e8cd_100%)] p-3 text-[#142010] shadow-xs sm:p-3.5">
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
          id="gift-treatment-search"
          type="search"
          value={props.state.searchQuery()}
          onInput={(e) => props.state.setSearchQuery(e.currentTarget.value)}
          placeholder={t(COPY.giftPage.treatmentsSearchPlaceholder)}
          class="w-full rounded-xl border border-[#1c2e16]/12 bg-white/90 py-2.5 pr-16 pl-10 text-sm text-[#142010] shadow-2xs transition-colors placeholder:text-[#5b7152] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
        <Show when={props.state.searchQuery().trim().length > 0}>
          <div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
            <span class="rounded-full bg-[#e3f2da] px-2 py-0.5 text-[10px] font-bold text-[#2d6912] tabular-nums">
              {props.state.filteredCatalog().length}
            </span>
            <button
              type="button"
              onClick={() => props.state.setSearchQuery("")}
              aria-label={t(COPY.nav.searchClose)}
              class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-[#1c2e16]/8 text-xs font-bold text-[#283823] transition-colors hover:bg-[#1c2e16]/15 hover:text-[#142010]"
            >
              ×
            </button>
          </div>
        </Show>
      </div>

      <Show when={props.state.categoryTabs().length > 0}>
        <div class="mt-2.5 flex [scrollbar-width:none] items-center gap-1.5 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => props.state.setSelectedCategory("all")}
            class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
              props.state.selectedCategory() === "all"
                ? "bg-[#56ab29] text-white shadow-xs"
                : "border border-[#1c2e16]/12 bg-white/75 text-[#283823] hover:bg-white hover:text-[#142010]"
            }`}
          >
            {t(COPY.categories.allFilter)}{" "}
            <span class="tabular-nums opacity-80">({props.state.treatments().length})</span>
          </button>
          <For each={props.state.categoryTabs().slice(0, 8)}>
            {(cat) => (
              <button
                type="button"
                onClick={() => props.state.setSelectedCategory(cat.type)}
                class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  props.state.selectedCategory() === cat.type
                    ? "bg-[#56ab29] text-white shadow-xs"
                    : "border border-[#1c2e16]/12 bg-white/75 text-[#283823] hover:bg-white hover:text-[#142010]"
                }`}
              >
                {cat.displayType} <span class="tabular-nums opacity-75">({cat.count})</span>
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

function GiftTreatmentCatalogCard(props: {
  treatment: PublicTreatment;
  quantity: number;
  onAdd: (id: string) => void;
}) {
  const { locale, t } = useLocale();
  const effectivePrice = () => props.treatment.promoPrice ?? props.treatment.price;
  const isPromo = () =>
    props.treatment.promoPrice !== undefined && props.treatment.promoPrice < props.treatment.price;
  const title = () => getLocalizedTreatmentTitle(props.treatment, locale());
  const type = () => getLocalizedTreatmentType(props.treatment, locale());

  return (
    <div
      class={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition-all ${
        props.quantity > 0
          ? "border-[#56ab29] bg-[#eef8e6] ring-1 ring-[#56ab29]/60"
          : "border-black/8 bg-[#f7f7f4] hover:border-[#56ab29]/50 hover:bg-white hover:shadow-xs"
      }`}
    >
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="rounded-full bg-[#e7f3de] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
            {type()}
          </span>
          <span class="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-medium text-[#555555] tabular-nums">
            {props.treatment.averageDuration} {t(COPY.categories.durationMin)}
          </span>
          <Show when={isPromo()}>
            <span class="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
              {locale() === "en" ? "Offer" : "Promo"}
            </span>
          </Show>
        </div>
        <div class="mt-1.5 text-sm leading-snug font-bold text-[#111111]">{title()}</div>
      </div>

      <div class="flex items-center justify-between gap-2 border-t border-black/6 pt-2">
        <div class="flex items-baseline gap-1.5">
          <span class="font-display text-base font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(effectivePrice())}
          </span>
          <Show when={isPromo()}>
            <span class="text-[11px] text-[#7d7d7d] tabular-nums line-through">
              {formatEuroPrice(props.treatment.price)}
            </span>
          </Show>
        </div>
        <button
          type="button"
          onClick={() => props.onAdd(props.treatment.id)}
          aria-label={`${t(COPY.giftPage.addTreatment)} ${title()}`}
          class={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            props.quantity > 0
              ? "bg-[#56ab29] text-white hover:bg-[#36671b]"
              : "bg-[#111111] text-white hover:bg-[#56ab29]"
          }`}
        >
          {props.quantity > 0
            ? `+ ${t(COPY.giftPage.addTreatment)} (${props.quantity})`
            : `+ ${t(COPY.giftPage.addTreatment)}`}
        </button>
      </div>
    </div>
  );
}

export function GiftTreatmentCatalogPicker(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <div class="border-t border-stone-100 pt-5">
      <label
        for="gift-treatment-search"
        class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
      >
        {t(COPY.giftPage.treatmentsLabel)}
      </label>

      <GiftCatalogFilterDock state={props.state} />

      <div class="mt-3">
        <Show
          when={!props.state.isLoading() || props.state.treatments().length > 0}
          fallback={
            <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-xs text-[#666666]">
              {t(COPY.categories.loading)}
            </div>
          }
        >
          <Show
            when={props.state.filteredCatalog().length > 0}
            fallback={
              <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-xs text-[#666666]">
                {t(COPY.categories.empty)}
              </div>
            }
          >
            <div
              class={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${
                props.state.visibleCatalog().length > 8
                  ? "lg:max-h-[420px] lg:overflow-y-auto lg:pr-1"
                  : ""
              }`}
            >
              <For each={props.state.visibleCatalog()}>
                {(treatment) => (
                  <GiftTreatmentCatalogCard
                    treatment={treatment}
                    quantity={props.state.selectedCountById().get(treatment.id) ?? 0}
                    onAdd={(id) => props.state.addTreatmentId(id)}
                  />
                )}
              </For>
            </div>

            <Show
              when={
                !props.state.hasCatalogFilter() &&
                !props.state.showAllCatalog() &&
                props.state.filteredCatalog().length > 6
              }
            >
              <button
                type="button"
                onClick={() => props.state.setShowAllCatalog(true)}
                class="mt-3 w-full cursor-pointer rounded-2xl border border-black/10 bg-[#f4f4f1] px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white"
              >
                {t(COPY.booking.showAllTreatments)} ({props.state.filteredCatalog().length}) →
              </button>
            </Show>
          </Show>
        </Show>
      </div>
    </div>
  );
}
