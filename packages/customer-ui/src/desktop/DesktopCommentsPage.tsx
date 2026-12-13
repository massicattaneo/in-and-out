import type { PublicReview, ReviewsPage, SubmitReviewInput } from "@in-and-out/domain";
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
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { AuthModal } from "./AuthModal";
import { useAuth } from "./authStore";
import { formatHighlightDate } from "./highlightHelpers";
import { COPY, useLocale } from "./i18n";
import { ReviewComposerModal } from "./ReviewComposerModal";
import { SeoHead } from "./seo";
import {
  getBookingBasePath,
  getCommentsBasePath,
  getLocaleBasePath,
  REVIEW_SUBMITTED_EVENT,
} from "./treatmentHelpers";

export interface DesktopCommentsPageProps {
  initialReviewsPage?: ReviewsPage;
  fetchReviewsPage?: (params: { offset: number; limit: number }) => Promise<ReviewsPage>;
  submitReview?: (input: SubmitReviewInput) => Promise<PublicReview>;
  pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 12;

function renderStars(rate: number): string {
  const clamped = Math.max(0, Math.min(5, Math.round(rate)));
  return `${"★".repeat(clamped)}${"☆".repeat(5 - clamped)}`;
}

function ReviewCard(props: { review: PublicReview }) {
  const { locale, t } = useLocale();

  const langTag = () => {
    const raw = props.review.lang.trim().toLowerCase();
    return raw.startsWith("en")
      ? t(COPY.commentsPage.originalLangBadgeEn)
      : t(COPY.commentsPage.originalLangBadgeEs);
  };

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
            {props.review.name.trim().slice(0, 1) || "C"}
          </span>
          <span class="font-semibold text-[#111111]">{props.review.name}</span>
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

function DesktopCommentsPageContent(props: DesktopCommentsPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const pageSize = () => Math.max(1, props.pageSize ?? DEFAULT_PAGE_SIZE);

  const [reviewModalOpen, setReviewModalOpen] = createSignal(false);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const [localNewReviews, setLocalNewReviews] = createSignal<PublicReview[]>([]);

  const loadPage = async (offset: number): Promise<ReviewsPage> => {
    if (props.fetchReviewsPage) {
      return props.fetchReviewsPage({ offset, limit: pageSize() });
    }
    const client = platform().apiClient;
    if (!client) {
      return { items: [], total: 0, ratedCount: 0, averageRating: 5, nextOffset: null };
    }
    return client.reviews.list.query({ offset, limit: pageSize() });
  };

  const shouldFetchInitial = () => {
    if (props.initialReviewsPage !== undefined) return false;
    return Boolean(props.fetchReviewsPage ?? platform().apiClient);
  };

  const [initialResource, { refetch }] = createResource(shouldFetchInitial, () => loadPage(0));
  const [extraItems, setExtraItems] = createSignal<PublicReview[]>([]);
  const [overrideNextOffset, setOverrideNextOffset] = createSignal<number | null | undefined>(
    undefined,
  );
  const [overrideTotal, setOverrideTotal] = createSignal<number | undefined>(undefined);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [loadMoreError, setLoadMoreError] = createSignal(false);
  const [sentinelEl, setSentinelEl] = createSignal<HTMLDivElement | undefined>(undefined);

  const firstPage = (): ReviewsPage | undefined => {
    if (props.initialReviewsPage !== undefined) return props.initialReviewsPage;
    if (!shouldFetchInitial()) {
      return { items: [], total: 0, ratedCount: 0, averageRating: 5, nextOffset: null };
    }
    if (isServer) {
      return initialResource.error ? undefined : initialResource();
    }
    return initialResource.error ? undefined : initialResource.latest;
  };

  const allItems = createMemo<PublicReview[]>(() => {
    const base = firstPage()?.items ?? [];
    const seen = new Set<string>();
    const combined: PublicReview[] = [];
    for (const item of [...localNewReviews(), ...base, ...extraItems()]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined;
  });

  const handleLeaveCommentClick = () => {
    if (auth.authenticated()) {
      setReviewModalOpen(true);
      return;
    }
    setAuthModalOpen(true);
  };

  const totalCount = () => {
    const baseTotal = overrideTotal() ?? firstPage()?.total ?? 0;
    const baseIds = new Set([...(firstPage()?.items ?? []), ...extraItems()].map((r) => r.id));
    const addedCount = localNewReviews().filter((r) => !baseIds.has(r.id)).length;
    return Math.max(allItems().length, baseTotal + addedCount);
  };
  const ratedCount = () => firstPage()?.ratedCount ?? totalCount();
  const averageRating = () => firstPage()?.averageRating ?? 5;

  const nextOffset = (): number | null => {
    const override = overrideNextOffset();
    if (override !== undefined) return override;
    return firstPage()?.nextOffset ?? null;
  };

  const hasMore = () => nextOffset() !== null;
  const isInitialLoading = () => {
    if (props.initialReviewsPage !== undefined || !shouldFetchInitial()) {
      return false;
    }
    return initialResource.loading && initialResource.latest === undefined;
  };
  const hasInitialError = () =>
    props.initialReviewsPage === undefined &&
    shouldFetchInitial() &&
    Boolean(initialResource.error);

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    const handleReviewSubmitted = () => {
      setExtraItems([]);
      setOverrideNextOffset(undefined);
      setOverrideTotal(undefined);
      void refetch();
    };
    window.addEventListener(REVIEW_SUBMITTED_EVENT, handleReviewSubmitted);
    onCleanup(() => window.removeEventListener(REVIEW_SUBMITTED_EVENT, handleReviewSubmitted));
  });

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
        title={t(COPY.commentsPage.seoTitle)}
        description={t(COPY.commentsPage.seoDesc)}
        canonicalPath={getCommentsBasePath(locale())}
        alternates={{ es: "/es/comentarios", en: "/en/comments" }}
      />

      {/* Editorial Dark Hero */}
      <section class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#d3ff00]/12 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.commentsPage.breadcrumb)}</span>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div class="max-w-2xl">
              <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                {t(COPY.commentsPage.eyebrow)}
              </p>
              <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
                {t(COPY.commentsPage.title)}
              </h1>
              <p class="mt-3 text-sm leading-relaxed text-stone-300 md:text-base">
                {t(COPY.commentsPage.subtitle)}
              </p>
            </div>

            <div class="flex flex-col items-start gap-3 md:items-end">
              <Show when={totalCount() > 0}>
                <div class="shrink-0 rounded-2xl border border-white/15 bg-white/8 px-5 py-4 backdrop-blur-xs">
                  <div class="text-[11px] font-semibold tracking-wider text-stone-300 uppercase">
                    {t(COPY.commentsPage.averageLabel)}
                  </div>
                  <div class="mt-1 flex items-baseline gap-2">
                    <span class="font-display text-3xl font-bold text-[#d3ff00] tabular-nums">
                      {averageRating().toFixed(1)}
                    </span>
                    <span class="text-sm text-[#d3ff00]" aria-hidden="true">
                      ★★★★★
                    </span>
                    <span class="text-xs text-stone-300 tabular-nums">
                      · {totalCount()} {t(COPY.commentsPage.reviewsCountLabel)}
                    </span>
                  </div>
                  <Show when={ratedCount() > 0}>
                    <div class="mt-1 text-[11px] text-stone-400 tabular-nums">
                      {t(COPY.commentsPage.ratingSummaryPrefix)} {ratedCount()}{" "}
                      {t(COPY.commentsPage.ratingSummarySuffix)}
                    </div>
                  </Show>
                </div>
              </Show>

              <button
                type="button"
                onClick={handleLeaveCommentClick}
                class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#36671b]"
              >
                <span aria-hidden="true">★</span>
                <span>{t(COPY.commentsPage.leaveCommentCta)}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Reviews Grid */}
      <section class="mx-auto max-w-5xl px-2 sm:px-6 py-12 xl:px-8">
        <Show
          when={!hasInitialError()}
          fallback={
            <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
              <p class="text-sm font-medium text-red-700">{t(COPY.commentsPage.error)}</p>
              <button
                type="button"
                onClick={() => void refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.commentsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isInitialLoading()}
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
              when={allItems().length > 0}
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
                <For each={allItems()}>{(review) => <ReviewCard review={review} />}</For>
              </div>

              <Show when={hasMore()}>
                <div
                  ref={setSentinelEl}
                  data-testid="comments-scroll-sentinel"
                  class="mt-10 flex flex-col items-center gap-3"
                >
                  <Show when={loadMoreError()}>
                    <p class="text-xs font-medium text-red-600">{t(COPY.commentsPage.error)}</p>
                  </Show>
                  <button
                    type="button"
                    disabled={loadingMore()}
                    onClick={() => void loadMore()}
                    class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-black/15 bg-white px-6 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loadingMore()
                      ? t(COPY.commentsPage.loadingMore)
                      : t(COPY.commentsPage.loadMore)}
                  </button>
                </div>
              </Show>

              <Show when={!hasMore() && allItems().length > 0}>
                <p class="mt-10 text-center text-xs text-stone-500">
                  {t(COPY.commentsPage.endOfList)}
                </p>
              </Show>
            </Show>
          </Show>
        </Show>
      </section>

      <AuthModal
        open={authModalOpen()}
        onClose={() => setAuthModalOpen(false)}
        eyebrow={t(COPY.commentsPage.authModalEyebrow)}
        title={t(COPY.commentsPage.authModalTitle)}
        subtitle={t(COPY.commentsPage.authModalSubtitle)}
        onAuthenticated={() => {
          setAuthModalOpen(false);
          setReviewModalOpen(true);
        }}
      />

      <ReviewComposerModal
        open={reviewModalOpen()}
        onClose={() => setReviewModalOpen(false)}
        eyebrow={t(COPY.commentsPage.modalEyebrow)}
        title={t(COPY.commentsPage.modalTitle)}
        subtitle={t(COPY.commentsPage.modalSubtitle)}
        showViewCommentsLink={false}
        submitFeedback={props.submitReview}
        onSubmitted={(created) => {
          setLocalNewReviews((prev) => [created, ...prev]);
        }}
      />
    </>
  );
}

/** Public client comments & reviews page (`/es/comentarios` and `/en/comments`). */
export function DesktopCommentsPage(props: DesktopCommentsPageProps) {
  return (
    <Suspense
      fallback={
        <section class="mx-auto max-w-5xl px-2 sm:px-6 py-16 xl:px-8" aria-busy="true">
          <div class="h-44 animate-pulse rounded-3xl bg-stone-200" />
        </section>
      }
    >
      <DesktopCommentsPageContent {...props} />
    </Suspense>
  );
}
