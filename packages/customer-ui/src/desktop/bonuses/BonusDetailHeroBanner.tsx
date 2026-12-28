import type { PublicBonus } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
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
    <PageHeroBanner seasonalHost class="py-10 md:py-12">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-[#3b5233]"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getBonusesBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.nav.bonuses)}
          </a>
          <Show when={props.bonus}>
            <>
              <span aria-hidden="true">/</span>
              <span class="font-semibold text-[#2d6912]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>

        <Show when={props.bonus}>
          <div class="mt-5 flex flex-wrap items-center gap-2.5">
            <span class="rounded-full border border-[#1c2e16]/12 bg-white/75 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#283823] uppercase backdrop-blur-md">
              {props.categoryLabel}
            </span>
            <span class="rounded-full bg-[#142010] px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
              {props.sessionsLabel}
            </span>
            <Show when={props.discountPct > 0}>
              <span class="rounded-full bg-[#56ab29] px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
                -{props.discountPct}%
              </span>
            </Show>
          </div>

          <h1 class="font-display mt-4 max-w-4xl text-3xl leading-none font-bold tracking-tight text-[#142010] uppercase sm:text-5xl">
            {props.displayTitle}
          </h1>
        </Show>
      </div>
    </PageHeroBanner>
  );
}
