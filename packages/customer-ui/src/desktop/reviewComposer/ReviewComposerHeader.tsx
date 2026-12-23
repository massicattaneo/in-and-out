import type { PendingAppointmentFeedback } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale, type Locale } from "../i18n";

export interface ReviewComposerHeaderProps {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  appointmentSummary?: PendingAppointmentFeedback | null;
  onClose: () => void;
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

/** Dark editorial header and optional completed-appointment context banner for ReviewComposerModal. */
export function ReviewComposerHeader(props: ReviewComposerHeaderProps) {
  const { locale, t } = useLocale();

  return (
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
          onClick={() => props.onClose()}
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
  );
}
