import type {
  PendingAppointmentFeedback,
  PublicReview,
  SubmitReviewInput,
} from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { ReviewComposerForm } from "./reviewComposer/ReviewComposerForm";
import { ReviewComposerHeader } from "./reviewComposer/ReviewComposerHeader";
import { getCommentsBasePath, REVIEW_SUBMITTED_EVENT } from "./treatmentHelpers";

export interface ReviewComposerModalProps {
  open: boolean;
  onClose: () => void;
  /** Optional dismiss handler used when prompting after a completed appointment. */
  onSkip?: () => void;
  /** Optional completed appointment context shown in the dark header. */
  appointmentSummary?: PendingAppointmentFeedback | null;
  /** Optional booking ID when reviewing a specific completed appointment. */
  bookingId?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  /** When false, hides the "View comments" link on the success screen (e.g., already on comments page). */
  showViewCommentsLink?: boolean;
  submitFeedback?: (input: SubmitReviewInput) => Promise<PublicReview>;
  onSubmitted?: (review: PublicReview) => void;
}

async function dispatchReviewSubmission(params: {
  payload: SubmitReviewInput;
  submitFeedback?: (input: SubmitReviewInput) => Promise<PublicReview>;
  apiClient: ReturnType<ReturnType<typeof useCustomerPlatform>>["apiClient"];
}): Promise<PublicReview> {
  if (params.submitFeedback) {
    return params.submitFeedback(params.payload);
  }
  const submitMutate = params.apiClient?.reviews?.submit?.mutate;
  if (typeof submitMutate !== "function") {
    throw new Error("Reviews API unavailable");
  }
  return submitMutate(params.payload);
}

function ReviewComposerSuccessView(props: { showViewCommentsLink?: boolean; onClose: () => void }) {
  const { locale, t } = useLocale();

  return (
    <div class="space-y-5 text-center">
      <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#e6f4dd] text-xl font-bold text-[#36671b]">
        ✓
      </div>
      <div>
        <h3 class="text-lg font-semibold text-[#111111]">{t(COPY.feedbackModal.successTitle)}</h3>
        <p class="mt-1.5 text-sm text-stone-600">{t(COPY.feedbackModal.successBody)}</p>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Show when={props.showViewCommentsLink !== false}>
          <a
            href={getCommentsBasePath(locale())}
            onClick={() => props.onClose()}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
          >
            {t(COPY.feedbackModal.viewCommentsCta)} →
          </a>
        </Show>
        <button
          type="button"
          onClick={() => props.onClose()}
          class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
        >
          {t(COPY.feedbackModal.doneCta)}
        </button>
      </div>
    </div>
  );
}

/** Shared review composer modal supporting both post-appointment prompts and voluntary comments. */
export function ReviewComposerModal(props: ReviewComposerModalProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const [rating, setRating] = createSignal<number>(0);
  const [hoverRating, setHoverRating] = createSignal<number>(0);
  const [comment, setComment] = createSignal("");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);
  const [submitted, setSubmitted] = createSignal(false);

  const resetForm = () => {
    setRating(0);
    setHoverRating(0);
    setComment("");
    setErrorMsg(null);
    setSubmitted(false);
  };

  createEffect(() => {
    if (props.open) {
      resetForm();
    }
  });

  const handleDismissOrClose = () => {
    if (submitting()) return;
    if (!submitted() && props.onSkip) {
      props.onSkip();
      return;
    }
    props.onClose();
  };

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open && !submitting()) {
        handleDismissOrClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;

    const chosenRate = rating();
    if (chosenRate < 1 || chosenRate > 5) {
      setErrorMsg(t(COPY.feedbackModal.ratingRequired));
      return;
    }

    const cleanComment = comment().trim();
    if (cleanComment.length < 3) {
      setErrorMsg(t(COPY.feedbackModal.commentTooShort));
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    const payload: SubmitReviewInput = {
      ...(props.bookingId ? { bookingId: props.bookingId } : {}),
      rate: chosenRate,
      description: cleanComment,
      lang: locale(),
    };

    try {
      const createdReview = await dispatchReviewSubmission({
        payload,
        submitFeedback: props.submitFeedback,
        apiClient: platform().apiClient,
      });

      setSubmitted(true);
      props.onSubmitted?.(createdReview);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(REVIEW_SUBMITTED_EVENT));
      }
    } catch {
      setErrorMsg(t(COPY.feedbackModal.submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-composer-title"
      >
        <button
          type="button"
          aria-label={t(COPY.feedbackModal.closeLabel)}
          onClick={handleDismissOrClose}
          class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
        />

        <div class="animate-fade-up relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
          <ReviewComposerHeader
            eyebrow={props.eyebrow}
            title={props.title}
            subtitle={props.subtitle}
            appointmentSummary={props.appointmentSummary}
            onClose={handleDismissOrClose}
          />

          <div class="overflow-y-auto p-6 sm:p-8">
            <Show
              when={!submitted()}
              fallback={
                <ReviewComposerSuccessView
                  showViewCommentsLink={props.showViewCommentsLink}
                  onClose={() => props.onClose()}
                />
              }
            >
              <ReviewComposerForm
                rating={rating()}
                hoverRating={hoverRating()}
                comment={comment()}
                errorMsg={errorMsg()}
                submitting={submitting()}
                authorName={auth.user()?.name?.trim().split(/\s+/)[0] || undefined}
                hasSkipAction={Boolean(props.onSkip)}
                onHoverRatingChange={setHoverRating}
                onSelectRating={(star) => {
                  setRating(star);
                  setErrorMsg(null);
                }}
                onCommentInput={(value) => {
                  setComment(value);
                  setErrorMsg(null);
                }}
                onDismissOrClose={handleDismissOrClose}
                onSubmit={(event) => void handleSubmit(event)}
              />
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
}
