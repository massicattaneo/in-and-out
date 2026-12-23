import type { PublicReview, ReviewsPage, SubmitReviewInput } from "@in-and-out/domain";
import { createSignal, Suspense } from "solid-js";
import { AuthModal } from "./AuthModal";
import { useAuth } from "./authStore";
import { CommentsFeedSection } from "./comments/CommentsFeedSection";
import { CommentsHeroSection } from "./comments/CommentsHeroSection";
import { createCommentsFeedState } from "./comments/createCommentsFeedState";
import { COPY, useLocale } from "./i18n";
import { ReviewComposerModal } from "./ReviewComposerModal";
import { SeoHead } from "./seo";
import { getCommentsBasePath } from "./treatmentHelpers";

export interface DesktopCommentsPageProps {
  initialReviewsPage?: ReviewsPage;
  fetchReviewsPage?: (params: { offset: number; limit: number }) => Promise<ReviewsPage>;
  submitReview?: (input: SubmitReviewInput) => Promise<PublicReview>;
  pageSize?: number;
}

function DesktopCommentsPageContent(props: DesktopCommentsPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const comments = createCommentsFeedState(props);

  const [reviewModalOpen, setReviewModalOpen] = createSignal(false);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);

  const handleLeaveCommentClick = () => {
    if (auth.authenticated()) {
      setReviewModalOpen(true);
      return;
    }
    setAuthModalOpen(true);
  };

  return (
    <>
      <SeoHead
        title={t(COPY.commentsPage.seoTitle)}
        description={t(COPY.commentsPage.seoDesc)}
        canonicalPath={getCommentsBasePath(locale())}
        alternates={{ es: "/es/comentarios", en: "/en/comments" }}
      />

      <CommentsHeroSection
        totalCount={comments.totalCount()}
        ratedCount={comments.ratedCount()}
        averageRating={comments.averageRating()}
        onLeaveCommentClick={handleLeaveCommentClick}
      />

      <CommentsFeedSection
        items={comments.allItems()}
        hasInitialError={comments.hasInitialError()}
        isInitialLoading={comments.isInitialLoading()}
        hasMore={comments.hasMore()}
        loadingMore={comments.loadingMore()}
        loadMoreError={comments.loadMoreError()}
        onRetry={comments.refetch}
        onLoadMore={() => void comments.loadMore()}
        onSentinelMount={comments.setSentinelEl}
      />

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
        onSubmitted={comments.prependReview}
      />
    </>
  );
}

/** Public client comments & reviews page (`/es/comentarios` and `/en/comments`). */
export function DesktopCommentsPage(props: DesktopCommentsPageProps) {
  return (
    <Suspense
      fallback={
        <section class="mx-auto max-w-5xl px-2 py-16 sm:px-6 xl:px-8" aria-busy="true">
          <div class="h-44 animate-pulse rounded-3xl bg-stone-200" />
        </section>
      }
    >
      <DesktopCommentsPageContent {...props} />
    </Suspense>
  );
}
