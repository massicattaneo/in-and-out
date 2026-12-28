import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";
import { GiftPreviewSlide } from "./GiftPreviewSlides";
import { GiftStepCard } from "./GiftStepCard";

function GiftPreviewToolbar(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div
        class="inline-flex rounded-xl border border-black/10 bg-[#eeeeee] p-1 text-xs font-semibold"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={props.state.previewMode() === "card"}
          onClick={() => props.state.setPreviewMode("card")}
          class={`cursor-pointer rounded-lg px-3.5 py-1.5 transition-colors ${
            props.state.previewMode() === "card"
              ? "bg-[#111111] text-white"
              : "text-[#555555] hover:text-[#111111]"
          }`}
        >
          {t(COPY.giftPage.tabCardPreview)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.state.previewMode() === "pdf"}
          onClick={() => props.state.setPreviewMode("pdf")}
          class={`cursor-pointer rounded-lg px-3.5 py-1.5 transition-colors ${
            props.state.previewMode() === "pdf"
              ? "bg-[#111111] text-white"
              : "text-[#555555] hover:text-[#111111]"
          }`}
        >
          {t(COPY.giftPage.tabPdfPreview)}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-3 text-xs font-semibold">
        <a
          href={props.state.pdfPreviewUrl()}
          target="_blank"
          rel="noopener noreferrer"
          class="text-[#36671b] underline decoration-[#56ab29] underline-offset-4 hover:text-[#111111]"
        >
          {t(COPY.giftPage.openPdfNewTab)} ↗
        </a>
        <a
          href={props.state.pdfDownloadUrl()}
          download="tarjeta-regalo-inandout.pdf"
          class="rounded-xl border border-black/15 bg-white px-3 py-1.5 text-[#111111] transition-colors hover:bg-[#eeeeee]"
        >
          ↓ {t(COPY.giftPage.downloadPdf)}
        </a>
      </div>
    </div>
  );
}

function GiftCardPreviewCarousel(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <div>
      <Show when={props.state.previewPage()} keyed>
        {(page) => (
          <div class="animate-card-swap">
            <GiftPreviewSlide page={page} state={props.state} />
          </div>
        )}
      </Show>

      <div class="mt-4 flex items-center justify-between rounded-2xl border border-black/8 bg-[#f7f7f6] px-4 py-2.5">
        <button
          type="button"
          disabled={props.state.previewPage() <= 1}
          onClick={() => props.state.setPreviewPage((p) => Math.max(1, p - 1))}
          class="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← {t(COPY.giftPage.prevStep)}
        </button>
        <span class="text-xs font-bold text-[#111111] tabular-nums">
          {t(COPY.giftPage.pageCounterPrefix)} {props.state.previewPage()}{" "}
          {t(COPY.giftPage.pageCounterOf)} {props.state.totalPreviewPages()}
        </span>
        <button
          type="button"
          disabled={props.state.previewPage() >= props.state.totalPreviewPages()}
          onClick={() => {
            const maxPages = props.state.totalPreviewPages();
            props.state.setPreviewPage((p) => Math.min(maxPages, p + 1));
          }}
          class="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t(COPY.giftPage.nextStep)} →
        </button>
      </div>
    </div>
  );
}

export function GiftPreviewStep(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <GiftStepCard
      stepIndex={2}
      badgeNumber="03"
      stepLabel={t(COPY.giftPage.step3Num)}
      title={t(COPY.giftPage.step3Title)}
      bodyClass="space-y-6"
      state={props.state}
    >
      <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step3Desc)}</p>

      <GiftPreviewToolbar state={props.state} />

      <Show
        when={props.state.previewMode() === "card"}
        fallback={
          <div class="animate-card-swap space-y-3">
            <iframe
              title={t(COPY.giftPage.tabPdfPreview)}
              src={
                props.state.giftDraft().activeStep === 2 ? props.state.pdfPreviewUrl() : undefined
              }
              class="h-[380px] w-full rounded-2xl border border-[#1c2e16]/12 bg-[#eff7ec]"
            />
            <p class="text-center text-xs text-[#7d7d7d]">
              <a
                href={props.state.pdfPreviewUrl()}
                target="_blank"
                rel="noopener noreferrer"
                class="font-semibold text-[#36671b] underline"
              >
                {t(COPY.giftPage.openPdfNewTab)}
              </a>
            </p>
          </div>
        }
      >
        <GiftCardPreviewCarousel state={props.state} />
      </Show>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <Button variant="ghost" onClick={() => props.state.setStep(1)}>
          ← {t(COPY.giftPage.prevStep)}
        </Button>
        <Button
          variant="brand"
          disabled={!props.state.giftDraft().name.trim() || props.state.giftTotal() <= 0}
          onClick={() => props.state.handleAddGiftToCart()}
        >
          {t(COPY.giftPage.addGiftToCart)} · {formatEuroPrice(props.state.giftTotal())}
        </Button>
      </div>
    </GiftStepCard>
  );
}
