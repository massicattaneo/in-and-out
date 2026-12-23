import type { BookingAvailabilityResponse, BookingSlot, PublicCenter } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { COPY, useLocale, type LocalizedText } from "../i18n";

type CenterAvailability = BookingAvailabilityResponse["centers"][number];

export interface TimeSlotStepProps {
  mobileStep: 1 | 2;
  hasSelectedTreatments: boolean;
  availability: BookingAvailabilityResponse | null;
  availabilityLoading: boolean;
  availabilityError: boolean;
  activeCenterAvailability: CenterAvailability | null;
  morningSlots: BookingSlot[];
  afternoonSlots: BookingSlot[];
  selectedSlot: BookingSlot | null;
  allCentersClosed: boolean;
  otherAvailableCenter: PublicCenter | null;
  onSelectSlot: (slot: BookingSlot) => void;
  onSelectCenter: (centerId: string) => void;
  onSelectNextDay: () => void;
  onRetryAvailability: () => void;
}

const SKELETON_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

function EmptySlotsFallback(props: {
  allCentersClosed: boolean;
  otherAvailableCenter: PublicCenter | null;
  onSelectCenter: (centerId: string) => void;
  onSelectNextDay: () => void;
}) {
  const { t } = useLocale();

  return (
    <div class="rounded-2xl border border-stone-200 bg-[#fafafa] p-6 text-center">
      <p class="text-sm font-medium text-[#111111]">
        {props.allCentersClosed ? t(COPY.booking.closedAllCenters) : t(COPY.booking.noSlotsDay)}
      </p>
      <div class="mt-4 flex flex-wrap justify-center gap-2">
        <Show when={props.otherAvailableCenter}>
          {(other) => (
            <button
              type="button"
              onClick={() => props.onSelectCenter(other().id)}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#36671b]"
            >
              {t(COPY.booking.tryOtherCenter)}: {getCenterDisplayName(other())}
            </button>
          )}
        </Show>
        <button
          type="button"
          onClick={() => props.onSelectNextDay()}
          class="cursor-pointer rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-[#eeeeee]"
        >
          {t(COPY.booking.tryNextDay)} →
        </button>
      </div>
    </div>
  );
}

function TimeSlotPeriodGroup(props: {
  heading: LocalizedText;
  slots: BookingSlot[];
  selectedSlotStart: number | null;
  onSelectSlot: (slot: BookingSlot) => void;
}) {
  const { t } = useLocale();

  return (
    <Show when={props.slots.length > 0}>
      <div>
        <h3 class="text-xs font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(props.heading)}
        </h3>
        <div class="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
          <For each={props.slots}>
            {(slot) => {
              const active = () => props.selectedSlotStart === slot.start;
              return (
                <button
                  type="button"
                  onClick={() => props.onSelectSlot(slot)}
                  aria-pressed={active()}
                  class={`cursor-pointer rounded-xl border py-2.5 text-center text-sm font-semibold tabular-nums transition-all ${
                    active()
                      ? "border-[#56ab29] bg-[#56ab29] text-white shadow-sm"
                      : "border-black/10 bg-[#fafafa] text-[#111111] hover:border-[#56ab29] hover:bg-[#f5f9f2]"
                  }`}
                >
                  {slot.timeLabel}
                </button>
              );
            }}
          </For>
        </div>
      </div>
    </Show>
  );
}

function TimeSlotBody(props: {
  availability: BookingAvailabilityResponse | null;
  availabilityLoading: boolean;
  availabilityError: boolean;
  activeCenterAvailability: CenterAvailability | null;
  morningSlots: BookingSlot[];
  afternoonSlots: BookingSlot[];
  selectedSlot: BookingSlot | null;
  allCentersClosed: boolean;
  otherAvailableCenter: PublicCenter | null;
  onSelectSlot: (slot: BookingSlot) => void;
  onSelectCenter: (centerId: string) => void;
  onSelectNextDay: () => void;
  onRetryAvailability: () => void;
}) {
  const { t } = useLocale();

  return (
    <div class="mt-5">
      <Show
        when={!(props.availabilityLoading && !props.availability)}
        fallback={
          <div class="space-y-3 py-2">
            <p class="text-xs font-medium text-[#7d7d7d]">{t(COPY.booking.loadingSlots)}</p>
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
              <For each={SKELETON_SLOTS}>
                {() => <div class="h-10 animate-pulse rounded-xl bg-stone-200" />}
              </For>
            </div>
          </div>
        }
      >
        <Show
          when={!props.availabilityError}
          fallback={
            <div class="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
              <p class="text-sm text-rose-800">{t(COPY.categories.error)}</p>
              <button
                type="button"
                onClick={() => props.onRetryAvailability()}
                class="mt-3 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.categories.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={props.availability?.bookingOnlineEnabled !== false}
            fallback={
              <div class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                <p class="font-semibold">{t(COPY.booking.bookingDisabledTitle)}</p>
                <p class="mt-1 text-xs text-amber-800">{t(COPY.booking.bookingDisabledBody)}</p>
              </div>
            }
          >
            <div
              class={`transition-opacity duration-200 ${
                props.availabilityLoading ? "pointer-events-none opacity-45" : "opacity-100"
              }`}
            >
              <Show
                when={(props.activeCenterAvailability?.slots.length ?? 0) > 0}
                fallback={
                  <EmptySlotsFallback
                    allCentersClosed={props.allCentersClosed}
                    otherAvailableCenter={props.otherAvailableCenter}
                    onSelectCenter={(centerId) => props.onSelectCenter(centerId)}
                    onSelectNextDay={() => props.onSelectNextDay()}
                  />
                }
              >
                <div class="space-y-5">
                  <TimeSlotPeriodGroup
                    heading={COPY.booking.morningHeading}
                    slots={props.morningSlots}
                    selectedSlotStart={props.selectedSlot?.start ?? null}
                    onSelectSlot={(slot) => props.onSelectSlot(slot)}
                  />
                  <TimeSlotPeriodGroup
                    heading={COPY.booking.afternoonHeading}
                    slots={props.afternoonSlots}
                    selectedSlotStart={props.selectedSlot?.start ?? null}
                    onSelectSlot={(slot) => props.onSelectSlot(slot)}
                  />
                </div>
              </Show>
            </div>
          </Show>
        </Show>
      </Show>
    </div>
  );
}

export function TimeSlotStep(props: TimeSlotStepProps) {
  const { t } = useLocale();

  return (
    <div
      id="booking-step-3"
      class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white shadow-xs transition-opacity ${
        props.mobileStep === 2 ? "block" : "hidden lg:block"
      } ${props.hasSelectedTreatments ? "p-4 sm:p-6 md:p-7" : "p-4 opacity-80 sm:p-5 md:px-7"}`}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-3">
          <span
            class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              props.selectedSlot
                ? "bg-[#56ab29] text-white"
                : props.hasSelectedTreatments
                  ? "bg-[#111111] text-[#d3ff00]"
                  : "bg-stone-200 text-stone-600"
            }`}
          >
            {props.selectedSlot ? "✓" : "3"}
          </span>
          <div>
            <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
              {t(COPY.booking.step3Title)}
            </h2>
            <p class="text-xs text-[#7d7d7d]">
              {props.hasSelectedTreatments
                ? t(COPY.booking.step3Subtitle)
                : t(COPY.booking.step3WaitingHint)}
            </p>
          </div>
        </div>

        <Show when={props.availabilityLoading && props.hasSelectedTreatments}>
          <span class="inline-flex items-center gap-2 rounded-full bg-[#eeeeee] px-3 py-1 text-xs font-medium text-[#555555]">
            <span class="h-2 w-2 animate-pulse rounded-full bg-[#56ab29]" />
            <span>{t(COPY.booking.loadingSlots)}</span>
          </span>
        </Show>

        <Show when={!props.availabilityLoading && props.selectedSlot}>
          {(slot) => (
            <span class="rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-bold text-[#36671b] tabular-nums">
              {slot().timeLabel} – {slot().endTimeLabel} ({slot().durationMinutes}{" "}
              {t(COPY.categories.durationMin)})
            </span>
          )}
        </Show>
      </div>

      <Show when={props.hasSelectedTreatments}>
        <TimeSlotBody
          availability={props.availability}
          availabilityLoading={props.availabilityLoading}
          availabilityError={props.availabilityError}
          activeCenterAvailability={props.activeCenterAvailability}
          morningSlots={props.morningSlots}
          afternoonSlots={props.afternoonSlots}
          selectedSlot={props.selectedSlot}
          allCentersClosed={props.allCentersClosed}
          otherAvailableCenter={props.otherAvailableCenter}
          onSelectSlot={(slot) => props.onSelectSlot(slot)}
          onSelectCenter={(centerId) => props.onSelectCenter(centerId)}
          onSelectNextDay={() => props.onSelectNextDay()}
          onRetryAvailability={() => props.onRetryAvailability()}
        />
      </Show>
    </div>
  );
}
