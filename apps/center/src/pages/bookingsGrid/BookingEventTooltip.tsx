import { adminUtcMsToMadridDecimalHour } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatClientPhone } from "../ClientSearchRail";
import {
  formatClientFullName,
  formatDurationLabel,
  formatTimeFromDecimalHour,
  ONLINE_BOOKING_PROCESS_ID,
  TOOLTIP_WIDTH,
  type HoverTooltipState,
  type TooltipPosition,
} from "./bookingGridMetrics";

export interface BookingEventTooltipProps {
  tooltip: HoverTooltipState | null;
  position: TooltipPosition | null;
  treatmentTitleById: Map<string, string>;
}

export function BookingEventTooltip(props: BookingEventTooltipProps) {
  return (
    <Show when={props.position}>
      {(pos) => (
        <Show when={props.tooltip}>
          {(state) => {
            const ev = () => state().event;
            const startDec = () => adminUtcMsToMadridDecimalHour(ev().start);
            const endDec = () => startDec() + ev().duration;
            const clientName = () => formatClientFullName(ev());
            const treatments = () =>
              ev().treatments.map((tid) => props.treatmentTitleById.get(tid) ?? tid);

            return (
              <div
                role="tooltip"
                style={{
                  top: `${pos().top}px`,
                  left: `${pos().left}px`,
                  width: `${TOOLTIP_WIDTH}px`,
                }}
                class="pointer-events-none fixed z-[200] overflow-hidden rounded-xl border border-stone-200/90 bg-white/98 text-xs text-stone-800 shadow-xl ring-1 ring-black/5 backdrop-blur-xs"
              >
                <div class={`h-1.5 w-full process-color-${ev().resolvedProcessId}`} />
                <div class="space-y-1.5 p-2.5">
                  <div class="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                    <span class="font-semibold text-stone-800 tabular-nums">
                      {formatTimeFromDecimalHour(startDec())} –{" "}
                      {formatTimeFromDecimalHour(endDec())}
                      <span class="ml-1 font-normal text-stone-500">
                        ({formatDurationLabel(ev().duration)})
                      </span>
                    </span>
                    <span class="truncate rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                      {state().workerLabel}
                    </span>
                  </div>

                  <Show when={clientName()}>
                    <div class="text-[13px] leading-snug font-bold text-stone-950">
                      {clientName()}
                    </div>
                  </Show>

                  <Show when={ev().clientTel}>
                    <div class="text-[11px] font-medium text-stone-600 tabular-nums">
                      {formatClientPhone(ev().clientTel)}
                    </div>
                  </Show>

                  <Show
                    when={ev().summary && ev().processId !== ONLINE_BOOKING_PROCESS_ID}
                    fallback={
                      <Show when={treatments().length > 0}>
                        <ul class="space-y-0.5 border-t border-stone-100 pt-1.5 text-[11px] text-stone-700">
                          <For each={treatments()}>
                            {(title) => <li class="leading-snug">• {title}</li>}
                          </For>
                        </ul>
                      </Show>
                    }
                  >
                    <div class="border-t border-stone-100 pt-1.5 text-[11px] leading-snug break-words whitespace-pre-wrap text-stone-700">
                      {ev().summary}
                    </div>
                  </Show>

                  <Show
                    when={
                      ev().blockedWith ||
                      ev().processId === ONLINE_BOOKING_PROCESS_ID ||
                      ev().reminderSent !== "none"
                    }
                  >
                    <div class="flex flex-wrap gap-1 border-t border-stone-100 pt-1.5">
                      <Show when={ev().blockedWith}>
                        <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          ** Empleada fija
                        </span>
                      </Show>
                      <Show when={ev().processId === ONLINE_BOOKING_PROCESS_ID}>
                        <span class="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                          Reserva online
                        </span>
                      </Show>
                      <Show when={ev().reminderSent !== "none"}>
                        <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Recordatorio enviado
                        </span>
                      </Show>
                    </div>
                  </Show>
                </div>
              </div>
            );
          }}
        </Show>
      )}
    </Show>
  );
}
