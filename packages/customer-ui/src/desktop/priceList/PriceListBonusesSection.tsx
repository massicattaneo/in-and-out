import type { PublicBonus } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getBonusesBasePath,
  getBonusHref,
  getLocalizedBonusTitle,
} from "../treatmentHelpers";

export interface PriceListBonusesSectionProps {
  bonuses: PublicBonus[];
  allBonuses: PublicBonus[];
}

export function PriceListBonusesSection(props: PriceListBonusesSectionProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.bonuses.length > 0}>
      <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
        <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
            <a href={getBonusesBasePath(locale())} class="transition-colors hover:text-[#36671b]">
              {t(COPY.priceList.bonusesSectionTitle)}
            </a>
          </h2>
          <span class="rounded-full bg-[#e6f4dd] px-3 py-1 text-xs font-semibold text-[#36671b] tabular-nums">
            {props.bonuses.length}
          </span>
        </header>

        <ul class="divide-y divide-black/6 px-6 print:px-0">
          <For each={props.bonuses}>
            {(bonus) => {
              const savings = () =>
                bonus.regularPrice && bonus.regularPrice > bonus.price
                  ? Math.round((bonus.regularPrice - bonus.price) * 100) / 100
                  : 0;
              const sessionsText = () =>
                `${bonus.totalSessions} ${
                  bonus.totalSessions === 1
                    ? t(COPY.priceList.sessionsSingle)
                    : t(COPY.priceList.sessionsPlural)
                }`;

              return (
                <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <a
                        href={getBonusHref(bonus, props.allBonuses, locale())}
                        class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                      >
                        {getLocalizedBonusTitle(bonus, locale())}
                      </a>
                      <Show when={savings() > 0}>
                        <span class="rounded-full bg-[#e6f4dd] px-2.5 py-0.5 text-[10px] font-bold text-[#36671b]">
                          {t(COPY.priceList.saveLabel)} {formatEuroPrice(savings())}
                        </span>
                      </Show>
                    </div>
                    <div class="mt-0.5 text-xs text-[#777777]">{sessionsText()}</div>
                  </div>

                  <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                    <div class="flex items-baseline gap-2 text-right">
                      <Show when={savings() > 0 && bonus.regularPrice}>
                        {(reg) => (
                          <span class="text-xs text-[#888888] tabular-nums line-through">
                            {formatEuroPrice(reg())}
                          </span>
                        )}
                      </Show>
                      <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                        {formatEuroPrice(bonus.price)}
                      </span>
                    </div>

                    <a
                      href={getBonusHref(bonus, props.allBonuses, locale())}
                      class="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/15 px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#56ab29] hover:text-white print:hidden"
                    >
                      {t(COPY.priceList.viewButton)}
                    </a>
                  </div>
                </li>
              );
            }}
          </For>
        </ul>
      </article>
    </Show>
  );
}
