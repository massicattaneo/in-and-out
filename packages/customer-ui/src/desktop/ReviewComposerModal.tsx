import type {
  PendingAppointmentFeedback,
  PublicReview,
  SubmitReviewInput,
} from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { COPY, useLocale, type Locale } from "./i18n";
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

function formatAppointmentDate(startMs: number, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      timeZone: "Europe/Madrid",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(startMs));
  } catch {
    return "";
  }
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
      let createdReview: PublicReview;
      if (props.submitFeedback) {
        createdReview = await props.submitFeedback(payload);
      } else {
        const submitMutate = platform().apiClient?.reviews?.submit?.mutate;
        if (typeof submitMutate !== "function") {
          throw new Error("Reviews API unavailable");
        }
        createdReview = await submitMutate(payload);
      }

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

  const activeStarValue = () => hoverRating() || rating();
  const ratingDescription = () => {
    const val = activeStarValue();
    if (val < 1 || val > 5) return t(COPY.feedbackModal.ratingHint);
    return t(COPY.feedbackModal.ratingLabels[val as 1 | 2 | 3 | 4 | 5]);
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
          {/* Editorial Dark Header */}
          <div class="relative shrink-0 overflow-hidden bg-[#111111] px-6 py-6 text-[#eeeeee] sm:px-8">
            <div
              class="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-[#56ab29]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              class="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#feaeff]/18 blur-3xl"
              aria-hidden="true"
            />

            <div class="relative flex items-start justify-between gap-4">
              <div>
                <InOutLogo tone="light" size="sm" />
                <p class="mt-4 text-[11px] font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                  {props.eyebrow ?? t(COPY.feedbackModal.eyebrow)}
                </p>
                <h2
                  id="review-composer-title"
                  class="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl"
                >
                  {props.title ?? t(COPY.feedbackModal.title)}
                </h2>
                <p class="mt-1 text-xs leading-relaxed text-stone-300 sm:text-sm">
                  {props.subtitle ?? t(COPY.feedbackModal.subtitle)}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDismissOrClose}
                aria-label={t(COPY.feedbackModal.closeLabel)}
                class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/8 text-stone-300 transition-colors hover:bg-white/15 hover:text-white"
              >
                <svg
                  class="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <Show when={props.appointmentSummary}>
              {(item) => (
                <div class="relative mt-4 rounded-2xl border border-[#56ab29]/35 bg-[#56ab29]/12 px-4 py-3 text-xs">
                  <div class="font-semibold text-white">{item().summary}</div>
                  <div class="mt-0.5 text-stone-300">
                    {formatAppointmentDate(item().start, locale())}
                    <Show when={item().centerLabel}>{(center) => ` · ${center()}`}</Show>
                    <Show when={item().workerName}>{(worker) => ` · ${worker()}`}</Show>
                  </div>
                </div>
              )}
            </Show>
          </div>

          {/* Body */}
          <div class="overflow-y-auto p-6 sm:p-8">
            <Show
              when={!submitted()}
              fallback={
                <div class="space-y-5 text-center">
                  <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#e6f4dd] text-xl font-bold text-[#36671b]">
                    ✓
                  </div>
                  <div>
                    <h3 class="text-lg font-semibold text-[#111111]">
                      {t(COPY.feedbackModal.successTitle)}
                    </h3>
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
              }
            >
              <form onSubmit={handleSubmit} class="space-y-5">
                {/* Star Rating */}
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold tracking-wider text-[#111111] uppercase">
                      {t(COPY.feedbackModal.ratingLabel)}
                    </span>
                    <span class="text-xs font-medium text-[#36671b]">{ratingDescription()}</span>
                  </div>

                  <div
                    class="mt-2.5 flex items-center gap-2"
                    role="group"
                    aria-label={t(COPY.feedbackModal.ratingLabel)}
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    <For each={[1, 2, 3, 4, 5]}>
                      {(star) => {
                        const filled = () => activeStarValue() >= star;
                        return (
                          <button
                            type="button"
                            aria-label={`${star} / 5`}
                            aria-pressed={rating() === star}
                            onMouseEnter={() => setHoverRating(star)}
                            onClick={() => {
                              setRating(star);
                              setErrorMsg(null);
                            }}
                            class={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border text-xl transition-all ${
                              filled()
                                ? "border-[#56ab29] bg-[#e6f4dd] text-[#36671b] shadow-2xs"
                                : "border-stone-200 bg-stone-50 text-stone-300 hover:border-stone-300 hover:text-stone-500"
                            }`}
                          >
                            ★
                          </button>
                        );
                      }}
                    </For>
                  </div>
                </div>

                {/* Comment Textarea */}
                <div>
                  <label
                    for="review-composer-comment"
                    class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
                  >
                    {t(COPY.feedbackModal.commentLabel)}
                  </label>
                  <textarea
                    id="review-composer-comment"
                    rows={4}
                    value={comment()}
                    onInput={(e) => {
                      setComment(e.currentTarget.value);
                      setErrorMsg(null);
                    }}
                    placeholder={t(COPY.feedbackModal.commentPlaceholder)}
                    class="mt-2 w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
                  />
                  <Show when={auth.user()?.name}>
                    {(name) => (
                      <p class="mt-1.5 text-[11px] text-stone-500">
                        {t(COPY.feedbackModal.publishAsPrefix)}{" "}
                        <strong class="font-semibold text-[#111111]">{name()}</strong>
                      </p>
                    )}
                  </Show>
                </div>

                <Show when={errorMsg()}>
                  {(err) => (
                    <div
                      role="alert"
                      class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                    >
                      {err()}
                    </div>
                  )}
                </Show>

                <div class="flex flex-wrap items-center justify-end gap-3 border-t border-black/8 pt-4">
                  <button
                    type="button"
                    disabled={submitting()}
                    onClick={handleDismissOrClose}
                    class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {props.onSkip ? t(COPY.feedbackModal.skipCta) : t(COPY.feedbackModal.cancelCta)}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting()}
                    class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting()
                      ? t(COPY.feedbackModal.submittingCta)
                      : t(COPY.feedbackModal.submitCta)}
                  </button>
                </div>
              </form>
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
}
