import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface BonusesHeroBannerProps {
  bonusesCount: number;
}

export function BonusesHeroBanner(props: BonusesHeroBannerProps) {
  const { locale, t } = useLocale();

  return (
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#d3ff00]/10 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-[#d3ff00]">{t(COPY.nav.bonuses)}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
              {t(COPY.bonusesPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
              {t(COPY.bonusesPage.title)}
            </h1>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.bonusesPage.subtitle)}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <Show when={props.bonusesCount > 0}>
              <div class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span class="tabular-nums">
                  {props.bonusesCount} {t(COPY.bonusesPage.availableBadge)}
                </span>
              </div>
            </Show>
            <div class="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-stone-300">
              {t(COPY.bonusesPage.validBadge)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
