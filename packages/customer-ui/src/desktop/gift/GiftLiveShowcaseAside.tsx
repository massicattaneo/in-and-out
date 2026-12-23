import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getLocalizedBonusTitle } from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";
import { GiftPreviewSlide } from "./GiftPreviewSlides";

export function GiftLiveShowcaseAside(props: { state: GiftBuilderState }) {
  const { locale, t } = useLocale();

  return (
    <aside class="hidden space-y-5 lg:sticky lg:top-24 lg:col-span-5 lg:block">
      <div class="rounded-3xl border border-black/8 bg-white p-5 shadow-xs">
        <div class="mb-4 flex items-center justify-between">
          <span class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#36671b] uppercase">
            <span class="h-2 w-2 rounded-full bg-[#56ab29]" />
            <span>{t(COPY.giftPage.livePreviewBadge)}</span>
          </span>
          <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.state.giftTotal())}
          </span>
        </div>

        <GiftPreviewSlide page={1} state={props.state} />

        <div class="mt-5 space-y-2.5 border-t border-stone-100 pt-4 text-xs">
          <div class="flex items-center justify-between text-[#555555]">
            <span>{t(COPY.giftPage.creditLabel)}</span>
            <span class="font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.state.giftDraft().credit)}
            </span>
          </div>
          <div class="flex items-center justify-between text-[#555555]">
            <span>{t(COPY.giftPage.selectedTreatmentsTitle)}</span>
            <div class="flex items-baseline gap-1.5">
              <Show when={props.state.treatmentsDiscount() > 0}>
                <span class="text-[11px] text-[#7d7d7d] tabular-nums line-through">
                  {formatEuroPrice(props.state.treatmentsOriginalTotal())}
                </span>
              </Show>
              <span class="font-bold text-[#111111] tabular-nums">
                {formatEuroPrice(props.state.treatmentsTotal())}
              </span>
            </div>
          </div>
          <Show when={props.state.treatmentsDiscount() > 0}>
            <div class="rounded-xl border border-[#56ab29]/30 bg-[#d3edc4]/40 px-3 py-2">
              <div class="flex items-center justify-between text-[11px] font-semibold text-[#36671b]">
                <span>{t(COPY.cart.packDiscount)}</span>
                <span class="tabular-nums">
                  −{formatEuroPrice(props.state.treatmentsDiscount())}
                </span>
              </div>
              <div class="mt-1 flex flex-wrap gap-1">
                <For each={props.state.appliedBonuses()}>
                  {(bonus) => (
                    <span class="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                      {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                      {getLocalizedBonusTitle(bonus, locale())}
                    </span>
                  )}
                </For>
              </div>
            </div>
          </Show>
          <div class="flex items-center justify-between border-t border-stone-100 pt-2.5 text-sm font-bold text-[#111111]">
            <span>{t(COPY.giftPage.giftPriceLabel)}</span>
            <span class="font-display text-xl tabular-nums">
              {formatEuroPrice(props.state.giftTotal())}
            </span>
          </div>
        </div>

        <Show when={props.state.giftTotal() > 0 && props.state.giftDraft().name.trim().length > 0}>
          <div class="mt-4 flex flex-wrap gap-2">
            <a
              href={props.state.pdfPreviewUrl()}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex flex-1 items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
            >
              {t(COPY.giftPage.openPdfNewTab)} ↗
            </a>
          </div>
        </Show>
      </div>
    </aside>
  );
}

export function GiftHowItWorksStrip() {
  const { t } = useLocale();

  return (
    <div class="mt-10 rounded-3xl border border-black/8 bg-white p-6 sm:mt-16 sm:p-8 md:p-10">
      <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
        {t(COPY.giftPage.howItWorksTitle)}
      </h2>
      <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-3">
        <div class="rounded-2xl bg-[#f7f7f6] p-5">
          <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
            {t(COPY.giftPage.how1Title)}
          </h3>
          <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how1Desc)}</p>
        </div>
        <div class="rounded-2xl bg-[#f7f7f6] p-5">
          <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
            {t(COPY.giftPage.how2Title)}
          </h3>
          <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how2Desc)}</p>
        </div>
        <div class="rounded-2xl bg-[#f7f7f6] p-5">
          <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
            {t(COPY.giftPage.how3Title)}
          </h3>
          <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how3Desc)}</p>
        </div>
      </div>
    </div>
  );
}
