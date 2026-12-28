import type { PublicReview } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatHighlightDate } from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";

function renderStars(rate: number): string {
  const clamped = Math.max(0, Math.min(5, Math.round(rate)));
  return `${"★".repeat(clamped)}${"☆".repeat(5 - clamped)}`;
}

export interface ReviewCardProps {
  review: PublicReview;
}

export function ReviewCard(props: ReviewCardProps) {
  const { locale, t } = useLocale();

  const langTag = () => {
    const raw = props.review.lang.trim().toLowerCase();
    return raw.startsWith("en")
      ? t(COPY.commentsPage.originalLangBadgeEn)
      : t(COPY.commentsPage.originalLangBadgeEs);
  };

  const displayName = () => props.review.name.trim().split(/\s+/)[0] || "Cliente";

  return (
    <article class="flex h-full flex-col justify-between rounded-3xl border border-black/8 bg-white p-6 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md">
      <div>
        <div class="flex items-center justify-between gap-3">
          <Show
            when={props.review.rate >= 1}
            fallback={
              <span class="rounded-full bg-[#e6f4dd] px-3 py-1 text-[11px] font-bold tracking-wide text-[#36671b] uppercase">
                {t(COPY.commentsPage.noStarsLabel)}
              </span>
            }
          >
            <div
              class="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3 py-1 text-xs font-semibold text-[#d3ff00]"
              aria-label={`${props.review.rate} / 5`}
            >
              <span aria-hidden="true" class="tracking-wider">
                {renderStars(props.review.rate)}
              </span>
              <span class="text-[11px] text-white tabular-nums">{props.review.rate}.0</span>
            </div>
          </Show>

          <span class="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-stone-500 uppercase">
            {langTag()}
          </span>
        </div>

        <p
          lang={props.review.lang}
          class="mt-4 text-sm leading-relaxed whitespace-pre-line text-[#222222]"
        >
          “{props.review.description}”
        </p>
      </div>

      <div class="mt-5 flex items-center justify-between gap-3 border-t border-black/8 pt-4 text-xs">
        <div class="flex items-center gap-2">
          <span
            class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6f4dd] font-bold text-[#36671b] uppercase"
            aria-hidden="true"
          >
            {displayName().slice(0, 1) || "C"}
          </span>
          <span class="font-semibold text-[#111111]">{displayName()}</span>
        </div>

        <time
          datetime={new Date(props.review.created).toISOString()}
          class="text-stone-500 tabular-nums"
        >
          {formatHighlightDate(props.review.created, locale())}
        </time>
      </div>
    </article>
  );
}
