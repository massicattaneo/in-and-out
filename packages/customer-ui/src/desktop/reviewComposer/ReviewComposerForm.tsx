import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";

export interface ReviewComposerFormProps {
  rating: number;
  hoverRating: number;
  comment: string;
  errorMsg: string | null;
  submitting: boolean;
  authorName?: string;
  hasSkipAction: boolean;
  onHoverRatingChange: (star: number) => void;
  onSelectRating: (star: number) => void;
  onCommentInput: (value: string) => void;
  onDismissOrClose: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

/** Star rating selector, comment textarea, validation alert, and submission controls. */
export function ReviewComposerForm(props: ReviewComposerFormProps) {
  const { t } = useLocale();

  const activeStarValue = () => props.hoverRating || props.rating;
  const ratingDescription = () => {
    const val = activeStarValue();
    if (val < 1 || val > 5) return t(COPY.feedbackModal.ratingHint);
    return t(COPY.feedbackModal.ratingLabels[val as 1 | 2 | 3 | 4 | 5]);
  };

  return (
    <form onSubmit={(event) => props.onSubmit(event)} class="space-y-5">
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
          onMouseLeave={() => props.onHoverRatingChange(0)}
        >
          <For each={[1, 2, 3, 4, 5]}>
            {(star) => {
              const filled = () => activeStarValue() >= star;
              return (
                <button
                  type="button"
                  aria-label={`${star} / 5`}
                  aria-pressed={props.rating === star}
                  onMouseEnter={() => props.onHoverRatingChange(star)}
                  onClick={() => props.onSelectRating(star)}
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
          value={props.comment}
          onInput={(e) => props.onCommentInput(e.currentTarget.value)}
          placeholder={t(COPY.feedbackModal.commentPlaceholder)}
          class="mt-2 w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={props.authorName}>
          {(name) => (
            <p class="mt-1.5 text-[11px] text-stone-500">
              {t(COPY.feedbackModal.publishAsPrefix)}{" "}
              <strong class="font-semibold text-[#111111]">{name()}</strong>
            </p>
          )}
        </Show>
      </div>

      <Show when={props.errorMsg}>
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
          disabled={props.submitting}
          onClick={() => props.onDismissOrClose()}
          class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {props.hasSkipAction ? t(COPY.feedbackModal.skipCta) : t(COPY.feedbackModal.cancelCta)}
        </button>
        <button
          type="submit"
          disabled={props.submitting}
          class="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {props.submitting ? t(COPY.feedbackModal.submittingCta) : t(COPY.feedbackModal.submitCta)}
        </button>
      </div>
    </form>
  );
}
