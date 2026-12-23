import type { BookingAvailabilityResponse, PublicCenter } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, useLocale } from "../i18n";
import { formatDateChipParts, scrollElementBy } from "./bookingSchedule";

export interface StudioDateStepProps {
  mobileStep: 1 | 2;
  hasSelectedTreatments: boolean;
  centers: PublicCenter[];
  activeCenterId: string | null;
  availability: BookingAvailabilityResponse | null;
  availabilityLoading: boolean;
  todayStr: string;
  tomorrowStr: string;
  workingDates: string[];
  selectedDate: string;
  onSelectCenter: (centerId: string) => void;
  onSelectDate: (date: string) => void;
}

function StudioSelectorGrid(props: {
  centers: PublicCenter[];
  activeCenterId: string | null;
  availability: BookingAvailabilityResponse | null;
  availabilityLoading: boolean;
  onSelectCenter: (centerId: string) => void;
}) {
  const { t } = useLocale();

  return (
    <div class="mt-5">
      <p class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
        {t(COPY.booking.studioSubheading)}
      </p>
      <div class="mt-2 grid grid-cols-3 gap-2 sm:gap-3">
        <For each={props.centers}>
          {(center) => {
            const avail = () => props.availability?.centers.find((c) => c.centerId === center.id);
            const slotCount = () => avail()?.slots.length ?? null;
            const isClosed = () => avail()?.closed ?? false;
            const hasAvailability = () => Boolean(props.availability);
            const isDisabled = () =>
              !props.availabilityLoading && hasAvailability() && (isClosed() || slotCount() === 0);
            const isSelected = () => props.activeCenterId === center.id;
            const badgeText = () => {
              if (isClosed()) return t(COPY.booking.centerClosed);
              if (slotCount() === 0) return t(COPY.booking.centerFull);
              const unit =
                slotCount() === 1 ? t(COPY.booking.slotSingle) : t(COPY.booking.slotsCount);
              return `${slotCount()} ${unit}`;
            };

            return (
              <button
                type="button"
                disabled={isDisabled()}
                onClick={() => props.onSelectCenter(center.id)}
                aria-pressed={isSelected()}
                class={`flex cursor-pointer flex-col justify-between rounded-2xl border p-2.5 text-center transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:p-4 sm:text-left ${
                  isSelected()
                    ? "border-[#56ab29] bg-[#f5f9f2] ring-1 ring-[#56ab29]"
                    : "border-black/10 bg-white hover:border-black/30"
                }`}
              >
                <div>
                  <div class="flex flex-col items-center justify-between gap-1 sm:flex-row sm:gap-2">
                    <span class="truncate text-xs font-bold text-[#111111] sm:text-sm">
                      {getCenterDisplayName(center)}
                    </span>
                    <Show when={hasAvailability()}>
                      <span
                        class={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums transition-opacity ${
                          props.availabilityLoading ? "opacity-50" : ""
                        } ${
                          isClosed() || slotCount() === 0
                            ? "bg-stone-200 text-stone-600"
                            : "bg-[#d3edc4] text-[#36671b]"
                        }`}
                      >
                        {badgeText()}
                      </span>
                    </Show>
                  </div>
                  <p class="mt-1 hidden text-xs text-[#7d7d7d] sm:block">{center.address}</p>
                </div>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function DateChipStrip(props: {
  todayStr: string;
  tomorrowStr: string;
  workingDates: string[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const { locale, t } = useLocale();
  let dateStripRef: HTMLDivElement | undefined;

  return (
    <div class="mt-6 border-t border-stone-100 pt-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(COPY.booking.dateSubheading)}
        </p>

        <div class="flex items-center gap-2">
          <label class="inline-flex items-center gap-2 rounded-xl border border-black/10 bg-[#fafafa] px-3 py-1.5 text-xs font-semibold text-[#111111]">
            <span>{t(COPY.booking.pickDateLabel)}</span>
            <input
              type="date"
              min={props.todayStr}
              value={props.selectedDate}
              onChange={(e) => {
                if (e.currentTarget.value) {
                  props.onSelectDate(e.currentTarget.value);
                }
              }}
              class="cursor-pointer bg-transparent text-xs font-semibold text-[#36671b] focus:outline-none"
            />
          </label>
          <div class="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scrollElementBy(dateStripRef, -260)}
              aria-label="Scroll dates left"
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-xs text-[#555555] transition-colors hover:border-stone-400 hover:text-[#111111]"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollElementBy(dateStripRef, 260)}
              aria-label="Scroll dates right"
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-xs text-[#555555] transition-colors hover:border-stone-400 hover:text-[#111111]"
            >
              ›
            </button>
          </div>
        </div>
      </div>

      <div
        ref={dateStripRef}
        class="mt-3 flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
      >
        <For each={props.workingDates}>
          {(dateStr) => {
            const parts = () =>
              formatDateChipParts(dateStr, locale(), props.todayStr, props.tomorrowStr);
            const active = () => props.selectedDate === dateStr;
            return (
              <button
                type="button"
                onClick={() => props.onSelectDate(dateStr)}
                aria-pressed={active()}
                class={`flex min-w-[78px] shrink-0 cursor-pointer flex-col items-center rounded-2xl border px-3 py-2.5 text-center transition-all ${
                  active()
                    ? "border-[#111111] bg-[#111111] text-white shadow-sm"
                    : "border-black/10 bg-[#fafafa] text-[#111111] hover:border-[#56ab29] hover:bg-white"
                }`}
              >
                <span
                  class={`text-[10px] font-semibold uppercase ${
                    active() ? "text-[#d3ff00]" : "text-[#7d7d7d]"
                  }`}
                >
                  {parts().badge ? t(parts().badge!) : parts().weekday}
                </span>
                <span class="font-display mt-0.5 text-xl font-bold tabular-nums">
                  {parts().dayNumber}
                </span>
                <span
                  class={`text-[11px] capitalize ${active() ? "text-stone-300" : "text-[#7d7d7d]"}`}
                >
                  {parts().month}
                </span>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

export function StudioDateStep(props: StudioDateStepProps) {
  const { t } = useLocale();

  return (
    <div
      id="booking-step-2"
      class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white shadow-xs transition-opacity ${
        props.mobileStep === 2 ? "block" : "hidden lg:block"
      } ${props.hasSelectedTreatments ? "p-4 sm:p-6 md:p-7" : "p-4 opacity-80 sm:p-5 md:px-7"}`}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-3">
          <span
            class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              props.hasSelectedTreatments
                ? "bg-[#111111] text-[#d3ff00]"
                : "bg-stone-200 text-stone-600"
            }`}
          >
            2
          </span>
          <div>
            <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
              {t(COPY.booking.step2Title)}
            </h2>
            <p class="text-xs text-[#7d7d7d]">
              {props.hasSelectedTreatments
                ? t(COPY.booking.step2Subtitle)
                : t(COPY.booking.step2WaitingHint)}
            </p>
          </div>
        </div>
      </div>

      <Show when={props.hasSelectedTreatments}>
        <StudioSelectorGrid
          centers={props.centers}
          activeCenterId={props.activeCenterId}
          availability={props.availability}
          availabilityLoading={props.availabilityLoading}
          onSelectCenter={(centerId) => props.onSelectCenter(centerId)}
        />
        <DateChipStrip
          todayStr={props.todayStr}
          tomorrowStr={props.tomorrowStr}
          workingDates={props.workingDates}
          selectedDate={props.selectedDate}
          onSelectDate={(date) => props.onSelectDate(date)}
        />
      </Show>
    </div>
  );
}
