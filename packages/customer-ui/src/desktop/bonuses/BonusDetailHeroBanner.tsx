import type { PublicBonus } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getBonusesBasePath, getLocaleBasePath } from "../treatmentHelpers";

export interface BonusDetailHeroBannerProps {
  bonus: PublicBonus | undefined;
  displayTitle: string;
  categoryLabel: string;
  sessionsLabel: string;
  discountPct: number;
}

export function BonusDetailHeroBanner(props: BonusDetailHeroBannerProps) {
  const { locale, t } = useLocale();

  return (
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getBonusesBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.nav.bonuses)}
          </a>
          <Show when={props.bonus}>
            <>
              <span aria-hidden="true">/</span>
              <span class="text-[#d3ff00]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>

        <Show when={props.bonus}>
          <div class="mt-5 flex flex-wrap items-center gap-2.5">
            <span class="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-stone-200 uppercase">
              {props.categoryLabel}
            </span>
            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wider text-[#111111] uppercase">
              {props.sessionsLabel}
            </span>
            <Show when={props.discountPct > 0}>
              <span class="rounded-full bg-[#56ab29] px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
                -{props.discountPct}%
              </span>
            </Show>
          </div>

          <h1 class="font-display mt-4 max-w-4xl text-3xl leading-none font-bold tracking-tight uppercase sm:text-5xl">
            {props.displayTitle}
          </h1>
        </Show>
      </div>
    </section>
  );
}
