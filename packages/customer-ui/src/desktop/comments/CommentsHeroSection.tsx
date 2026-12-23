import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface CommentsHeroSectionProps {
  totalCount: number;
  ratedCount: number;
  averageRating: number;
  onLeaveCommentClick: () => void;
}

export function CommentsHeroSection(props: CommentsHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#d3ff00]/12 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-[#d3ff00]">{t(COPY.commentsPage.breadcrumb)}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div class="max-w-2xl">
            <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
              {t(COPY.commentsPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
              {t(COPY.commentsPage.title)}
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.commentsPage.subtitle)}
            </p>
          </div>

          <div class="flex flex-col items-start gap-3 md:items-end">
            <Show when={props.totalCount > 0}>
              <div class="shrink-0 rounded-2xl border border-white/15 bg-white/8 px-5 py-4 backdrop-blur-xs">
                <div class="text-[11px] font-semibold tracking-wider text-stone-300 uppercase">
                  {t(COPY.commentsPage.averageLabel)}
                </div>
                <div class="mt-1 flex items-baseline gap-2">
                  <span class="font-display text-3xl font-bold text-[#d3ff00] tabular-nums">
                    {props.averageRating.toFixed(1)}
                  </span>
                  <span class="text-sm text-[#d3ff00]" aria-hidden="true">
                    ★★★★★
                  </span>
                  <span class="text-xs text-stone-300 tabular-nums">
                    · {props.totalCount} {t(COPY.commentsPage.reviewsCountLabel)}
                  </span>
                </div>
                <Show when={props.ratedCount > 0}>
                  <div class="mt-1 text-[11px] text-stone-400 tabular-nums">
                    {t(COPY.commentsPage.ratingSummaryPrefix)} {props.ratedCount}{" "}
                    {t(COPY.commentsPage.ratingSummarySuffix)}
                  </div>
                </Show>
              </div>
            </Show>

            <button
              type="button"
              onClick={() => props.onLeaveCommentClick()}
              class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#36671b]"
            >
              <span aria-hidden="true">★</span>
              <span>{t(COPY.commentsPage.leaveCommentCta)}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
