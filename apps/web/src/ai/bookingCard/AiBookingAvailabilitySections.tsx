import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { formatEuroPrice } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { For, Show } from "solid-js";
import {
  formatReadableDate,
  matchesTimePreference,
  shiftDateStr,
  type AiBookingProposal,
  type AiBookingProposalCenter,
  type AiBookingProposalSlot,
} from "./aiBookingSchedule";

export interface AiBookingCardHeaderProps {
  treatmentsSummary: string;
  totalDurationMinutes: number;
  totalPrice: number;
  date: string;
  todayStr: string;
  loadingDate: boolean;
  locale: Locale;
  onChangeDate: (targetDate: string) => void;
}

export function AiBookingCardHeader(props: AiBookingCardHeaderProps) {
  const isEn = () => props.locale === "en";

  return (
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c2e16]/10 bg-[linear-gradient(120deg,#f3f9f1_0%,#e5f2df_100%)] px-4 py-3">
      <div class="min-w-0">
        <span class="text-[10px] font-bold tracking-wider text-[#2d6912] uppercase">
          {isEn() ? "Live availability" : "Disponibilidad en tiempo real"}
        </span>
        <h3 class="truncate text-sm font-semibold text-[#142010]">{props.treatmentsSummary}</h3>
        <p class="text-xs text-[#3b5233]">
          {props.totalDurationMinutes} min ·{" "}
          <span class="font-semibold text-[#2d6912]">{formatEuroPrice(props.totalPrice)}</span>
        </p>
      </div>

      <div class="flex items-center gap-1 rounded-xl border border-[#1c2e16]/12 bg-white/90 p-1 shadow-2xs">
        <button
          type="button"
          disabled={props.loadingDate || props.date <= props.todayStr}
          onClick={() => props.onChangeDate(shiftDateStr(props.date, -1))}
          aria-label={isEn() ? "Previous day" : "Día anterior"}
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#283823] transition-colors hover:bg-[#ebf5e6] hover:text-[#142010] disabled:cursor-not-allowed disabled:opacity-35"
        >
          ‹
        </button>
        <span class="min-w-[6.5rem] px-2 text-center text-xs font-semibold text-[#142010] capitalize">
          {formatReadableDate(props.date, props.locale)}
        </span>
        <button
          type="button"
          disabled={props.loadingDate}
          onClick={() => props.onChangeDate(shiftDateStr(props.date, 1))}
          aria-label={isEn() ? "Next day" : "Día siguiente"}
          class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#283823] transition-colors hover:bg-[#ebf5e6] hover:text-[#142010] disabled:cursor-not-allowed disabled:opacity-35"
        >
          ›
        </button>
      </div>
    </div>
  );
}

export interface AiBookingCenterTabsProps {
  centers: readonly AiBookingProposalCenter[];
  activeCenterId: string | undefined;
  onSelectCenter: (centerId: string) => void;
}

export function AiBookingCenterTabs(props: AiBookingCenterTabsProps) {
  return (
    <Show when={props.centers.length > 1}>
      <div class="flex gap-1.5 overflow-x-auto border-b border-[#1c2e16]/8 bg-[#f8fbf6] px-4 py-2.5">
        <For each={props.centers}>
          {(center) => {
            const active = () => center.centerId === props.activeCenterId;
            return (
              <button
                type="button"
                onClick={() => props.onSelectCenter(center.centerId)}
                class={`shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active()
                    ? "border-[#56ab29] bg-[#56ab29] text-white shadow-2xs"
                    : "border-[#1c2e16]/12 bg-white text-[#283823] hover:border-[#56ab29]/50 hover:text-[#142010]"
                }`}
              >
                {center.centerLabel} <span class="opacity-75">({center.slots.length})</span>
              </button>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

export interface AiBookingSlotsPanelProps {
  loadingDate: boolean;
  bookingOnlineEnabled: boolean;
  activeCenter: AiBookingProposalCenter | null;
  selectedSlot: AiBookingProposalSlot | null;
  timePreference: AiBookingProposal["timePreference"];
  date: string;
  locale: Locale;
  onSelectSlot: (slot: AiBookingProposalSlot) => void;
  onCheckNextDay: (nextDate: string) => void;
}

function getSlotButtonClass(isSelected: boolean, isPreferred: boolean): string {
  if (isSelected) {
    return "border-[#56ab29] bg-[#56ab29] text-white shadow-[0_4px_12px_rgba(86,171,41,0.3)]";
  }
  if (isPreferred) {
    return "border-[#56ab29]/45 bg-[#e8f5e1] text-[#1f4d0c] hover:border-[#56ab29]";
  }
  return "border-[#1c2e16]/12 bg-[#f7faf5] text-[#142010] hover:border-[#56ab29]/50 hover:bg-[#eff7ec]";
}

function getEmptySlotsMessage(closed: boolean | undefined, locale: Locale): string {
  const isEn = locale === "en";
  if (closed) {
    return isEn ? "This center is closed on this date." : "Este centro está cerrado en esta fecha.";
  }
  return isEn ? "No available slots on this date." : "No hay huecos disponibles este día.";
}

export function AiBookingSlotsPanel(props: AiBookingSlotsPanelProps) {
  const isEn = () => props.locale === "en";

  return (
    <Show
      when={!props.loadingDate}
      fallback={
        <p class="py-4 text-center text-xs text-[#4a6142]">
          {isEn() ? "Checking live slots…" : "Consultando horarios disponibles…"}
        </p>
      }
    >
      <Show
        when={props.bookingOnlineEnabled}
        fallback={
          <p class="py-2 text-xs text-[#3b5233]">
            {isEn()
              ? "Online booking is temporarily paused. Please call your preferred center."
              : "La reserva online está pausada temporalmente. Llámanos al centro que prefieras."}
          </p>
        }
      >
        <Show
          when={props.activeCenter && props.activeCenter.slots.length > 0}
          fallback={
            <div class="flex flex-col items-center gap-2 py-3 text-center">
              <p class="text-xs text-[#4a6142]">
                {getEmptySlotsMessage(props.activeCenter?.closed, props.locale)}
              </p>
              <button
                type="button"
                onClick={() => props.onCheckNextDay(shiftDateStr(props.date, 1))}
                class="cursor-pointer rounded-lg border border-[#56ab29]/40 bg-[#ebf5e6] px-3 py-1.5 text-xs font-semibold text-[#2d6912] transition-colors hover:bg-[#dff0d6]"
              >
                {isEn() ? "Check next day →" : "Ver día siguiente →"}
              </button>
            </div>
          }
        >
          <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            <For each={props.activeCenter!.slots}>
              {(slot) => {
                const isSelected = () => props.selectedSlot?.start === slot.start;
                const isPreferred = () =>
                  matchesTimePreference(slot.timeLabel, props.timePreference);
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectSlot(slot)}
                    class={`cursor-pointer rounded-xl border px-2.5 py-2 text-center text-xs font-semibold transition-all ${getSlotButtonClass(
                      isSelected(),
                      isPreferred(),
                    )}`}
                  >
                    {slot.timeLabel}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </Show>
    </Show>
  );
}

export interface AiBookingConfirmationBarProps {
  centerLabel: string;
  date: string;
  slot: AiBookingProposalSlot;
  treatmentsSummary: string;
  totalPrice: number;
  confirming: boolean;
  authenticated: boolean;
  locale: Locale;
  onConfirm: () => void;
}

function getConfirmButtonLabel(
  confirming: boolean,
  authenticated: boolean,
  locale: Locale,
): string {
  const isEn = locale === "en";
  if (confirming) return isEn ? "Confirming…" : "Confirmando…";
  if (authenticated) return isEn ? "Confirm booking" : "Confirmar reserva";
  return isEn ? "Sign in & confirm" : "Acceder y confirmar";
}

export function AiBookingConfirmationBar(props: AiBookingConfirmationBarProps) {
  return (
    <div class="mt-4 flex flex-col gap-3 rounded-xl border border-[#56ab29]/35 bg-[#eef7e9] p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0 text-xs">
        <p class="font-semibold text-[#142010]">
          {props.centerLabel} · {formatReadableDate(props.date, props.locale)}
        </p>
        <p class="mt-0.5 text-[#283823]">
          {props.slot.timeLabel} – {props.slot.endTimeLabel} · {props.treatmentsSummary} (
          {formatEuroPrice(props.totalPrice)})
        </p>
      </div>
      <button
        type="button"
        disabled={props.confirming}
        onClick={() => props.onConfirm()}
        class="shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#3f821c] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {getConfirmButtonLabel(props.confirming, props.authenticated, props.locale)}
      </button>
    </div>
  );
}
