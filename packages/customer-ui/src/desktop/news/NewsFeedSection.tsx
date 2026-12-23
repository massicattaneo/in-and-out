import type { PublicNews } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { NewsListRow } from "./NewsListRow";

export interface NewsFeedSectionProps {
  items: readonly PublicNews[];
  hasInitialError: boolean;
  isInitialLoading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: boolean;
  onRetry: () => void;
  onLoadMore: () => void;
  onOpenDetail: () => void;
  onSentinelMount: (el: HTMLDivElement) => void;
}

export function NewsFeedSection(props: NewsFeedSectionProps) {
  const { t } = useLocale();

  return (
    <section class="mx-auto max-w-5xl px-2 py-12 sm:px-6 xl:px-8">
      <Show
        when={!props.hasInitialError}
        fallback={
          <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
            <p class="text-sm font-medium text-red-700">{t(COPY.newsPage.error)}</p>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#56ab29]"
            >
              {t(COPY.newsPage.retry)}
            </button>
          </div>
        }
      >
        <Show
          when={!props.isInitialLoading}
          fallback={
            <div class="space-y-5">
              <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
              <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
              <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
            </div>
          }
        >
          <Show
            when={props.items.length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center">
                <h2 class="font-display text-xl font-bold uppercase">
                  {t(COPY.newsPage.emptyTitle)}
                </h2>
                <p class="mt-2 text-sm text-stone-600">{t(COPY.newsPage.emptyDesc)}</p>
              </div>
            }
          >
            <div class="space-y-5">
              <For each={props.items}>
                {(item, index) => (
                  <NewsListRow
                    item={item}
                    index={index()}
                    allItems={props.items}
                    onOpenDetail={props.onOpenDetail}
                  />
                )}
              </For>
            </div>

            <div class="mt-10 flex flex-col items-center gap-4">
              <Show when={props.loadMoreError}>
                <p class="text-xs font-medium text-red-600">{t(COPY.newsPage.error)}</p>
              </Show>

              <Show
                when={props.hasMore}
                fallback={
                  <p class="text-xs font-medium tracking-wide text-stone-500">
                    {t(COPY.newsPage.endOfList)}
                  </p>
                }
              >
                <div
                  ref={(el) => props.onSentinelMount(el)}
                  class="flex flex-col items-center gap-3 py-2"
                  data-testid="news-scroll-sentinel"
                >
                  <Show when={props.loadingMore}>
                    <span class="text-xs font-medium text-stone-600">
                      {t(COPY.newsPage.loadingMore)}
                    </span>
                  </Show>
                  <button
                    type="button"
                    disabled={props.loadingMore}
                    onClick={() => props.onLoadMore()}
                    class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {props.loadingMore ? t(COPY.newsPage.loadingMore) : t(COPY.newsPage.loadMore)}
                  </button>
                </div>
              </Show>
            </div>
          </Show>
        </Show>
      </Show>
    </section>
  );
}
