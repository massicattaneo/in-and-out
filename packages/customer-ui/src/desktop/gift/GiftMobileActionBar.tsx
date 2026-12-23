import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";

export function GiftMobileActionBar(props: { state: GiftBuilderState }) {
  const { locale, t } = useLocale();
  const isEnglish = () => locale() === "en";

  const step0Hint = () => {
    if (props.state.giftTotal() > 0) return props.state.summaryText();
    return isEnglish() ? "Pick credit or treatments" : "Elige cheque o tratamientos";
  };

  const step1RecipientLabel = () =>
    props.state.giftDraft().name.trim() ||
    (isEnglish() ? "Recipient name" : "Nombre del destinatario");

  return (
    <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 transform-gpu border-t border-black/10 bg-white/96 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden [[data-keyboard-open]_&]:hidden">
      <div class="mx-auto flex max-w-lg items-center justify-between gap-3">
        <Show when={props.state.giftDraft().activeStep === 0}>
          <div class="min-w-0">
            <div class="font-display text-base font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.state.giftTotal())}
            </div>
            <div class="truncate text-[11px] text-[#7d7d7d]">{step0Hint()}</div>
          </div>
          <Button
            variant="brand"
            disabled={props.state.giftTotal() <= 0}
            onClick={() => props.state.setStep(1)}
            class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
          >
            {isEnglish() ? "Personalize →" : "Personalizar →"}
          </Button>
        </Show>

        <Show when={props.state.giftDraft().activeStep === 1}>
          <button
            type="button"
            onClick={() => props.state.setStep(0)}
            class="shrink-0 cursor-pointer rounded-xl border border-black/12 px-3 py-2 text-xs font-semibold text-[#111111] hover:bg-[#f4f4f1]"
          >
            ← {t(COPY.giftPage.prevStep)}
          </button>
          <div class="min-w-0 flex-1 text-center">
            <div class="truncate text-xs font-bold text-[#111111]">{step1RecipientLabel()}</div>
            <div class="text-[11px] text-[#7d7d7d] tabular-nums">
              {formatEuroPrice(props.state.giftTotal())}
            </div>
          </div>
          <Button
            variant="brand"
            disabled={!props.state.giftDraft().name.trim()}
            onClick={() => {
              props.state.setPreviewPage(1);
              props.state.setStep(2);
            }}
            class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
          >
            {isEnglish() ? "Preview →" : "Ver tarjeta →"}
          </Button>
        </Show>

        <Show when={props.state.giftDraft().activeStep === 2}>
          <button
            type="button"
            onClick={() => props.state.setStep(1)}
            class="shrink-0 cursor-pointer rounded-xl border border-black/12 px-3 py-2 text-xs font-semibold text-[#111111] hover:bg-[#f4f4f1]"
          >
            ← {t(COPY.giftPage.prevStep)}
          </button>
          <Button
            variant="brand"
            disabled={!props.state.giftDraft().name.trim() || props.state.giftTotal() <= 0}
            onClick={() => props.state.handleAddGiftToCart()}
            class="flex-1 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
          >
            {t(COPY.giftPage.addGiftToCart)} · {formatEuroPrice(props.state.giftTotal())}
          </Button>
        </Show>
      </div>
    </div>
  );
}
