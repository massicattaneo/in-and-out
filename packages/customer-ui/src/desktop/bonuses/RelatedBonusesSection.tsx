import type { PublicBonus } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getBonusCategoryLabel } from "../cartHelpers";
import { COPY, useLocale } from "../i18n";
import {
  formatEuroPrice,
  getBonusesBasePath,
  getBonusHref,
  getLocalizedBonusTitle,
} from "../treatmentHelpers";

export interface RelatedBonusesSectionProps {
  relatedBonuses: PublicBonus[];
  allBonuses: PublicBonus[];
}

export function RelatedBonusesSection(props: RelatedBonusesSectionProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.relatedBonuses.length > 0}>
      <div class="mt-14">
        <div class="flex items-end justify-between gap-4">
          <h2 class="font-display text-2xl font-bold tracking-tight uppercase">
            {locale() === "en" ? "More savings packs" : "Otros bonos que te pueden interesar"}
          </h2>
          <a
            href={getBonusesBasePath(locale())}
            class="text-xs font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
          >
            {locale() === "en" ? "View all" : "Ver todos"} →
          </a>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <For each={props.relatedBonuses}>
            {(rel) => (
              <a
                href={getBonusHref(rel, props.allBonuses, locale())}
                class="group flex flex-col justify-between rounded-3xl border border-black/8 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md"
              >
                <div>
                  <div class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                    {getBonusCategoryLabel(rel, locale())} · {rel.totalSessions}{" "}
                    {rel.totalSessions === 1
                      ? t(COPY.bonusesPage.sessionSingle)
                      : t(COPY.bonusesPage.sessionPlural)}
                  </div>
                  <h3 class="mt-1.5 text-base font-bold text-[#111111] group-hover:text-[#36671b]">
                    {getLocalizedBonusTitle(rel, locale())}
                  </h3>
                </div>
                <div class="mt-4 flex items-baseline justify-between border-t border-black/6 pt-3">
                  <span class="font-display text-xl font-bold text-[#111111] tabular-nums">
                    {formatEuroPrice(rel.price)}
                  </span>
                  <span class="text-xs font-semibold text-[#36671b]">
                    {t(COPY.priceList.viewButton)} →
                  </span>
                </div>
              </a>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
