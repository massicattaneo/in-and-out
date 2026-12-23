import { Button } from "@in-and-out/ui";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getLocalizedBonusTitle,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";
import { GIFT_CREDIT_OPTIONS } from "./giftDraftModel";
import { GiftStepCard } from "./GiftStepCard";
import { GiftTreatmentCatalogPicker } from "./GiftTreatmentCatalogPicker";

function GiftCreditSelector(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <div>
      <div class="flex items-center justify-between gap-2">
        <label class="text-xs font-bold tracking-wider text-[#111111] uppercase">
          {t(COPY.giftPage.creditLabel)}
        </label>
        <Show when={props.state.giftDraft().credit > 0}>
          <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-xs font-bold text-[#36671b] tabular-nums">
            {formatEuroPrice(props.state.giftDraft().credit)}
          </span>
        </Show>
      </div>
      <div class="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        <For each={GIFT_CREDIT_OPTIONS}>
          {(amount) => {
            const selected = () => props.state.giftDraft().credit === amount;
            return (
              <button
                type="button"
                aria-pressed={selected()}
                onClick={() => props.state.setCreditAmount(amount)}
                class={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold tabular-nums transition-all ${
                  selected()
                    ? "border-[#111111] bg-[#111111] text-[#d3ff00] shadow-xs"
                    : "border-black/10 bg-[#f7f7f6] text-[#111111] hover:border-[#56ab29]/50 hover:bg-white"
                }`}
              >
                {amount === 0 ? t(COPY.giftPage.creditNone) : formatEuroPrice(amount)}
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function GiftSelectedTreatmentsList(props: { state: GiftBuilderState }) {
  const { locale, t } = useLocale();

  return (
    <div class="border-t border-stone-100 pt-5">
      <h3 class="text-xs font-bold tracking-wider text-[#111111] uppercase">
        {t(COPY.giftPage.selectedTreatmentsTitle)}
      </h3>
      <Show
        when={props.state.groupedSelected().length > 0}
        fallback={
          <p class="mt-2 rounded-2xl border border-dashed border-stone-200 bg-[#fafaf9] px-4 py-4 text-xs text-[#7d7d7d]">
            {t(COPY.giftPage.noTreatmentsSelected)}
          </p>
        }
      >
        <ul class="mt-3 space-y-2.5">
          <For each={props.state.groupedSelected()}>
            {(entry) => {
              const title = () => getLocalizedTreatmentTitle(entry.treatment, locale());
              const type = () => getLocalizedTreatmentType(entry.treatment, locale());
              return (
                <li class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/25 bg-[#d3edc4]/25 px-4 py-3">
                  <div class="min-w-0 flex-1">
                    <span class="text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
                      {type()}
                    </span>
                    <p class="truncate text-sm font-bold text-[#111111]">{title()}</p>
                  </div>

                  <div class="flex items-center gap-3">
                    <div class="inline-flex items-center rounded-xl border border-stone-300 bg-white">
                      <button
                        type="button"
                        aria-label={`Remove one ${title()}`}
                        onClick={() => props.state.decrementTreatmentId(entry.id)}
                        class="cursor-pointer px-2.5 py-1 text-sm font-semibold text-[#111111] hover:bg-stone-100"
                      >
                        −
                      </button>
                      <span class="px-2 text-xs font-bold tabular-nums">{entry.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Add one ${title()}`}
                        onClick={() => props.state.addTreatmentId(entry.id)}
                        class="cursor-pointer px-2.5 py-1 text-sm font-semibold text-[#111111] hover:bg-stone-100"
                      >
                        +
                      </button>
                    </div>
                    <span class="font-display min-w-[64px] text-right text-base font-bold text-[#111111] tabular-nums">
                      {formatEuroPrice(entry.lineTotal)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete ${title()}`}
                      onClick={() => props.state.removeTreatmentAll(entry.id)}
                      class="cursor-pointer rounded-lg p-1 text-xs text-[#7d7d7d] transition-colors hover:bg-white hover:text-[#111111]"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>
    </div>
  );
}

function GiftSelectionStepFooter(props: { state: GiftBuilderState }) {
  const { locale, t } = useLocale();

  return (
    <div class="flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-5">
      <div>
        <p class="text-xs text-[#7d7d7d]">{t(COPY.giftPage.giftPriceLabel)}</p>
        <div class="flex flex-wrap items-baseline gap-2.5">
          <p class="font-display text-3xl font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.state.giftTotal())}
          </p>
          <Show when={props.state.treatmentsDiscount() > 0}>
            <span class="text-sm text-[#7d7d7d] tabular-nums line-through">
              {formatEuroPrice(props.state.giftOriginalTotal())}
            </span>
          </Show>
        </div>
        <Show when={props.state.treatmentsDiscount() > 0}>
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b] tabular-nums">
              {t(COPY.cart.packDiscount)}: −{formatEuroPrice(props.state.treatmentsDiscount())}
            </span>
            <For each={props.state.appliedBonuses()}>
              {(bonus) => (
                <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[11px] font-medium text-[#111111]">
                  {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                  {getLocalizedBonusTitle(bonus, locale())}
                </span>
              )}
            </For>
          </div>
        </Show>
      </div>
      <Button
        variant="brand"
        disabled={props.state.giftTotal() <= 0}
        onClick={() => props.state.setStep(1)}
      >
        {t(COPY.giftPage.nextStep)} →
      </Button>
    </div>
  );
}

export function GiftSelectionStep(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <GiftStepCard
      stepIndex={0}
      badgeNumber="01"
      stepLabel={t(COPY.giftPage.step1Num)}
      title={t(COPY.giftPage.step1Title)}
      bodyClass="space-y-7"
      state={props.state}
    >
      <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step1Desc)}</p>
      <GiftCreditSelector state={props.state} />
      <GiftTreatmentCatalogPicker state={props.state} />
      <GiftSelectedTreatmentsList state={props.state} />
      <GiftSelectionStepFooter state={props.state} />
    </GiftStepCard>
  );
}
