import { Button } from "@in-and-out/ui";
import { COPY, useLocale } from "../i18n";
import type { GiftBuilderState } from "./createGiftBuilderState";
import { GiftStepCard } from "./GiftStepCard";

export function GiftPersonalizationStep(props: { state: GiftBuilderState }) {
  const { t } = useLocale();

  return (
    <GiftStepCard
      stepIndex={1}
      badgeNumber="02"
      stepLabel={t(COPY.giftPage.step2Num)}
      title={t(COPY.giftPage.step2Title)}
      bodyClass="space-y-5"
      state={props.state}
    >
      <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step2Desc)}</p>

      <div>
        <label
          for="gift-recipient-name"
          class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
        >
          {t(COPY.giftPage.recipientNameLabel)} *
        </label>
        <input
          id="gift-recipient-name"
          type="text"
          autocomplete="off"
          value={props.state.giftDraft().name}
          onInput={(e) => props.state.setRecipientName(e.currentTarget.value)}
          placeholder={t(COPY.giftPage.recipientNamePlaceholder)}
          class="mt-2 w-full rounded-2xl border border-black/15 bg-[#f7f7f6] px-4 py-3 text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <div class="flex items-center justify-between">
          <label
            for="gift-dedication"
            class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
          >
            {t(COPY.giftPage.dedicationLabel)}
          </label>
          <span class="text-[11px] text-[#7d7d7d] tabular-nums">
            {props.state.giftDraft().message.length}/140
          </span>
        </div>
        <textarea
          id="gift-dedication"
          rows={3}
          maxLength={140}
          value={props.state.giftDraft().message}
          onInput={(e) => props.state.setDedicationMessage(e.currentTarget.value)}
          placeholder={t(COPY.giftPage.dedicationPlaceholder)}
          class="mt-2 w-full rounded-2xl border border-black/15 bg-[#f7f7f6] px-4 py-3 text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <Button variant="ghost" onClick={() => props.state.setStep(0)}>
          ← {t(COPY.giftPage.prevStep)}
        </Button>
        <Button
          variant="brand"
          disabled={!props.state.giftDraft().name.trim()}
          onClick={() => {
            props.state.setPreviewPage(1);
            props.state.setStep(2);
          }}
        >
          {t(COPY.giftPage.nextStep)} →
        </Button>
      </div>
    </GiftStepCard>
  );
}
