import type { PublicBeautyParty } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { BeautyPartyCard } from "../BeautyPartyCard";
import { getBeautyPartiesBasePath } from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";

export interface RelatedBeautyPartiesSectionProps {
  otherParties: PublicBeautyParty[];
  allParties: PublicBeautyParty[];
}

export function RelatedBeautyPartiesSection(props: RelatedBeautyPartiesSectionProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.otherParties.length > 0}>
      <div class="mt-14">
        <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.partiesPage.relatedEyebrow)}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {t(COPY.partiesPage.relatedTitle)}
            </h2>
          </div>
          <a
            href={getBeautyPartiesBasePath(locale())}
            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
          >
            {t(COPY.partiesPage.viewAll)} →
          </a>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
          <For each={props.otherParties}>
            {(other) => <BeautyPartyCard party={other} allParties={props.allParties} />}
          </For>
        </div>
      </div>
    </Show>
  );
}
