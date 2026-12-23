import type { PublicBeautyParty } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyTitle,
} from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";

export interface PriceListBeautyPartiesSectionProps {
  parties: PublicBeautyParty[];
  allParties: PublicBeautyParty[];
}

export function PriceListBeautyPartiesSection(props: PriceListBeautyPartiesSectionProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.parties.length > 0}>
      <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
        <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
            <a
              href={getBeautyPartiesBasePath(locale())}
              class="transition-colors hover:text-[#36671b]"
            >
              {t(COPY.priceList.beautyPartiesSectionTitle)}
            </a>
          </h2>
          <span class="rounded-full bg-[#feaeff]/35 px-3 py-1 text-xs font-semibold text-[#111111] tabular-nums">
            {props.parties.length}
          </span>
        </header>

        <ul class="divide-y divide-black/6 px-6 print:px-0">
          <For each={props.parties}>
            {(party) => (
              <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                <div class="min-w-0 flex-1">
                  <a
                    href={getBeautyPartyHref(party, props.allParties, locale())}
                    class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                  >
                    {getLocalizedBeautyPartyTitle(party, locale())}
                  </a>
                </div>

                <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                  <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                    {formatEuroPrice(party.price)}
                  </span>

                  <a
                    href={getBeautyPartyHref(party, props.allParties, locale())}
                    class="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/15 px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#56ab29] hover:text-white print:hidden"
                  >
                    {t(COPY.priceList.viewButton)}
                  </a>
                </div>
              </li>
            )}
          </For>
        </ul>
      </article>
    </Show>
  );
}
