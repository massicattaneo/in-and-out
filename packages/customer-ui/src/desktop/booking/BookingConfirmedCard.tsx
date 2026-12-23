import type { CreatedBookingResponse } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getAccountBasePath } from "../treatmentHelpers";

export interface BookingConfirmedCardProps {
  confirmed: CreatedBookingResponse;
  userEmail: string | undefined;
  dateFullLabel: string;
  onBookAnother: () => void;
}

export function BookingConfirmedCard(props: BookingConfirmedCardProps) {
  const { locale, t } = useLocale();

  return (
    <div
      id="booking-confirmed"
      class="mx-auto max-w-2xl scroll-mt-24 rounded-3xl border border-black/8 bg-white p-8 text-center shadow-lg md:p-10"
    >
      <div class="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#d3edc4] text-2xl font-bold text-[#36671b]">
        ✓
      </div>
      <h2 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
        {t(COPY.booking.confirmedTitle)}
      </h2>
      <Show when={props.userEmail}>
        {(email) => (
          <p class="mt-2 text-sm text-[#555555]">
            {t(COPY.booking.confirmedSubtitle)} <strong>{email()}</strong>
          </p>
        )}
      </Show>

      <div class="mt-7 rounded-2xl border border-stone-200 bg-[#fafafa] p-5 text-left text-sm">
        <div class="font-semibold text-[#111111]">{props.confirmed.summary}</div>
        <dl class="mt-4 space-y-2 border-t border-stone-200 pt-3 text-xs">
          <div class="flex items-center justify-between gap-4">
            <dt class="text-[#7d7d7d]">{t(COPY.booking.centerLabel)}</dt>
            <dd class="text-right font-semibold text-[#111111]">
              {props.confirmed.centerLabel} · {props.confirmed.centerAddress}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4">
            <dt class="text-[#7d7d7d]">{t(COPY.booking.dateLabel)}</dt>
            <dd class="text-right font-semibold text-[#111111] capitalize">
              {props.dateFullLabel}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4">
            <dt class="text-[#7d7d7d]">{t(COPY.booking.timeLabel)}</dt>
            <dd class="text-right font-semibold text-[#111111] tabular-nums">
              {props.confirmed.timeLabel} – {props.confirmed.endTimeLabel} (
              {props.confirmed.durationMinutes} {t(COPY.categories.durationMin)})
            </dd>
          </div>
        </dl>
      </div>

      <div class="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <a
          href={getAccountBasePath(locale())}
          class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
        >
          {t(COPY.booking.viewMyBookings)}
        </a>
        <Button variant="outline" onClick={() => props.onBookAnother()}>
          {t(COPY.booking.bookAnother)}
        </Button>
      </div>
    </div>
  );
}
