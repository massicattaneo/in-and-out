import type { PublicNews } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatHighlightDate, type HighlightLink } from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath, getNewsBasePath, getTreatmentsBasePath } from "../treatmentHelpers";

export interface NewsDetailArticleProps {
  item: PublicNews;
  displayTitle: string;
  imgSrc: string;
  body: {
    paragraphs: string[];
    links: HighlightLink[];
  };
  onImageError: () => void;
  onBookClick?: (context?: string) => void;
}

export function NewsDetailArticle(props: NewsDetailArticleProps) {
  const { locale, t } = useLocale();

  return (
    <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs">
      <div class="relative aspect-[16/8] w-full overflow-hidden bg-[#111111]">
        <img
          src={props.imgSrc}
          alt={props.displayTitle}
          onError={() => props.onImageError()}
          class="h-full w-full object-cover"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <div class="absolute bottom-5 left-6 flex flex-wrap items-center gap-2.5 md:left-10">
          <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase">
            {t(COPY.promos.newsBadge)}
          </span>
          <time
            datetime={new Date(props.item.date).toISOString()}
            class="rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs"
          >
            {formatHighlightDate(props.item.date, locale())}
          </time>
        </div>
      </div>

      <div class="p-6 md:p-10">
        <a
          href={getNewsBasePath(locale())}
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
        >
          <span aria-hidden="true">←</span>
          <span>{t(COPY.newsPage.backToNews)}</span>
        </a>

        <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-4xl">
          {props.displayTitle}
        </h1>

        <Show when={props.body.paragraphs.length > 0}>
          <div class="mt-6 space-y-4 text-sm leading-relaxed text-stone-700 md:text-base">
            <For each={props.body.paragraphs}>{(para) => <p>{para}</p>}</For>
          </div>
        </Show>

        <Show when={props.body.links.length > 0}>
          <div class="mt-6 flex flex-wrap gap-2.5">
            <For each={props.body.links}>
              {(link) => (
                <a
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noopener noreferrer" : undefined}
                  class="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-[#f7f7f6] px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
                >
                  <span>{link.label}</span>
                  <span aria-hidden="true">→</span>
                </a>
              )}
            </For>
          </div>
        </Show>

        <div class="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-black/10 pt-6">
          <a
            href={getTreatmentsBasePath(locale())}
            class="inline-flex min-h-11 items-center justify-center rounded-xl border border-black/15 px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-stone-100"
          >
            {t(COPY.promos.exploreTreatments)}
          </a>

          <Show
            when={props.onBookClick}
            fallback={
              <a
                href={`${getLocaleBasePath(locale())}#centers`}
                class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
              >
                {t(COPY.promos.bookAppointment)}
              </a>
            }
          >
            {(handler) => (
              <button
                type="button"
                onClick={() => handler()(props.item.id)}
                class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
              >
                {t(COPY.promos.bookAppointment)}
              </button>
            )}
          </Show>
        </div>
      </div>
    </article>
  );
}
