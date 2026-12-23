import type { PublicNews } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import {
  formatHighlightDate,
  formatHighlightExcerpt,
  getHighlightFallbackImage,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getNewsHref,
  resolveHighlightImage,
} from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";

export interface NewsListRowProps {
  item: PublicNews;
  index: number;
  allItems: readonly PublicNews[];
  onOpenDetail?: () => void;
}

export function NewsListRow(props: NewsListRowProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  const fallbackImage = () => getHighlightFallbackImage("news", props.index);
  const resolvedSrc = () =>
    resolveHighlightImage(props.item.photo, "news", props.index, platform().apiBaseUrl);
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const displayTitle = () => getLocalizedNewsTitle(props.item, locale());
  const excerpt = () =>
    formatHighlightExcerpt(getLocalizedNewsDescription(props.item, locale()), displayTitle());
  const href = () => getNewsHref(props.item, locale(), props.allItems);

  return (
    <article class="group overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md">
      <div class="grid grid-cols-1 md:grid-cols-12">
        <a
          href={href()}
          onClick={() => props.onOpenDetail?.()}
          class="relative block aspect-[16/10] w-full overflow-hidden bg-[#111111] md:col-span-4 md:aspect-auto md:min-h-56"
        >
          <img
            src={imgSrc()}
            alt={displayTitle()}
            onError={() => {
              if (imgSrc() !== fallbackImage()) {
                setImgSrc(fallbackImage());
              }
            }}
            class="card-photo-zoom h-full w-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-black/10" />
          <span class="absolute top-3.5 left-3.5 rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wide text-[#111111] uppercase">
            {t(COPY.promos.newsBadge)}
          </span>
        </a>

        <div class="flex flex-col justify-between p-6 md:col-span-8 md:p-7">
          <div>
            <div class="flex flex-wrap items-center gap-2 text-xs font-medium text-[#36671b] tabular-nums">
              <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <time datetime={new Date(props.item.date).toISOString()}>
                {formatHighlightDate(props.item.date, locale())}
              </time>
            </div>

            <a href={href()} onClick={() => props.onOpenDetail?.()} class="mt-2 block">
              <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase transition-colors group-hover:text-[#36671b] md:text-2xl">
                {displayTitle()}
              </h2>
            </a>

            <Show when={excerpt()}>
              <p class="mt-2.5 line-clamp-3 text-sm leading-relaxed text-stone-600">{excerpt()}</p>
            </Show>
          </div>

          <div class="mt-5 flex items-center justify-between gap-3 border-t border-black/8 pt-4">
            <span class="font-mono text-[11px] text-stone-400">{props.item.id}</span>
            <a
              href={href()}
              onClick={() => props.onOpenDetail?.()}
              class="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
            >
              {t(COPY.promos.readMore)} →
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
