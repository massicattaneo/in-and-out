import type { CustomerBookingSummary } from "@in-and-out/domain";
import { For, Show, type Accessor } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getBookingBasePath } from "../treatmentHelpers";
import { formatDateTime, getBookingDurationMinutes } from "./accountFormatting";

export interface BookingListPanelProps {
  bookings: Accessor<CustomerBookingSummary[]>;
  loading: Accessor<boolean>;
  allowCancel: boolean;
  emptyText: string;
  showBookCta?: boolean;
  cancelSuccess?: Accessor<boolean>;
  onRequestCancel?: (booking: CustomerBookingSummary) => void;
}

export function BookingListPanel(props: BookingListPanelProps) {
  const { locale, t } = useLocale();

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-3 shadow-xs sm:p-6">
      <Show when={props.allowCancel && props.cancelSuccess?.()}>
        <div class="mb-4 rounded-xl border border-[#82be63] bg-[#d3edc4]/40 px-4 py-3 text-sm text-[#2d5816]">
          {t(COPY.account.cancelSuccessNotice)}
        </div>
      </Show>
      <Show
        when={!props.loading()}
        fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.account.loadingOverview)}</p>}
      >
        <Show
          when={props.bookings().length > 0}
          fallback={
            <div class="py-8 text-center">
              <p class="text-sm text-[#7d7d7d]">{props.emptyText}</p>
              <Show when={props.showBookCta}>
                <a
                  href={getBookingBasePath(locale())}
                  class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
                >
                  {t(COPY.account.bookNowCta)}
                </a>
              </Show>
            </div>
          }
        >
          <div class="space-y-3">
            <For each={props.bookings()}>
              {(booking) => (
                <div class="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center">
                  <div>
                    <div class="text-sm font-semibold text-[#111111]">
                      {booking.summary || booking.treatments.join(", ")}
                    </div>
                    <div class="mt-1 text-xs text-[#7d7d7d]">
                      {formatDateTime(booking.start, locale())} ·{" "}
                      {getBookingDurationMinutes(booking)} min
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <Show when={booking.centerLabel}>
                      {(center) => (
                        <span class="rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
                          {center()}
                        </span>
                      )}
                    </Show>
                    <Show when={props.allowCancel}>
                      <Show
                        when={booking.source !== "admin"}
                        fallback={
                          <span class="text-[11px] font-medium text-[#7d7d7d]">
                            {t(COPY.account.cancelAdminOnlyHint)}
                          </span>
                        }
                      >
                        <button
                          type="button"
                          onClick={() => props.onRequestCancel?.(booking)}
                          class="cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-[#7d7d7d] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          {t(COPY.account.cancelBookingButton)}
                        </button>
                      </Show>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
