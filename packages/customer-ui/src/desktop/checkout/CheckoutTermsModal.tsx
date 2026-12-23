import { Button } from "@in-and-out/ui";
import { onCleanup, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import { TermsAndConditionsContent } from "../DesktopTermsPage";
import { COPY, useLocale } from "../i18n";

export interface CheckoutTermsModalProps {
  onClose: () => void;
  onAccept: () => void;
}

export function CheckoutTermsModal(props: CheckoutTermsModalProps) {
  const { t } = useLocale();

  onMount(() => {
    if (isServer || typeof document === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        props.onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-terms-modal-title"
    >
      <button
        type="button"
        aria-label={t(COPY.checkout.termsModalClose)}
        onClick={() => props.onClose()}
        class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
      />

      <div class="relative z-10 flex max-h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
        <div class="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-5">
          <div>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
              {t(COPY.terms.eyebrow)}
            </span>
            <h2
              id="checkout-terms-modal-title"
              class="font-display mt-1.5 text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl"
            >
              {t(COPY.terms.title)}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t(COPY.checkout.termsModalClose)}
            onClick={() => props.onClose()}
            class="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7d7d7d] transition-colors hover:bg-[#eeeeee] hover:text-[#111111]"
          >
            <svg
              class="h-5 w-5"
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

        <div class="flex-1 overflow-y-auto px-6 py-5">
          <TermsAndConditionsContent compact />
        </div>

        <div class="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 bg-[#fafaf9] px-6 py-4">
          <Button variant="ghost" onClick={() => props.onClose()}>
            {t(COPY.checkout.termsModalClose)}
          </Button>
          <Button variant="brand" onClick={() => props.onAccept()}>
            {t(COPY.checkout.termsModalAccept)}
          </Button>
        </div>
      </div>
    </div>
  );
}
