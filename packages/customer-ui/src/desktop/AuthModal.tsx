import { InOutLogo } from "@in-and-out/ui";
import { onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { AuthCard, type AuthTabMode } from "./AuthCard";
import { COPY, useLocale } from "./i18n";

export interface AuthModalSummary {
  treatmentsLabel: string;
  centerLabel: string;
  dateTimeLabel: string;
  priceLabel?: string;
}

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
  initialMode?: AuthTabMode;
  redirectTarget?: string;
  summary?: AuthModalSummary | null;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
}

/** Branded authentication modal reusing the editorial DesktopAuthPage look and flows inside booking. */
export function AuthModal(props: AuthModalProps) {
  const { t } = useLocale();

  onMount(() => {
    if (isServer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open) {
        props.onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={props.title ?? t(COPY.booking.modalTitle)}
      >
        <button
          type="button"
          aria-label={t(COPY.booking.closeModal)}
          onClick={() => props.onClose()}
          class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
        />

        <div class="animate-fade-up relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
          {/* Editorial dark header matching DesktopAuthPage (compact on mobile) */}
          <div class="relative shrink-0 overflow-hidden bg-[#111111] px-4 py-3.5 text-[#eeeeee] sm:px-8 sm:py-6">
            <div
              class="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-[#56ab29]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              class="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#feaeff]/18 blur-3xl"
              aria-hidden="true"
            />

            <div class="relative flex items-start justify-between gap-3 sm:gap-4">
              <div class="min-w-0">
                <div class="hidden sm:block">
                  <InOutLogo tone="light" size="sm" />
                </div>
                <p class="text-[10px] font-semibold tracking-[0.2em] text-[#d3ff00] uppercase sm:mt-4 sm:text-[11px]">
                  {props.eyebrow ?? t(COPY.booking.modalEyebrow)}
                </p>
                <h2 class="mt-0.5 text-lg font-semibold tracking-tight text-white sm:mt-1.5 sm:text-2xl">
                  {props.title ?? t(COPY.booking.modalTitle)}
                </h2>
                <p class="mt-0.5 line-clamp-2 text-xs leading-snug text-stone-300 sm:mt-1 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
                  {props.subtitle ?? t(COPY.booking.modalSubtitle)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => props.onClose()}
                aria-label={t(COPY.booking.closeModal)}
                class="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/8 text-stone-300 transition-colors hover:bg-white/15 hover:text-white sm:h-9 sm:w-9"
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

            <Show when={props.summary}>
              {(summary) => (
                <div class="relative mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#56ab29]/35 bg-[#56ab29]/12 px-3 py-2 text-xs sm:mt-4 sm:gap-3 sm:px-4 sm:py-3">
                  <div class="min-w-0">
                    <div class="truncate font-semibold text-white">{summary().treatmentsLabel}</div>
                    <div class="mt-0.5 text-stone-300">
                      {summary().centerLabel} · {summary().dateTimeLabel}
                    </div>
                  </div>
                  <Show when={summary().priceLabel}>
                    {(price) => (
                      <span class="shrink-0 rounded-full bg-[#d3ff00] px-2.5 py-1 text-xs font-bold text-[#111111] tabular-nums">
                        {price()}
                      </span>
                    )}
                  </Show>
                </div>
              )}
            </Show>
          </div>

          {/* Scrollable white AuthCard body */}
          <div class="overflow-y-auto p-4 sm:p-8">
            <AuthCard
              idPrefix="booking-auth"
              initialMode={props.initialMode}
              redirectTarget={props.redirectTarget}
              showAlreadySignedIn={false}
              onAuthenticated={() => {
                props.onAuthenticated?.();
                props.onClose();
              }}
            />
          </div>
        </div>
      </div>
    </Show>
  );
}
