import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface NewsHeroSectionProps {
  totalCount: number;
}

export function NewsHeroSection(props: NewsHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#d3ff00]/10 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-[#d3ff00]">{t(COPY.newsPage.breadcrumb)}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
              {t(COPY.newsPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
              {t(COPY.newsPage.title)}
            </h1>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.newsPage.subtitle)}
            </p>
          </div>

          <Show when={props.totalCount > 0}>
            <div class="inline-flex items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white md:self-auto">
              <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <span class="tabular-nums">
                {props.totalCount}{" "}
                {props.totalCount === 1
                  ? t(COPY.newsPage.countSingle)
                  : t(COPY.newsPage.countPlural)}
              </span>
            </div>
          </Show>
        </div>
      </div>
    </section>
  );
}
