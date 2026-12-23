import type { PublicGift } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";

export interface GiftCardHeroHeaderProps {
  gift: PublicGift;
}

export function GiftCardHeroHeader(props: GiftCardHeroHeaderProps) {
  const { t } = useLocale();

  return (
    <div class="relative overflow-hidden rounded-3xl bg-[#111111] p-8 text-white shadow-xl md:p-10">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#56ab29]/22 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-12 h-60 w-60 rounded-full bg-[#feaeff]/12 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative flex flex-wrap items-center justify-between gap-4">
        <InOutLogo tone="light" size="sm" />
        <span class="rounded-full bg-[#d3ff00] px-3.5 py-1 text-xs font-bold tracking-wider text-[#111111] uppercase">
          {t(COPY.gift.previewLabel)}
        </span>
      </div>

      <div class="relative mt-8">
        <p class="text-xs font-semibold tracking-[0.2em] text-[#56ab29] uppercase">
          {t(COPY.gift.eyebrow)}
        </p>
        <h1 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-5xl">
          {t(COPY.giftCardPage.congratsPrefix)} {props.gift.name}!
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
          {t(COPY.giftCardPage.receivedSubtitle)}
        </p>
        <Show when={props.gift.message}>
          {(msg) => (
            <blockquote class="mt-5 border-l-2 border-[#56ab29] pl-4 text-sm text-stone-200 italic">
              “{msg()}”
            </blockquote>
          )}
        </Show>
      </div>
    </div>
  );
}
