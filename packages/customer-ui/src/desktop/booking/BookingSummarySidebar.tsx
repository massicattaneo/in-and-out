import type {
  AuthMeResponse,
  BookingSlot,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { For, Show, Suspense } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getLocalizedTreatmentTitle } from "../treatmentHelpers";

type AuthenticatedUser = NonNullable<AuthMeResponse["user"]>;

export interface BookingSummarySidebarProps {
  selectedOnlineTreatments: PublicTreatment[];
  activeCenter: PublicCenter | null;
  dateFullLabel: string;
  selectedSlot: BookingSlot | null;
  estimatedDurationMinutes: number;
  discountEur: number;
  finalTotalEur: number;
  authenticated: boolean;
  user: AuthenticatedUser | null;
  bookingError: string | null;
  canProceedToBook: boolean;
  submittingBooking: boolean;
  onRemoveTreatment: (id: string) => void;
  onPrimaryAction: () => void;
}

function SummaryTreatmentsList(props: {
  treatments: PublicTreatment[];
  onRemoveTreatment: (id: string) => void;
}) {
  const { locale, t } = useLocale();

  return (
    <Show
      when={props.treatments.length > 0}
      fallback={
        <p class="mt-3 text-sm leading-relaxed text-[#7d7d7d]">{t(COPY.booking.summaryEmpty)}</p>
      }
    >
      <ul class="mt-4 divide-y divide-stone-100">
        <For each={props.treatments}>
          {(tr) => (
            <li class="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div class="min-w-0">
                <div class="font-semibold text-[#111111]">
                  {getLocalizedTreatmentTitle(tr, locale())}
                </div>
                <div class="text-xs text-[#7d7d7d]">
                  {tr.averageDuration} {t(COPY.categories.durationMin)}
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="font-semibold text-[#111111] tabular-nums">
                  {formatEuroPrice(tr.promoPrice ?? tr.price)}
                </span>
                <button
                  type="button"
                  onClick={() => props.onRemoveTreatment(tr.id)}
                  aria-label={`${t(COPY.cart.remove)} ${getLocalizedTreatmentTitle(tr, locale())}`}
                  class="cursor-pointer rounded-lg px-1.5 py-0.5 text-xs text-[#7d7d7d] hover:bg-[#eeeeee] hover:text-[#111111]"
                >
                  ×
                </button>
              </div>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
}

function SummaryActionFooter(props: {
  authenticated: boolean;
  user: AuthenticatedUser | null;
  bookingError: string | null;
  canProceedToBook: boolean;
  submittingBooking: boolean;
  hasSelectedTreatments: boolean;
  onPrimaryAction: () => void;
}) {
  const { t } = useLocale();
  const primaryLabel = () => {
    if (props.submittingBooking) return t(COPY.booking.confirmingBooking);
    return props.authenticated ? t(COPY.booking.confirmBookingCta) : t(COPY.booking.continueToBook);
  };

  return (
    <>
      <Suspense>
        <Show when={props.authenticated && props.user}>
          {(user) => (
            <div class="mt-5 rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold">✓ {t(COPY.booking.signedInReadyBadge)}</span>
              </div>
              <p class="mt-1">
                {t(COPY.booking.bookingAsLabel)}{" "}
                <strong>
                  {user().name} {user().surname ?? ""}
                </strong>{" "}
                ({user().email})
              </p>
            </div>
          )}
        </Show>
      </Suspense>

      <Show when={props.bookingError}>
        {(err) => (
          <div
            role="alert"
            class="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            {err()}
          </div>
        )}
      </Show>

      <div class="mt-6">
        <Suspense
          fallback={
            <Button
              variant="brand"
              disabled={!props.canProceedToBook || props.submittingBooking}
              onClick={() => props.onPrimaryAction()}
              class="w-full py-3.5 text-sm font-semibold"
            >
              {t(COPY.booking.continueToBook)}
            </Button>
          }
        >
          <Button
            variant="brand"
            disabled={!props.canProceedToBook || props.submittingBooking}
            onClick={() => props.onPrimaryAction()}
            class="w-full py-3.5 text-sm font-semibold"
          >
            {primaryLabel()}
          </Button>
        </Suspense>
        <Show when={!props.canProceedToBook}>
          <p class="mt-2.5 text-center text-xs text-[#7d7d7d]">
            {props.hasSelectedTreatments
              ? t(COPY.booking.ctaHintSelectSlot)
              : t(COPY.booking.ctaHintSelectTreatment)}
          </p>
        </Show>
      </div>
    </>
  );
}

export function BookingSummarySidebar(props: BookingSummarySidebarProps) {
  const { t } = useLocale();

  return (
    <aside
      id="booking-summary"
      class="hidden scroll-mt-24 lg:sticky lg:top-24 lg:col-span-5 lg:block xl:col-span-4"
    >
      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-md md:p-7">
        <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
          {t(COPY.booking.summaryTitle)}
        </h2>

        <SummaryTreatmentsList
          treatments={props.selectedOnlineTreatments}
          onRemoveTreatment={(id) => props.onRemoveTreatment(id)}
        />

        <dl class="mt-5 space-y-2.5 border-t border-stone-200 pt-4 text-xs">
          <div class="flex items-center justify-between gap-4">
            <dt class="text-[#7d7d7d]">{t(COPY.booking.centerLabel)}</dt>
            <dd class="text-right font-semibold text-[#111111]">
              {props.activeCenter
                ? getCenterDisplayName(props.activeCenter)
                : t(COPY.booking.notSelected)}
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
              {props.selectedSlot
                ? `${props.selectedSlot.timeLabel} – ${props.selectedSlot.endTimeLabel}`
                : t(COPY.booking.notSelected)}
            </dd>
          </div>
          <Show when={props.estimatedDurationMinutes > 0}>
            <div class="flex items-center justify-between gap-4">
              <dt class="text-[#7d7d7d]">{t(COPY.booking.durationLabel)}</dt>
              <dd class="font-semibold text-[#111111] tabular-nums">
                {props.estimatedDurationMinutes} {t(COPY.categories.durationMin)}
              </dd>
            </div>
          </Show>
        </dl>

        <Show when={props.selectedOnlineTreatments.length > 0}>
          <div class="mt-5 border-t border-stone-200 pt-4">
            <Show when={props.discountEur > 0}>
              <div class="mb-2 flex items-center justify-between text-xs text-[#36671b]">
                <span>{t(COPY.cart.packDiscount)}</span>
                <span class="font-semibold tabular-nums">
                  -{formatEuroPrice(props.discountEur)}
                </span>
              </div>
            </Show>
            <div class="flex items-baseline justify-between">
              <span class="text-sm font-semibold text-[#111111]">
                {t(COPY.booking.estimatedTotal)}
              </span>
              <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
                {formatEuroPrice(props.finalTotalEur)}
              </span>
            </div>
            <p class="mt-1 text-[11px] text-[#7d7d7d]">{t(COPY.booking.payAtStudioNote)}</p>
          </div>
        </Show>

        <SummaryActionFooter
          authenticated={props.authenticated}
          user={props.user}
          bookingError={props.bookingError}
          canProceedToBook={props.canProceedToBook}
          submittingBooking={props.submittingBooking}
          hasSelectedTreatments={props.selectedOnlineTreatments.length > 0}
          onPrimaryAction={() => props.onPrimaryAction()}
        />
      </div>
    </aside>
  );
}
