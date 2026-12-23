import type { PublicNews } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatHighlightDate,
  formatHighlightExcerpt,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getNewsHref,
} from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";
import { getNewsBasePath } from "../treatmentHelpers";

export interface RelatedNewsSectionProps {
  current: PublicNews;
  related: PublicNews[];
}

export function RelatedNewsSection(props: RelatedNewsSectionProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.related.length > 0}>
      <div class="mt-14">
        <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.newsPage.relatedEyebrow)}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {t(COPY.newsPage.relatedTitle)}
            </h2>
          </div>
          <a
            href={getNewsBasePath(locale())}
            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
          >
            {t(COPY.promos.viewAll)} →
          </a>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-3">
          <For each={props.related}>
            {(other) => {
              const otherTitle = () => getLocalizedNewsTitle(other, locale());
              const otherDesc = () => getLocalizedNewsDescription(other, locale());
              return (
                <a
                  href={getNewsHref(other, locale(), [props.current, ...props.related])}
                  class="group flex flex-col justify-between rounded-3xl border border-black/8 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="rounded-full bg-[#d3ff00] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#111111] uppercase">
                        {t(COPY.promos.newsBadge)}
                      </span>
                      <span class="text-xs text-stone-500 tabular-nums">
                        {formatHighlightDate(other.date, locale())}
                      </span>
                    </div>
                    <h3 class="font-display mt-3 text-lg font-bold tracking-tight text-[#111111] uppercase transition-colors group-hover:text-[#36671b]">
                      {otherTitle()}
                    </h3>
                    <p class="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-600">
                      {formatHighlightExcerpt(otherDesc(), otherTitle())}
                    </p>
                  </div>
                  <div class="mt-4 text-xs font-semibold text-[#36671b]">
                    {t(COPY.promos.readMore)} →
                  </div>
                </a>
              );
            }}
          </For>
        </div>
      </div>
    </Show>
  );
}
