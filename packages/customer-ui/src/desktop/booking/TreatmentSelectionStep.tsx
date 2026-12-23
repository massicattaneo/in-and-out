import type { PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getLocalizedTreatmentTitle,
  type TreatmentTypeTab,
} from "../treatmentHelpers";
import { TreatmentSearchDock } from "./TreatmentSearchDock";
import { TreatmentSelectionGrid } from "./TreatmentSelectionGrid";

export interface TreatmentSelectionStepProps {
  mobileStep: 1 | 2;
  step1Expanded: boolean;
  selectedOnlineTreatments: PublicTreatment[];
  selectedOfflineTreatments: PublicTreatment[];
  selectedIds: string[];
  estimatedDurationMinutes: number;
  centers: PublicCenter[];
  searchQuery: string;
  filteredCount: number;
  onlineCount: number;
  activeCategory: string;
  categoryTabs: TreatmentTypeTab[];
  repeatTreatments: PublicTreatment[];
  visibleTreatments: PublicTreatment[];
  treatmentListHeading: string;
  hasActiveFilter: boolean;
  showAllTreatments: boolean;
  onExpandStep1: () => void;
  onCollapseAndScrollToStep2: () => void;
  onClearSelected: () => void;
  onRemoveTreatment: (id: string) => void;
  onToggleTreatment: (id: string) => void;
  onSearchInput: (query: string) => void;
  onSelectCategory: (category: string) => void;
  onShowAllChange: (showAll: boolean) => void;
}

function SelectedTreatmentsBar(props: {
  treatments: PublicTreatment[];
  estimatedDurationMinutes: number;
  step1Expanded: boolean;
  onCollapseAndScrollToStep2: () => void;
  onClearSelected: () => void;
  onRemoveTreatment: (id: string) => void;
}) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.treatments.length > 0}>
      <div class="mt-4 rounded-2xl border border-[#56ab29]/25 bg-[#f5f9f2] p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[#36671b]">
            {t(COPY.booking.selectedTreatmentsLabel)} ({props.treatments.length}) ·{" "}
            {props.estimatedDurationMinutes} {t(COPY.categories.durationMin)}
          </span>
          <div class="flex items-center gap-3">
            <Show when={props.step1Expanded}>
              <button
                type="button"
                onClick={() => props.onCollapseAndScrollToStep2()}
                class="cursor-pointer rounded-full bg-[#111111] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
              >
                {t(COPY.booking.doneEditingTreatments)} →
              </button>
            </Show>
            <button
              type="button"
              onClick={() => props.onClearSelected()}
              class="cursor-pointer text-xs font-medium text-[#7d7d7d] underline-offset-2 hover:text-[#111111] hover:underline"
            >
              {t(COPY.booking.clearAll)}
            </button>
          </div>
        </div>

        <div class="mt-2.5 flex flex-wrap gap-1.5">
          <For each={props.treatments}>
            {(tr) => (
              <span class="inline-flex items-center gap-1.5 rounded-full border border-[#56ab29]/30 bg-white py-1 pr-1.5 pl-3 text-xs font-medium text-[#111111]">
                <span>{getLocalizedTreatmentTitle(tr, locale())}</span>
                <span class="text-[#7d7d7d] tabular-nums">
                  {formatEuroPrice(tr.promoPrice ?? tr.price)}
                </span>
                <button
                  type="button"
                  onClick={() => props.onRemoveTreatment(tr.id)}
                  aria-label={`${t(COPY.booking.removeTreatmentAria)} ${getLocalizedTreatmentTitle(tr, locale())}`}
                  class="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-200 hover:text-[#111111]"
                >
                  ×
                </button>
              </span>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}

function OfflineTreatmentsNotice(props: {
  offlineTreatments: PublicTreatment[];
  centers: PublicCenter[];
}) {
  const { t } = useLocale();

  return (
    <Show when={props.offlineTreatments.length > 0}>
      <div class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <p class="font-semibold">{t(COPY.booking.inStudioNoticeTitle)}</p>
        <p class="mt-1 text-amber-800">{t(COPY.booking.inStudioNoticeBody)}</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <For each={props.centers}>
            {(center) => (
              <a
                href={`tel:${center.phone.replace(/\s+/g, "")}`}
                class="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#111111] ring-1 ring-amber-300/70"
              >
                {getCenterDisplayName(center)}: {center.phone}
              </a>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}

export function TreatmentSelectionStep(props: TreatmentSelectionStepProps) {
  const { t } = useLocale();
  const hasSelection = () => props.selectedOnlineTreatments.length > 0;
  const isCatalogOpen = () => props.step1Expanded || !hasSelection() || props.mobileStep === 1;

  return (
    <div
      id="booking-step-1"
      class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white p-4 shadow-xs sm:p-6 md:p-7 ${
        props.mobileStep === 1 ? "block" : "hidden lg:block"
      }`}
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span
            class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              hasSelection() ? "bg-[#56ab29] text-white" : "bg-[#111111] text-[#d3ff00]"
            }`}
          >
            {hasSelection() ? "✓" : "1"}
          </span>
          <div>
            <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
              {t(COPY.booking.step1Title)}
            </h2>
            <Show when={isCatalogOpen()}>
              <p class="text-xs text-[#7d7d7d]">{t(COPY.booking.step1Subtitle)}</p>
            </Show>
          </div>
        </div>

        <Show when={!props.step1Expanded && hasSelection()}>
          <button
            type="button"
            onClick={() => props.onExpandStep1()}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#fafafa]"
          >
            <span>{t(COPY.booking.editTreatments)}</span>
          </button>
        </Show>
      </div>

      <SelectedTreatmentsBar
        treatments={props.selectedOnlineTreatments}
        estimatedDurationMinutes={props.estimatedDurationMinutes}
        step1Expanded={props.step1Expanded}
        onCollapseAndScrollToStep2={() => props.onCollapseAndScrollToStep2()}
        onClearSelected={() => props.onClearSelected()}
        onRemoveTreatment={(id) => props.onRemoveTreatment(id)}
      />

      <OfflineTreatmentsNotice
        offlineTreatments={props.selectedOfflineTreatments}
        centers={props.centers}
      />

      <Show when={isCatalogOpen()}>
        <TreatmentSearchDock
          searchQuery={props.searchQuery}
          filteredCount={props.filteredCount}
          onlineCount={props.onlineCount}
          activeCategory={props.activeCategory}
          categoryTabs={props.categoryTabs}
          onSearchInput={(query) => props.onSearchInput(query)}
          onSelectCategory={(category) => props.onSelectCategory(category)}
        />
        <TreatmentSelectionGrid
          repeatTreatments={props.repeatTreatments}
          visibleTreatments={props.visibleTreatments}
          selectedIds={props.selectedIds}
          onlineCount={props.onlineCount}
          heading={props.treatmentListHeading}
          hasActiveFilter={props.hasActiveFilter}
          showAllTreatments={props.showAllTreatments}
          onToggleTreatment={(id) => props.onToggleTreatment(id)}
          onShowAllChange={(showAll) => props.onShowAllChange(showAll)}
        />
      </Show>
    </div>
  );
}
