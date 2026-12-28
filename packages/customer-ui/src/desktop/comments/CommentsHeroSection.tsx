import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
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
    <PageHeroBanner class="py-14 md:py-16">
      <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#3b5233]">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.commentsPage.breadcrumb)}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div class="max-w-2xl">
            <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
              {t(COPY.commentsPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {t(COPY.commentsPage.title)}
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-[#283823] md:text-base">
              {t(COPY.commentsPage.subtitle)}
            </p>
          </div>

          <div class="flex flex-col items-start gap-3 md:items-end">
            <Show when={props.totalCount > 0}>
              <div class="shrink-0 rounded-2xl border border-[#1c2e16]/12 bg-white/75 px-5 py-4 shadow-2xs backdrop-blur-md">
                <div class="text-[11px] font-semibold tracking-wider text-[#3b5233] uppercase">
                  {t(COPY.commentsPage.averageLabel)}
                </div>
                <div class="mt-1 flex items-baseline gap-2">
                  <span class="font-display text-3xl font-bold text-[#2d6912] tabular-nums">
                    {props.averageRating.toFixed(1)}
                  </span>
                  <span class="text-sm text-[#56ab29]" aria-hidden="true">
                    ★★★★★
                  </span>
                  <span class="text-xs text-[#283823] tabular-nums">
                    · {props.totalCount} {t(COPY.commentsPage.reviewsCountLabel)}
                  </span>
                </div>
                <Show when={props.ratedCount > 0}>
                  <div class="mt-1 text-[11px] text-[#4b6143] tabular-nums">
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
    </PageHeroBanner>
  );
}
