import type { PublicReview } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getBookingBasePath } from "../treatmentHelpers";
import { ReviewCard } from "./ReviewCard";

export interface CommentsFeedSectionProps {
  items: PublicReview[];
  hasInitialError: boolean;
  isInitialLoading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: boolean;
  onRetry: () => void;
  onLoadMore: () => void;
  onSentinelMount: (el: HTMLDivElement) => void;
}

export function CommentsFeedSection(props: CommentsFeedSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="mx-auto max-w-5xl px-2 py-12 sm:px-6 xl:px-8">
      <Show
        when={!props.hasInitialError}
        fallback={
          <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
            <p class="text-sm font-medium text-red-700">{t(COPY.commentsPage.error)}</p>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
            >
              {t(COPY.commentsPage.retry)}
            </button>
          </div>
        }
      >
        <Show
          when={!props.isInitialLoading}
          fallback={
            <div class="grid grid-cols-1 gap-5 md:grid-cols-2" aria-busy="true">
              <For each={[0, 1, 2, 3]}>
                {() => (
                  <div class="h-44 animate-pulse rounded-3xl border border-black/8 bg-white p-6" />
                )}
              </For>
            </div>
          }
        >
          <Show
            when={props.items.length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center">
                <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
                  {t(COPY.commentsPage.emptyTitle)}
                </h2>
                <p class="mt-2 text-sm text-stone-600">{t(COPY.commentsPage.emptyDesc)}</p>
                <a
                  href={getBookingBasePath(locale())}
                  class="mt-5 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                >
                  {t(COPY.commentsPage.bookCta)}
                </a>
              </div>
            }
          >
            <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
              <For each={props.items}>{(review) => <ReviewCard review={review} />}</For>
            </div>

            <Show when={props.hasMore}>
              <div
                ref={(el) => props.onSentinelMount(el)}
                data-testid="comments-scroll-sentinel"
                class="mt-10 flex flex-col items-center gap-3"
              >
                <Show when={props.loadMoreError}>
                  <p class="text-xs font-medium text-red-600">{t(COPY.commentsPage.error)}</p>
                </Show>
                <button
                  type="button"
                  disabled={props.loadingMore}
                  onClick={() => props.onLoadMore()}
                  class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-black/15 bg-white px-6 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {props.loadingMore
                    ? t(COPY.commentsPage.loadingMore)
                    : t(COPY.commentsPage.loadMore)}
                </button>
              </div>
            </Show>

            <Show when={!props.hasMore && props.items.length > 0}>
              <p class="mt-10 text-center text-xs text-stone-500">
                {t(COPY.commentsPage.endOfList)}
              </p>
            </Show>
          </Show>
        </Show>
      </Show>
    </section>
  );
}
