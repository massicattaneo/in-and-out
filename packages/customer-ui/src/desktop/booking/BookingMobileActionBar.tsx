import type { BookingSlot, PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getLocalizedTreatmentTitle } from "../treatmentHelpers";

export interface MobileSelectedRecapBarProps {
  visible: boolean;
  treatments: PublicTreatment[];
  estimatedDurationMinutes: number;
  finalTotalEur: number;
  onEditStep1: () => void;
}

export function MobileSelectedRecapBar(props: MobileSelectedRecapBarProps) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.visible}>
      <div class="flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] px-4 py-3 lg:hidden">
        <div class="min-w-0">
          <div class="truncate text-xs font-bold text-[#111111]">
            {props.treatments.map((tr) => getLocalizedTreatmentTitle(tr, locale())).join(" + ")}
          </div>
          <div class="mt-0.5 text-[11px] font-medium text-[#36671b] tabular-nums">
            {props.estimatedDurationMinutes} {t(COPY.categories.durationMin)} ·{" "}
            {formatEuroPrice(props.finalTotalEur)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => props.onEditStep1()}
          class="shrink-0 cursor-pointer rounded-full border border-[#56ab29]/40 bg-white px-3 py-1 text-xs font-semibold text-[#36671b] transition-colors hover:bg-[#56ab29] hover:text-white"
        >
          ← {locale() === "en" ? "Edit" : "Cambiar"}
        </button>
      </div>
    </Show>
  );
}

export interface BookingMobileActionBarProps {
  visible: boolean;
  mobileStep: 1 | 2;
  selectedCount: number;
  activeCenter: PublicCenter | null;
  selectedSlot: BookingSlot | null;
  estimatedDurationMinutes: number;
  discountEur: number;
  finalTotalEur: number;
  canProceedToBook: boolean;
  submittingBooking: boolean;
  authenticated: boolean;
  onGoToStep2: () => void;
  onPrimaryAction: () => void;
}

function formatServicesCountLabel(count: number, isEnglish: boolean): string {
  if (count === 1) return isEnglish ? "service" : "servicio";
  return isEnglish ? "services" : "servicios";
}

export function BookingMobileActionBar(props: BookingMobileActionBarProps) {
  const { locale, t } = useLocale();
  const primaryLabel = () => {
    if (props.submittingBooking) return t(COPY.booking.confirmingBooking);
    return props.authenticated ? t(COPY.booking.confirmBookingCta) : t(COPY.booking.continueToBook);
  };

  return (
    <Show when={props.visible}>
      <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 transform-gpu border-t border-black/10 bg-white/96 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden [[data-keyboard-open]_&]:hidden">
        <div class="mx-auto flex max-w-lg items-center justify-between gap-3">
          <Show
            when={props.mobileStep === 1}
            fallback={
              <>
                <div class="min-w-0">
                  <div class="truncate text-xs font-bold text-[#111111]">
                    {props.activeCenter ? getCenterDisplayName(props.activeCenter) : ""}
                    <Show when={props.selectedSlot}>
                      {(slot) => (
                        <span class="text-[#36671b] tabular-nums"> · {slot().timeLabel}</span>
                      )}
                    </Show>
                  </div>
                  <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                    {props.selectedSlot
                      ? `${formatEuroPrice(props.finalTotalEur)} · ${props.estimatedDurationMinutes} ${t(COPY.categories.durationMin)}`
                      : t(COPY.booking.ctaHintSelectSlot)}
                  </div>
                </div>
                <Button
                  variant="brand"
                  disabled={!props.canProceedToBook || props.submittingBooking}
                  onClick={() => props.onPrimaryAction()}
                  class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                >
                  {primaryLabel()}
                </Button>
              </>
            }
          >
            <div class="min-w-0">
              <div class="text-xs font-bold text-[#111111] tabular-nums">
                {props.selectedCount}{" "}
                {formatServicesCountLabel(props.selectedCount, locale() === "en")} ·{" "}
                {formatEuroPrice(props.finalTotalEur)}
              </div>
              <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                {props.estimatedDurationMinutes} {t(COPY.categories.durationMin)}
                <Show when={props.discountEur > 0}>
                  <span class="ml-1 font-semibold text-[#36671b]">
                    (-{formatEuroPrice(props.discountEur)})
                  </span>
                </Show>
              </div>
            </div>
            <Button
              variant="brand"
              onClick={() => props.onGoToStep2()}
              class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {locale() === "en" ? "Choose time →" : "Elegir horario →"}
            </Button>
          </Show>
        </div>
      </div>
    </Show>
  );
}
