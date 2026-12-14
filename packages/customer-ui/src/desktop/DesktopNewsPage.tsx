import type { NewsPage, PublicNews } from "@in-and-out/domain";
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  Suspense,
  untrack,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import {
  formatHighlightDate,
  formatHighlightExcerpt,
  getHighlightFallbackImage,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getNewsHref,
  resolveHighlightImage,
} from "./highlightHelpers";
import { useHomeHighlights } from "./homeHighlightsStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getLocaleBasePath, getNewsBasePath } from "./treatmentHelpers";

export interface DesktopNewsPageProps {
  initialNewsPage?: NewsPage;
  fetchNewsPage?: (params: { offset: number; limit: number }) => Promise<NewsPage>;
  pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 12;

function NewsListRow(props: {
  item: PublicNews;
  index: number;
  allItems: readonly PublicNews[];
  onOpenDetail?: () => void;
}) {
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

function DesktopNewsPageContent(props: DesktopNewsPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const highlightsStore = useHomeHighlights();

  const pageSize = () => Math.max(1, props.pageSize ?? DEFAULT_PAGE_SIZE);
  const initialSnapshot = untrack(() => ({
    pageSize: pageSize(),
    archive:
      !isServer && props.initialNewsPage === undefined ? highlightsStore.newsArchive() : null,
  }));
  const initialCachedArchive = initialSnapshot.archive;
  const hasUsableCache =
    initialCachedArchive !== null &&
    initialCachedArchive.items.length > 0 &&
    initialCachedArchive.pageSize === initialSnapshot.pageSize;

  const loadPage = async (offset: number): Promise<NewsPage> => {
    if (props.fetchNewsPage) {
      return props.fetchNewsPage({ offset, limit: pageSize() });
    }
    const client = platform().apiClient;
    if (!client) {
      return { items: [], total: 0, nextOffset: null };
    }
    return client.news.list.query({ offset, limit: pageSize() });
  };

  const shouldFetchInitial = () => {
    if (props.initialNewsPage !== undefined) return false;
    if (hasUsableCache) return false;
    return Boolean(props.fetchNewsPage ?? platform().apiClient);
  };

  const [initialResource, { refetch }] = createResource(shouldFetchInitial, () => loadPage(0));
  const [extraItems, setExtraItems] = createSignal<PublicNews[]>(
    hasUsableCache ? initialCachedArchive.items : [],
  );
  const [overrideNextOffset, setOverrideNextOffset] = createSignal<number | null | undefined>(
    hasUsableCache ? initialCachedArchive.nextOffset : undefined,
  );
  const [overrideTotal, setOverrideTotal] = createSignal<number | undefined>(
    hasUsableCache ? initialCachedArchive.total : undefined,
  );
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [loadMoreError, setLoadMoreError] = createSignal(false);
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | undefined>(undefined);

  // Use resource() on SSR so renderToStringAsync waits, and .latest on client so Suspense never blanks the page.
  const firstPage = (): NewsPage | undefined => {
    if (props.initialNewsPage !== undefined) return props.initialNewsPage;
    if (hasUsableCache) {
      return {
        items: initialCachedArchive.items,
        total: initialCachedArchive.total,
        nextOffset: initialCachedArchive.nextOffset,
      };
    }
    if (!shouldFetchInitial()) return { items: [], total: 0, nextOffset: null };
    if (isServer) {
      return initialResource.error ? undefined : initialResource();
    }
    return initialResource.error ? undefined : initialResource.latest;
  };

  const allItems = createMemo<PublicNews[]>(() => {
    const base = firstPage()?.items ?? [];
    const seen = new Set<string>();
    const combined: PublicNews[] = [];
    for (const item of [...base, ...extraItems()]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined;
  });

  const totalCount = () => overrideTotal() ?? firstPage()?.total ?? allItems().length;

  const nextOffset = (): number | null => {
    const override = overrideNextOffset();
    if (override !== undefined) return override;
    return firstPage()?.nextOffset ?? null;
  };

  const hasMore = () => nextOffset() !== null;
  const isInitialLoading = () => {
    if (props.initialNewsPage !== undefined || hasUsableCache || !shouldFetchInitial()) {
      return false;
    }
    return initialResource.loading && initialResource.latest === undefined;
  };
  const hasInitialError = () =>
    props.initialNewsPage === undefined &&
    !hasUsableCache &&
    shouldFetchInitial() &&
    Boolean(initialResource.error);

  let lastScrollY = typeof window !== "undefined" ? window.scrollY : 0;
  let navigatingToDetail = false;

  // Keep archive cache synced on client so returning from detail or switching ES/EN preserves loaded pages.
  createEffect(() => {
    if (isServer || props.initialNewsPage !== undefined) return;
    const items = allItems();
    const total = totalCount();
    const next = nextOffset();
    const limit = pageSize();
    if (items.length === 0 && isInitialLoading()) return;
    const existing = untrack(() => highlightsStore.newsArchive());
    if (
      existing &&
      existing.items.length === items.length &&
      existing.total === total &&
      existing.nextOffset === next &&
      existing.pageSize === limit
    ) {
      return;
    }
    highlightsStore.setNewsArchive({
      items,
      total,
      nextOffset: next,
      pageSize: limit,
      scrollY: existing?.scrollY ?? lastScrollY,
      shouldRestoreScroll: existing?.shouldRestoreScroll ?? false,
    });
  });

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    const archive = highlightsStore.newsArchive();
    if (archive?.shouldRestoreScroll) {
      const targetY = archive.scrollY;
      highlightsStore.clearNewsScrollRestore();
      if (targetY > 0) {
        lastScrollY = targetY;
        const restore = () => {
          window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
        };
        restore();
        window.requestAnimationFrame(restore);
        window.setTimeout(restore, 0);
      }
    }

    const handleScroll = () => {
      lastScrollY = window.scrollY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    onCleanup(() => {
      window.removeEventListener("scroll", handleScroll);
      if (!navigatingToDetail) {
        const current = highlightsStore.newsArchive();
        if (current) {
          highlightsStore.setNewsArchive({
            ...current,
            scrollY: lastScrollY,
          });
        }
      }
    });
  });

  const handleOpenDetail = () => {
    if (isServer || typeof window === "undefined") return;
    navigatingToDetail = true;
    const currentY = window.scrollY;
    lastScrollY = currentY;
    highlightsStore.markNewsScrollRestore(currentY);
  };

  const loadMore = async () => {
    const offset = nextOffset();
    if (offset === null || loadingMore()) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const nextPage = await loadPage(offset);
      setExtraItems((prev) => [...prev, ...nextPage.items]);
      setOverrideNextOffset(nextPage.nextOffset);
      setOverrideTotal(nextPage.total);
    } catch {
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  createEffect(() => {
    if (isServer) return;
    const target = sentinelEl();
    const offset = nextOffset();
    if (
      !target ||
      offset === null ||
      loadingMore() ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(target);
    onCleanup(() => observer.disconnect());
  });

  return (
    <>
      <SeoHead
        title={t(COPY.newsPage.seoTitle)}
        description={t(COPY.newsPage.seoDesc)}
        canonicalPath={getNewsBasePath(locale())}
        alternates={{ es: "/es/novedades", en: "/en/news" }}
        image="/assets/images/promo-editorial.jpg"
      />

      {/* Editorial Dark Hero */}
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

            <Show when={totalCount() > 0}>
              <div class="inline-flex items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white md:self-auto">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span class="tabular-nums">
                  {totalCount()}{" "}
                  {totalCount() === 1 ? t(COPY.newsPage.countSingle) : t(COPY.newsPage.countPlural)}
                </span>
              </div>
            </Show>
          </div>
        </div>
      </section>

      {/* Infinite Scroll News List */}
      <section class="mx-auto max-w-5xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!hasInitialError()}
          fallback={
            <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
              <p class="text-sm font-medium text-red-700">{t(COPY.newsPage.error)}</p>
              <button
                type="button"
                onClick={() => void refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.newsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isInitialLoading()}
            fallback={
              <div class="space-y-5">
                <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
                <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
                <div class="h-52 animate-pulse rounded-3xl bg-black/8" />
              </div>
            }
          >
            <Show
              when={allItems().length > 0}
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
                <For each={allItems()}>
                  {(item, index) => (
                    <NewsListRow
                      item={item}
                      index={index()}
                      allItems={allItems()}
                      onOpenDetail={handleOpenDetail}
                    />
                  )}
                </For>
              </div>

              <div class="mt-10 flex flex-col items-center gap-4">
                <Show when={loadMoreError()}>
                  <p class="text-xs font-medium text-red-600">{t(COPY.newsPage.error)}</p>
                </Show>

                <Show
                  when={hasMore()}
                  fallback={
                    <p class="text-xs font-medium tracking-wide text-stone-500">
                      {t(COPY.newsPage.endOfList)}
                    </p>
                  }
                >
                  <div
                    ref={(el) => setSentinelEl(el)}
                    class="flex flex-col items-center gap-3 py-2"
                    data-testid="news-scroll-sentinel"
                  >
                    <Show when={loadingMore()}>
                      <span class="text-xs font-medium text-stone-600">
                        {t(COPY.newsPage.loadingMore)}
                      </span>
                    </Show>
                    <button
                      type="button"
                      disabled={loadingMore()}
                      onClick={() => void loadMore()}
                      class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loadingMore() ? t(COPY.newsPage.loadingMore) : t(COPY.newsPage.loadMore)}
                    </button>
                  </div>
                </Show>
              </div>
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

/** Infinite-scrolling archive page listing all non-deleted studio news (`novedades`) from MongoDB. */
export function DesktopNewsPage(props: DesktopNewsPageProps) {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={
        <div class="mx-auto max-w-5xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
          {t(COPY.newsPage.loadingInitial)}
        </div>
      }
    >
      <DesktopNewsPageContent {...props} />
    </Suspense>
  );
}
