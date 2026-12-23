import type { PublicTreatment } from "@in-and-out/domain";
import { For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";

export interface TreatmentSelectionGridProps {
  repeatTreatments: PublicTreatment[];
  visibleTreatments: PublicTreatment[];
  selectedIds: string[];
  onlineCount: number;
  heading: string;
  hasActiveFilter: boolean;
  showAllTreatments: boolean;
  onToggleTreatment: (id: string) => void;
  onShowAllChange: (showAll: boolean) => void;
}

function RepeatQuickAddStrip(props: {
  treatments: PublicTreatment[];
  selectedIds: string[];
  onToggleTreatment: (id: string) => void;
}) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.treatments.length > 0}>
      <div class="mt-4 flex flex-wrap items-center gap-1.5">
        <span class="mr-1 text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(COPY.booking.repeatHeading)}:
        </span>
        <For each={props.treatments}>
          {(tr) => {
            const isSelected = () => props.selectedIds.includes(tr.id);
            return (
              <button
                type="button"
                onClick={() => props.onToggleTreatment(tr.id)}
                class={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isSelected()
                    ? "border-[#56ab29] bg-[#d3edc4] text-[#36671b]"
                    : "border-stone-200 bg-[#f7f7f4] text-[#111111] hover:border-[#56ab29] hover:bg-white"
                }`}
              >
                <span class="font-bold text-[#36671b]">{isSelected() ? "✓" : "+"}</span>
                <span>{getLocalizedTreatmentTitle(tr, locale())}</span>
                <span class="text-[#7d7d7d] tabular-nums">
                  {formatEuroPrice(tr.promoPrice ?? tr.price)}
                </span>
              </button>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

function TreatmentOptionCard(props: {
  treatment: PublicTreatment;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const { locale, t } = useLocale();
  const effectivePrice = () => props.treatment.promoPrice ?? props.treatment.price;
  const isPromo = () =>
    props.treatment.promoPrice !== undefined && props.treatment.promoPrice < props.treatment.price;
  const desc = () => getLocalizedTreatmentDescription(props.treatment, locale());

  return (
    <button
      type="button"
      onClick={() => props.onToggle(props.treatment.id)}
      aria-pressed={props.selected}
      class={`group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
        props.selected
          ? "border-[#56ab29] bg-[#eef8e6] shadow-xs ring-1 ring-[#56ab29]"
          : "border-black/8 bg-[#f7f7f4] hover:border-[#56ab29]/55 hover:bg-white hover:shadow-sm"
      }`}
    >
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              props.selected ? "bg-[#56ab29]/18 text-[#36671b]" : "bg-[#e7f3de] text-[#36671b]"
            }`}
          >
            {getLocalizedTreatmentType(props.treatment, locale())}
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

        <div class="mt-2 text-sm leading-snug font-bold text-[#111111] sm:text-[15px]">
          {getLocalizedTreatmentTitle(props.treatment, locale())}
        </div>

        <Show when={desc()}>
          {(summaryText) => <p class="mt-1 line-clamp-1 text-xs text-[#666666]">{summaryText()}</p>}
        </Show>
      </div>

      <div class="flex items-center justify-between gap-3 border-t border-black/6 pt-2.5">
        <div class="flex items-baseline gap-1.5">
          <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(effectivePrice())}
          </span>
          <Show when={isPromo()}>
            <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
              {formatEuroPrice(props.treatment.price)}
            </span>
          </Show>
        </div>
        <span
          class={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            props.selected
              ? "bg-[#56ab29] text-white shadow-xs"
              : "bg-[#111111] text-white group-hover:bg-[#56ab29]"
          }`}
        >
          {props.selected
            ? `✓ ${t(COPY.booking.addedTreatment)}`
            : `+ ${t(COPY.booking.addTreatment)}`}
        </span>
      </div>
    </button>
  );
}

export function TreatmentSelectionGrid(props: TreatmentSelectionGridProps) {
  const { t } = useLocale();
  const canExpandCatalog = () =>
    !props.hasActiveFilter &&
    !props.showAllTreatments &&
    props.onlineCount > props.visibleTreatments.length;

  return (
    <>
      <RepeatQuickAddStrip
        treatments={props.repeatTreatments}
        selectedIds={props.selectedIds}
        onToggleTreatment={(id) => props.onToggleTreatment(id)}
      />

      <Suspense>
        <div class="mt-4 sm:mt-5">
          <Show
            when={props.visibleTreatments.length > 0}
            fallback={
              <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-sm text-[#666666]">
                {props.onlineCount === 0
                  ? t(COPY.categories.loading)
                  : t(COPY.booking.noSearchMatches)}
              </div>
            }
          >
            <div class="mb-2.5 flex items-center justify-between gap-2">
              <p class="text-[11px] font-bold tracking-wider text-[#555555] uppercase">
                {props.heading}
              </p>
              <Show when={props.showAllTreatments && !props.hasActiveFilter}>
                <button
                  type="button"
                  onClick={() => props.onShowAllChange(false)}
                  class="cursor-pointer text-xs font-semibold text-[#36671b] underline-offset-2 hover:underline"
                >
                  {t(COPY.booking.showPopularOnly)}
                </button>
              </Show>
            </div>

            <div
              class={`grid grid-cols-1 gap-2.5 md:grid-cols-2 ${
                props.visibleTreatments.length > 10
                  ? "lg:max-h-[520px] lg:overflow-y-auto lg:pr-1"
                  : ""
              }`}
            >
              <For each={props.visibleTreatments}>
                {(tr) => (
                  <TreatmentOptionCard
                    treatment={tr}
                    selected={props.selectedIds.includes(tr.id)}
                    onToggle={(id) => props.onToggleTreatment(id)}
                  />
                )}
              </For>
            </div>

            <Show when={canExpandCatalog()}>
              <div class="mt-3.5">
                <button
                  type="button"
                  onClick={() => props.onShowAllChange(true)}
                  class="w-full cursor-pointer rounded-2xl border border-black/10 bg-[#f4f4f1] px-5 py-3 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                >
                  {t(COPY.booking.showAllTreatments)} ({props.onlineCount}) →
                </button>
              </div>
            </Show>
          </Show>
        </div>
      </Suspense>
    </>
  );
}
