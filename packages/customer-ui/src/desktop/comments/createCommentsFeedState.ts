import type { PublicReview, ReviewsPage } from "@in-and-out/domain";
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  onCleanup,
  onMount,
  type Accessor,
  type Resource,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { REVIEW_SUBMITTED_EVENT } from "../treatmentHelpers";

const DEFAULT_PAGE_SIZE = 12;

const EMPTY_REVIEWS_PAGE: ReviewsPage = {
  items: [],
  total: 0,
  ratedCount: 0,
  averageRating: 5,
  nextOffset: null,
};

export interface CommentsFeedSourceProps {
  initialReviewsPage?: ReviewsPage;
  fetchReviewsPage?: (params: { offset: number; limit: number }) => Promise<ReviewsPage>;
  pageSize?: number;
}

function deduplicateReviews(groups: readonly (readonly PublicReview[])[]): PublicReview[] {
  const seen = new Set<string>();
  const combined: PublicReview[] = [];
  for (const group of groups) {
    for (const item of group) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
  }
  return combined;
}

function resolveFirstPage(params: {
  initialReviewsPage: ReviewsPage | undefined;
  shouldFetchInitial: boolean;
  initialResource: Resource<ReviewsPage>;
}): ReviewsPage | undefined {
  if (params.initialReviewsPage !== undefined) return params.initialReviewsPage;
  if (!params.shouldFetchInitial) return EMPTY_REVIEWS_PAGE;
  if (params.initialResource.error) return undefined;
  return isServer ? params.initialResource() : params.initialResource.latest;
}

function createCommentsMetrics(params: {
  firstPage: Accessor<ReviewsPage | undefined>;
  localNewReviews: Accessor<PublicReview[]>;
  extraItems: Accessor<PublicReview[]>;
  overrideNextOffset: Accessor<number | null | undefined>;
  overrideTotal: Accessor<number | undefined>;
}) {
  const allItems = createMemo<PublicReview[]>(() =>
    deduplicateReviews([
      params.localNewReviews(),
      params.firstPage()?.items ?? [],
      params.extraItems(),
    ]),
  );

  const totalCount = () => {
    const baseTotal = params.overrideTotal() ?? params.firstPage()?.total ?? 0;
    const baseIds = new Set(
      [...(params.firstPage()?.items ?? []), ...params.extraItems()].map((r) => r.id),
    );
    const addedCount = params.localNewReviews().filter((r) => !baseIds.has(r.id)).length;
    return Math.max(allItems().length, baseTotal + addedCount);
  };

  const ratedCount = () => params.firstPage()?.ratedCount ?? totalCount();
  const averageRating = () => params.firstPage()?.averageRating ?? 5;

  const nextOffset = (): number | null => {
    const override = params.overrideNextOffset();
    if (override !== undefined) return override;
    return params.firstPage()?.nextOffset ?? null;
  };

  const hasMore = () => nextOffset() !== null;

  return { allItems, totalCount, ratedCount, averageRating, nextOffset, hasMore };
}

function createCommentsPaginationState(params: {
  firstPage: Accessor<ReviewsPage | undefined>;
  localNewReviews: Accessor<PublicReview[]>;
  loadPage: (offset: number) => Promise<ReviewsPage>;
}) {
  const [extraItems, setExtraItems] = createSignal<PublicReview[]>([]);
  const [overrideNextOffset, setOverrideNextOffset] = createSignal<number | null | undefined>(
    undefined,
  );
  const [overrideTotal, setOverrideTotal] = createSignal<number | undefined>(undefined);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [loadMoreError, setLoadMoreError] = createSignal(false);

  const metrics = createCommentsMetrics({
    firstPage: params.firstPage,
    localNewReviews: params.localNewReviews,
    extraItems,
    overrideNextOffset,
    overrideTotal,
  });

  const loadMore = async () => {
    const offset = metrics.nextOffset();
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

  const resetExtraPages = () => {
    setExtraItems([]);
    setOverrideNextOffset(undefined);
    setOverrideTotal(undefined);
  };

  return { ...metrics, loadingMore, loadMoreError, loadMore, resetExtraPages };
}

function attachCommentsEffects(params: {
  sentinelEl: Accessor<HTMLDivElement | undefined>;
  nextOffset: Accessor<number | null>;
  loadingMore: Accessor<boolean>;
  onLoadMore: () => Promise<void>;
  onReviewSubmitted: () => void;
}) {
  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    window.addEventListener(REVIEW_SUBMITTED_EVENT, params.onReviewSubmitted);
    onCleanup(() => window.removeEventListener(REVIEW_SUBMITTED_EVENT, params.onReviewSubmitted));
  });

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

export function createCommentsFeedState(props: CommentsFeedSourceProps) {
  const platform = useCustomerPlatform();
  const pageSize = () => Math.max(1, props.pageSize ?? DEFAULT_PAGE_SIZE);

  const [localNewReviews, setLocalNewReviews] = createSignal<PublicReview[]>([]);
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | undefined>(undefined);

  const loadPage = async (offset: number): Promise<ReviewsPage> => {
    if (props.fetchReviewsPage) {
      return props.fetchReviewsPage({ offset, limit: pageSize() });
    }
    const client = platform().apiClient;
    if (!client) return EMPTY_REVIEWS_PAGE;
    return client.reviews.list.query({ offset, limit: pageSize() });
  };

  const shouldFetchInitial = () =>
    props.initialReviewsPage === undefined &&
    Boolean(props.fetchReviewsPage ?? platform().apiClient);

  const [initialResource, { refetch }] = createResource(shouldFetchInitial, () => loadPage(0));

  const firstPage = () =>
    resolveFirstPage({
      initialReviewsPage: props.initialReviewsPage,
      shouldFetchInitial: shouldFetchInitial(),
      initialResource,
    });

  const pagination = createCommentsPaginationState({ firstPage, localNewReviews, loadPage });

  const isInitialLoading = () =>
    props.initialReviewsPage === undefined &&
    shouldFetchInitial() &&
    initialResource.loading &&
    initialResource.latest === undefined;

  const hasInitialError = () =>
    props.initialReviewsPage === undefined &&
    shouldFetchInitial() &&
    Boolean(initialResource.error);

  attachCommentsEffects({
    sentinelEl,
    nextOffset: pagination.nextOffset,
    loadingMore: pagination.loadingMore,
    onLoadMore: pagination.loadMore,
    onReviewSubmitted: () => {
      pagination.resetExtraPages();
      void refetch();
    },
  });

  return {
    ...pagination,
    isInitialLoading,
    hasInitialError,
    setSentinelEl,
    refetch: () => void refetch(),
    prependReview: (created: PublicReview) => setLocalNewReviews((prev) => [created, ...prev]),
  };
}
