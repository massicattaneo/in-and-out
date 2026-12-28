import type { PublicGift } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { BotanicalSageBackdrop } from "../PageHeroBanner";

export interface GiftCardHeroHeaderProps {
  gift: PublicGift;
}

export function GiftCardHeroHeader(props: GiftCardHeroHeaderProps) {
  const { t } = useLocale();

  return (
    <div class="relative overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-8 text-[#142010] shadow-lg md:p-10">
      <BotanicalSageBackdrop />

      <div class="relative flex flex-wrap items-center justify-between gap-4">
        <InOutLogo tone="dark" size="sm" />
        <span class="rounded-full border border-[#56ab29]/25 bg-white/80 px-3.5 py-1 text-xs font-bold tracking-wider text-[#2d6912] uppercase shadow-2xs backdrop-blur-md">
          {t(COPY.gift.previewLabel)}
        </span>
      </div>

      <div class="relative mt-8">
        <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
          {t(COPY.gift.eyebrow)}
        </p>
        <h1 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
          {t(COPY.giftCardPage.congratsPrefix)} {props.gift.name}!
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
          {t(COPY.giftCardPage.receivedSubtitle)}
        </p>
        <Show when={props.gift.message}>
          {(msg) => (
            <blockquote class="mt-5 border-l-2 border-[#56ab29] pl-4 text-sm text-[#142010] italic">
              “{msg()}”
            </blockquote>
          )}
        </Show>
      </div>
    </div>
  );
}
