import type { NewsPage, PublicNews } from "@in-and-out/domain";
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  onCleanup,
  onMount,
  untrack,
  type Accessor,
  type Resource,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import {
  useHomeHighlights,
  type CachedNewsArchiveState,
  type HomeHighlightsContextValue,
} from "../homeHighlightsStore";

const DEFAULT_PAGE_SIZE = 12;

const EMPTY_NEWS_PAGE: NewsPage = {
  items: [],
  total: 0,
  nextOffset: null,
};

export interface NewsArchiveSourceProps {
  initialNewsPage?: NewsPage;
  fetchNewsPage?: (params: { offset: number; limit: number }) => Promise<NewsPage>;
  pageSize?: number;
}

function deduplicateNewsItems(
  base: readonly PublicNews[],
  extra: readonly PublicNews[],
): PublicNews[] {
  const seen = new Set<string>();
  const combined: PublicNews[] = [];
  for (const item of [...base, ...extra]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    combined.push(item);
  }
  return combined;
}

function readUsableCachedArchive(params: {
  props: NewsArchiveSourceProps;
  pageSize: Accessor<number>;
  highlightsStore: HomeHighlightsContextValue;
}): CachedNewsArchiveState | null {
  const snapshot = untrack(() => ({
    pageSize: params.pageSize(),
    archive:
      !isServer && params.props.initialNewsPage === undefined
        ? params.highlightsStore.newsArchive()
        : null,
  }));
  const cached = snapshot.archive;
  if (cached === null || cached.items.length === 0 || cached.pageSize !== snapshot.pageSize) {
    return null;
  }
  return cached;
}

function resolveFirstNewsPage(params: {
  initialNewsPage: NewsPage | undefined;
  cachedArchive: CachedNewsArchiveState | null;
  shouldFetchInitial: boolean;
  initialResource: Resource<NewsPage>;
}): NewsPage | undefined {
  if (params.initialNewsPage !== undefined) return params.initialNewsPage;
  if (params.cachedArchive !== null) {
    return {
      items: params.cachedArchive.items,
      total: params.cachedArchive.total,
      nextOffset: params.cachedArchive.nextOffset,
    };
  }
  if (!params.shouldFetchInitial) return EMPTY_NEWS_PAGE;
  if (params.initialResource.error) return undefined;
  return isServer ? params.initialResource() : params.initialResource.latest;
}

function isArchiveCacheUnchanged(
  existing: CachedNewsArchiveState | null,
  next: { itemCount: number; total: number; nextOffset: number | null; pageSize: number },
): boolean {
  if (!existing) return false;
  return (
    existing.items.length === next.itemCount &&
    existing.total === next.total &&
    existing.nextOffset === next.nextOffset &&
    existing.pageSize === next.pageSize
  );
}

function restoreScrollPosition(targetY: number): void {
  const restore = () => {
    window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
  };
  restore();
  window.requestAnimationFrame(restore);
  window.setTimeout(restore, 0);
}

function createNewsScrollTracker(highlightsStore: HomeHighlightsContextValue) {
  let lastScrollY = !isServer && typeof window !== "undefined" ? window.scrollY : 0;
  let navigatingToDetail = false;

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    const archive = highlightsStore.newsArchive();
    if (archive?.shouldRestoreScroll) {
      const targetY = archive.scrollY;
      highlightsStore.clearNewsScrollRestore();
      if (targetY > 0) {
        lastScrollY = targetY;
        restoreScrollPosition(targetY);
      }
    }

    const handleScroll = () => {
      lastScrollY = window.scrollY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    onCleanup(() => {
      window.removeEventListener("scroll", handleScroll);
      if (navigatingToDetail) return;
      const current = highlightsStore.newsArchive();
      if (current) {
        highlightsStore.setNewsArchive({ ...current, scrollY: lastScrollY });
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

  return {
    getLastScrollY: () => lastScrollY,
    handleOpenDetail,
  };
}

function attachNewsArchiveCacheSync(params: {
  props: NewsArchiveSourceProps;
  highlightsStore: HomeHighlightsContextValue;
  allItems: Accessor<PublicNews[]>;
  totalCount: Accessor<number>;
  nextOffset: Accessor<number | null>;
  pageSize: Accessor<number>;
  isInitialLoading: Accessor<boolean>;
  getLastScrollY: () => number;
}) {
  createEffect(() => {
    if (isServer || params.props.initialNewsPage !== undefined) return;
    const items = params.allItems();
    const total = params.totalCount();
    const next = params.nextOffset();
    const limit = params.pageSize();
    if (items.length === 0 && params.isInitialLoading()) return;

    const existing = untrack(() => params.highlightsStore.newsArchive());
    if (
      isArchiveCacheUnchanged(existing, {
        itemCount: items.length,
        total,
        nextOffset: next,
        pageSize: limit,
      })
    ) {
      return;
    }

    params.highlightsStore.setNewsArchive({
      items,
      total,
      nextOffset: next,
      pageSize: limit,
      scrollY: existing?.scrollY ?? params.getLastScrollY(),
      shouldRestoreScroll: existing?.shouldRestoreScroll ?? false,
    });
  });
}

function attachNewsInfiniteScroll(params: {
  sentinelEl: Accessor<HTMLDivElement | undefined>;
  nextOffset: Accessor<number | null>;
  loadingMore: Accessor<boolean>;
  onLoadMore: () => Promise<void>;
}) {
  createEffect(() => {
    if (isServer) return;
    const target = params.sentinelEl();
    const offset = params.nextOffset();
    if (
      !target ||
      offset === null ||
      params.loadingMore() ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void params.onLoadMore();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(target);
    onCleanup(() => observer.disconnect());
  });
}

function createNewsPaginationState(params: {
  cachedArchive: CachedNewsArchiveState | null;
  firstPage: Accessor<NewsPage | undefined>;
  loadPage: (offset: number) => Promise<NewsPage>;
}) {
  const [extraItems, setExtraItems] = createSignal<PublicNews[]>(
    params.cachedArchive ? params.cachedArchive.items : [],
  );
  const [overrideNextOffset, setOverrideNextOffset] = createSignal<number | null | undefined>(
    params.cachedArchive ? params.cachedArchive.nextOffset : undefined,
  );
  const [overrideTotal, setOverrideTotal] = createSignal<number | undefined>(
    params.cachedArchive ? params.cachedArchive.total : undefined,
  );
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [loadMoreError, setLoadMoreError] = createSignal(false);

  const allItems = createMemo<PublicNews[]>(() =>
    deduplicateNewsItems(params.firstPage()?.items ?? [], extraItems()),
  );
  const totalCount = () => overrideTotal() ?? params.firstPage()?.total ?? allItems().length;
  const nextOffset = (): number | null => {
    const override = overrideNextOffset();
    if (override !== undefined) return override;
    return params.firstPage()?.nextOffset ?? null;
  };
  const hasMore = () => nextOffset() !== null;

  const loadMore = async () => {
    const offset = nextOffset();
    if (offset === null || loadingMore()) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const nextPage = await params.loadPage(offset);
      setExtraItems((prev) => [...prev, ...nextPage.items]);
      setOverrideNextOffset(nextPage.nextOffset);
      setOverrideTotal(nextPage.total);
    } catch {
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  return { allItems, totalCount, nextOffset, hasMore, loadingMore, loadMoreError, loadMore };
}

function createInitialNewsPageSource(params: {
  props: NewsArchiveSourceProps;
  pageSize: Accessor<number>;
  cachedArchive: CachedNewsArchiveState | null;
}) {
  const platform = useCustomerPlatform();

  const loadPage = async (offset: number): Promise<NewsPage> => {
    if (params.props.fetchNewsPage) {
      return params.props.fetchNewsPage({ offset, limit: params.pageSize() });
    }
    const client = platform().apiClient;
    if (!client) return EMPTY_NEWS_PAGE;
    return client.news.list.query({ offset, limit: params.pageSize() });
  };

  const shouldFetchInitial = () => {
    if (params.props.initialNewsPage !== undefined || params.cachedArchive !== null) return false;
    return Boolean(params.props.fetchNewsPage ?? platform().apiClient);
  };

  const [initialResource, { refetch }] = createResource(shouldFetchInitial, () => loadPage(0));

  const firstPage = () =>
    resolveFirstNewsPage({
      initialNewsPage: params.props.initialNewsPage,
      cachedArchive: params.cachedArchive,
      shouldFetchInitial: shouldFetchInitial(),
      initialResource,
    });

  const isInitialLoading = () => {
    if (
      params.props.initialNewsPage !== undefined ||
      params.cachedArchive !== null ||
      !shouldFetchInitial()
    ) {
      return false;
    }
    return initialResource.loading && initialResource.latest === undefined;
  };

  const hasInitialError = () =>
    params.props.initialNewsPage === undefined &&
    params.cachedArchive === null &&
    shouldFetchInitial() &&
    Boolean(initialResource.error);

  return { loadPage, firstPage, isInitialLoading, hasInitialError, refetch: () => void refetch() };
}

export function createNewsArchiveState(props: NewsArchiveSourceProps) {
  const highlightsStore = useHomeHighlights();
  const pageSize = () => Math.max(1, props.pageSize ?? DEFAULT_PAGE_SIZE);
  const cachedArchive = readUsableCachedArchive({ props, pageSize, highlightsStore });
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | undefined>(undefined);

  const initialSource = createInitialNewsPageSource({ props, pageSize, cachedArchive });
  const pagination = createNewsPaginationState({
    cachedArchive,
    firstPage: initialSource.firstPage,
    loadPage: initialSource.loadPage,
  });
  const scrollTracker = createNewsScrollTracker(highlightsStore);

  attachNewsArchiveCacheSync({
    props,
    highlightsStore,
    allItems: pagination.allItems,
    totalCount: pagination.totalCount,
    nextOffset: pagination.nextOffset,
    pageSize,
    isInitialLoading: initialSource.isInitialLoading,
    getLastScrollY: scrollTracker.getLastScrollY,
  });

  attachNewsInfiniteScroll({
    sentinelEl,
    nextOffset: pagination.nextOffset,
    loadingMore: pagination.loadingMore,
    onLoadMore: pagination.loadMore,
  });

  return {
    ...pagination,
    isInitialLoading: initialSource.isInitialLoading,
    hasInitialError: initialSource.hasInitialError,
    setSentinelEl,
    handleOpenDetail: scrollTracker.handleOpenDetail,
    refetch: initialSource.refetch,
  };
}
