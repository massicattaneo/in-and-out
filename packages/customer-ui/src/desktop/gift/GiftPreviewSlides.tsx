import { InOutLogo } from "@in-and-out/ui";
import { createMemo, For, Match, Show, Switch } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { BotanicalSageBackdrop } from "../PageHeroBanner";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";
import type { GroupedGiftTreatment } from "./giftDraftModel";

const QR_MATRIX_CELLS = [
  1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 1, 0,
  0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1,
  0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1,
] as const;

function DecorativeQrMatrix() {
  return (
    <div
      class="grid grid-cols-9 gap-[2px] rounded-xl border border-[#1c2e16]/10 bg-white p-2.5 shadow-sm"
      aria-hidden="true"
    >
      <For each={QR_MATRIX_CELLS}>
        {(filled) => (
          <span class={`h-2 w-2 rounded-[1px] ${filled ? "bg-[#142010]" : "bg-transparent"}`} />
        )}
      </For>
    </div>
  );
}

function GiftCoverSlide(props: { state: GiftBuilderState }) {
  const { t } = useLocale();
  const recipient = () => props.state.giftDraft().name.trim() || t(COPY.giftPage.defaultRecipient);
  const dedication = () =>
    props.state.giftDraft().message.trim() || t(COPY.giftPage.defaultDedication);

  return (
    <div class="relative overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-6 text-[#142010] shadow-lg sm:p-8">
      <BotanicalSageBackdrop foliageClass="max-w-[75%]" />

      <div class="relative flex items-start justify-between gap-4">
        <InOutLogo tone="dark" size="sm" />
        <span class="rounded-full border border-[#56ab29]/25 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-wider text-[#2d6912] uppercase shadow-2xs backdrop-blur-md">
          {t(COPY.gift.previewLabel)}
        </span>
      </div>

      <div class="relative mt-7 grid grid-cols-1 items-end gap-3 sm:grid-cols-12 sm:gap-6">
        <div class="sm:col-span-8">
          <p class="text-[10px] font-semibold tracking-[0.22em] text-[#2d6912] uppercase">
            {t(COPY.giftPage.coverTagline)}
          </p>
          <p class="mt-2 text-xs text-[#3b5233]">{t(COPY.gift.previewTo)}</p>
          <h3 class="font-display mt-0.5 truncate text-3xl font-bold tracking-tight text-[#142010] uppercase">
            {recipient()}
          </h3>

          <p class="mt-3 border-l-2 border-[#56ab29] pl-3 text-xs leading-relaxed text-[#283823]">
            {dedication()}
          </p>

          <div class="mt-5 flex flex-wrap items-center gap-2 text-xs">
            <Show
              when={props.state.summaryText()}
              fallback={<span class="text-[#3b5233]">{t(COPY.giftPage.emptyPreviewHint)}</span>}
            >
              {(summary) => (
                <span class="rounded-full border border-[#1c2e16]/12 bg-white/75 px-3 py-1 font-semibold text-[#142010] backdrop-blur-md">
                  {summary()}
                </span>
              )}
            </Show>
            <Show when={props.state.giftTotal() > 0}>
              <span class="rounded-full bg-[#56ab29] px-3 py-1 font-bold text-white shadow-2xs tabular-nums">
                {formatEuroPrice(props.state.giftTotal())}
              </span>
            </Show>
          </div>
        </div>

        <div class="flex flex-col items-center sm:col-span-4">
          <DecorativeQrMatrix />
          <span class="mt-2 text-[10px] font-semibold tracking-wider text-[#283823] uppercase">
            {t(COPY.giftPage.scanToRedeem)}
          </span>
        </div>
      </div>

      <div class="relative mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#1c2e16]/12 pt-4 text-[11px]">
        <span class="text-[#3b5233]">{t(COPY.gift.validFor)}</span>
        <span class="font-semibold text-[#2d6912]">{t(COPY.giftPage.openGiftLink)}</span>
      </div>
    </div>
  );
}

function GiftCreditSlide(props: { state: GiftBuilderState }) {
  const { t } = useLocale();
  const recipient = () => props.state.giftDraft().name.trim() || t(COPY.giftPage.defaultRecipient);

  return (
    <div class="grid overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-white shadow-xl sm:grid-cols-12">
      <div class="relative flex flex-col justify-between overflow-hidden border-b border-[#1c2e16]/10 bg-[linear-gradient(155deg,#eff7ec_0%,#d8ecd1_54%,#bedbb1_100%)] p-6 text-[#142010] sm:col-span-4 sm:border-r sm:border-b-0">
        <div
          class="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#56ab29]/20 blur-2xl"
          aria-hidden="true"
        />
        <div class="relative">
          <InOutLogo tone="dark" size="sm" />
          <span class="mt-5 inline-block rounded-full border border-[#56ab29]/25 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
            {t(COPY.giftPage.creditLabel)}
          </span>
        </div>
        <div class="relative mt-8">
          <p class="text-[11px] text-[#3b5233]">{t(COPY.gift.previewTo)}</p>
          <p class="truncate text-sm font-bold text-[#142010]">{recipient()}</p>
        </div>
      </div>
      <div class="flex flex-col justify-between p-6 sm:col-span-8 sm:p-8">
        <div>
          <p class="text-[11px] font-semibold tracking-[0.18em] text-[#36671b] uppercase">
            {t(COPY.giftPage.creditLabel)}
          </p>
          <div class="font-display mt-2 text-5xl font-bold tracking-tight text-[#111111] tabular-nums">
            {formatEuroPrice(props.state.giftDraft().credit)}
          </div>
          <div class="mt-3 h-1 w-14 rounded-full bg-[#56ab29]" />
          <p class="mt-4 text-sm leading-relaxed text-[#555555]">
            {t(COPY.giftPage.creditCardSubtitle)}
          </p>
        </div>
        <p class="mt-6 border-t border-stone-100 pt-3 text-xs text-[#7d7d7d]">
          Salitre · Buenaventura · Puertanueva — Málaga
        </p>
      </div>
    </div>
  );
}

function GiftTreatmentSlide(props: { item: GroupedGiftTreatment; recipient: string }) {
  const { locale, t } = useLocale();
  const localizedTitle = () => getLocalizedTreatmentTitle(props.item.treatment, locale());
  const localizedType = () => getLocalizedTreatmentType(props.item.treatment, locale());
  const cleanDesc = () =>
    formatTreatmentDescription(getLocalizedTreatmentDescription(props.item.treatment, locale()));

  return (
    <div class="grid overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-white shadow-xl sm:grid-cols-12">
      <div class="relative flex flex-col justify-between overflow-hidden border-b border-[#1c2e16]/10 bg-[linear-gradient(155deg,#eff7ec_0%,#d8ecd1_54%,#bedbb1_100%)] p-6 text-[#142010] sm:col-span-4 sm:border-r sm:border-b-0">
        <div
          class="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#56ab29]/20 blur-2xl"
          aria-hidden="true"
        />
        <div class="relative">
          <InOutLogo tone="dark" size="sm" />
          <span class="mt-5 inline-block rounded-full border border-[#56ab29]/25 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
            {props.item.quantity}{" "}
            {props.item.quantity === 1
              ? t(COPY.giftPage.sessionSingle)
              : t(COPY.giftPage.sessionPlural)}
          </span>
          <p class="mt-2.5 text-xs text-[#283823] tabular-nums">
            {props.item.treatment.averageDuration} {t(COPY.categories.minutesFull)}
          </p>
        </div>
        <div class="relative mt-8">
          <p class="text-[11px] text-[#3b5233]">{t(COPY.gift.previewTo)}</p>
          <p class="truncate text-sm font-bold text-[#142010]">{props.recipient}</p>
        </div>
      </div>
      <div class="flex flex-col justify-between p-6 sm:col-span-8 sm:p-8">
        <div>
          <span class="inline-block rounded-full bg-[#d3edc4] px-3 py-1 text-[11px] font-semibold text-[#36671b] uppercase">
            {localizedType()}
          </span>
          <h4 class="font-display mt-3 text-2xl font-bold tracking-tight text-[#111111] uppercase">
            {localizedTitle()}
          </h4>
          <p class="mt-3 line-clamp-3 text-sm leading-relaxed text-[#555555]">
            {cleanDesc() || t(COPY.categories.defaultTreatmentDesc)}
          </p>
        </div>
        <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
          <span class="rounded-full bg-[#56ab29] px-3.5 py-1.5 text-xs font-semibold text-white">
            {t(COPY.giftCardPage.bookAppointment)} →
          </span>
          <span class="text-xs font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(props.item.lineTotal)}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface GiftPreviewSlideProps {
  page: number;
  state: GiftBuilderState;
}

export function GiftPreviewSlide(props: GiftPreviewSlideProps) {
  const { t } = useLocale();
  const hasCredit = () => props.state.giftDraft().credit > 0;
  const recipient = () => props.state.giftDraft().name.trim() || t(COPY.giftPage.defaultRecipient);

  const selectedTreatmentItem = createMemo(() => {
    const treatmentIndex = props.page - 2 - (hasCredit() ? 1 : 0);
    return props.state.groupedSelected()[treatmentIndex];
  });

  return (
    <Switch>
      <Match when={props.page === 1}>
        <GiftCoverSlide state={props.state} />
      </Match>
      <Match when={hasCredit() && props.page === 2}>
        <GiftCreditSlide state={props.state} />
      </Match>
      <Match when={selectedTreatmentItem()}>
        {(item) => <GiftTreatmentSlide item={item()} recipient={recipient()} />}
      </Match>
    </Switch>
  );
}
