import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { getAccountBasePath } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import type { CreatedBookingResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatReadableDate } from "./aiBookingSchedule";

export interface AiBookingConfirmedViewProps {
  confirmed: CreatedBookingResponse;
  date: string;
  locale: Locale;
  onNavigate: (href: string) => void;
}

export function AiBookingConfirmedView(props: AiBookingConfirmedViewProps) {
  const isEn = () => props.locale === "en";

  return (
    <div class="p-4 sm:p-5">
      <div class="flex items-start gap-3">
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e4f3dc] text-[#2d6912]">
          <svg
            class="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
        <div class="min-w-0 flex-1">
          <span class="text-[11px] font-bold tracking-wider text-[#2d6912] uppercase">
            {isEn() ? "Appointment confirmed" : "Cita confirmada"}
          </span>
          <h3 class="mt-0.5 text-base font-semibold text-[#142010]">{props.confirmed.summary}</h3>
          <p class="mt-1 text-xs text-[#283823]">
            {formatReadableDate(props.date, props.locale)} · {props.confirmed.timeLabel} –{" "}
            {props.confirmed.endTimeLabel} ({props.confirmed.durationMinutes} min)
          </p>
          <p class="mt-0.5 text-xs text-[#4a6142]">
            {props.confirmed.centerLabel}
            {props.confirmed.centerAddress ? ` · ${props.confirmed.centerAddress}` : ""}
          </p>
          <Show when={props.confirmed.workerName}>
            {(worker) => (
              <p class="mt-0.5 text-xs text-[#4a6142]">
                {isEn() ? "Specialist" : "Especialista"}: {worker()}
              </p>
            )}
          </Show>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1c2e16]/10 pt-3">
        <span class="text-xs text-[#4a6142]">
          {isEn()
            ? "We have sent a confirmation email."
            : "Te hemos enviado un email de confirmación."}
        </span>
        <button
          type="button"
          onClick={() => props.onNavigate(getAccountBasePath(props.locale))}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
        >
          {isEn() ? "View in My Account →" : "Ver en Mi Cuenta →"}
        </button>
      </div>
    </div>
  );
}
