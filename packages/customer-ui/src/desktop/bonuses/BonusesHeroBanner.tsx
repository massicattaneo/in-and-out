import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface BonusesHeroBannerProps {
  bonusesCount: number;
}

export function BonusesHeroBanner(props: BonusesHeroBannerProps) {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner seasonalHost class="py-14 md:py-16">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#3b5233]">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.nav.bonuses)}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
              {t(COPY.bonusesPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {t(COPY.bonusesPage.title)}
            </h1>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
              {t(COPY.bonusesPage.subtitle)}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <Show when={props.bonusesCount > 0}>
              <div class="inline-flex items-center gap-2 rounded-full border border-[#1c2e16]/12 bg-white/75 px-4 py-2 text-xs font-semibold text-[#142010] shadow-2xs backdrop-blur-md">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span class="tabular-nums">
                  {props.bonusesCount} {t(COPY.bonusesPage.availableBadge)}
                </span>
              </div>
            </Show>
            <div class="inline-flex items-center rounded-full border border-[#1c2e16]/12 bg-white/55 px-4 py-2 text-xs font-medium text-[#283823] backdrop-blur-md">
              {t(COPY.bonusesPage.validBadge)}
            </div>
          </div>
        </div>
      </div>
    </PageHeroBanner>
  );
}
