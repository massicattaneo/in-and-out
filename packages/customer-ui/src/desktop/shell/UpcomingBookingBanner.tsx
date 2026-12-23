import { Show } from "solid-js";
import { useAuth } from "../authStore";
import { COPY, useLocale, type Locale } from "../i18n";
import { getAccountBasePath } from "../treatmentHelpers";

function formatReminderTime(
  startMs: number,
  locale: Locale,
  todayLabel: string,
  tomorrowLabel: string,
): string {
  try {
    const timeZone = "Europe/Madrid";
    const intlLocale = locale === "en" ? "en-GB" : "es-ES";
    const dayFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const nowMs = Date.now();
    const bookingDay = dayFmt.format(new Date(startMs));
    const todayDay = dayFmt.format(new Date(nowMs));
    const tomorrowDay = dayFmt.format(new Date(nowMs + 24 * 60 * 60 * 1000));
    const timeLabel = new Intl.DateTimeFormat(intlLocale, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(startMs));

    let dayLabel: string;
    if (bookingDay === todayDay) {
      dayLabel = todayLabel;
    } else if (bookingDay === tomorrowDay) {
      dayLabel = tomorrowLabel;
    } else {
      dayLabel = new Intl.DateTimeFormat(intlLocale, {
        timeZone,
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(new Date(startMs));
    }

    return `${dayLabel} · ${timeLabel}`;
  } catch {
    return "";
  }
}

export function UpcomingBookingBanner() {
  const { locale, t } = useLocale();
  const auth = useAuth();

  return (
    <Show when={auth.nextBooking()}>
      {(booking) => (
        <div
          role="status"
          aria-live="polite"
          class="border-b border-[#56ab29]/20 bg-[#e6f4dd] text-[#234510]"
        >
          <div class="mx-auto flex max-w-[1440px] items-center justify-center gap-2 px-2 py-1 text-xs leading-tight sm:px-6">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" aria-hidden="true" />
            <p class="truncate">
              <span class="font-semibold">{t(COPY.account.upcomingReminderPrefix)}</span>{" "}
              <span>
                {formatReminderTime(
                  booking().start,
                  locale(),
                  t(COPY.account.upcomingReminderToday),
                  t(COPY.account.upcomingReminderTomorrow),
                )}
              </span>
              <Show when={booking().summary}>
                {(summary) => (
                  <>
                    {" "}
                    · <span class="font-medium">{summary()}</span>
                  </>
                )}
              </Show>
              <Show when={booking().centerLabel}>
                {(center) => <span class="hidden sm:inline"> ({center()})</span>}
              </Show>
            </p>
            <a
              href={getAccountBasePath(locale())}
              class="shrink-0 font-semibold text-[#2d5816] underline decoration-[#56ab29]/50 underline-offset-2 transition-colors hover:text-[#111111]"
            >
              {t(COPY.account.upcomingReminderAction)} →
            </a>
          </div>
        </div>
      )}
    </Show>
  );
}
