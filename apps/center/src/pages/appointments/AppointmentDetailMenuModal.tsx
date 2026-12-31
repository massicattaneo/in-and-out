import type {
  DesktopBookingEvent,
  DesktopBookingsDayResponse,
  DesktopBookingWorker,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDurationSpanish } from "../appointmentUtils";
import { getMadridDateTimeParts } from "../cashDateUtils";
import { formatClientPhone } from "../ClientSearchRail";
import { DesktopModal } from "../DesktopModal";

export interface AppointmentDetailMenuModalProps {
  event: DesktopBookingEvent | null;
  worker: DesktopBookingWorker | null;
  treatments: readonly DesktopBookingsDayResponse["treatments"][number][];
  onClose: () => void;
  onOpenClient: (clientId: string) => void;
  onPayEvent: (ev: DesktopBookingEvent) => void;
  onEditEvent: (ev: DesktopBookingEvent) => void;
  onDeleteEvent: (ev: DesktopBookingEvent) => void;
}

function formatEventSubtitle(ev: DesktopBookingEvent | null): string | undefined {
  if (!ev) return undefined;
  const startTime = getMadridDateTimeParts(ev.start).timeStr;
  const endTime = getMadridDateTimeParts(ev.end).timeStr;
  return `${startTime} - ${endTime} · ${formatDurationSpanish(ev.duration)}`;
}

const NON_PAYABLE_PROCESS_IDS = new Set([96, 99, 100, 101, 102]);

function EventPaymentMenuAction(props: {
  event: DesktopBookingEvent;
  onPayEvent: (ev: DesktopBookingEvent) => void;
}) {
  const isClientCash = () => props.event.isPaid && props.event.paidVia === "clientCash";
  const isConfirmedPaid = () => Boolean(props.event.isPaid && props.event.paidVia !== "clientCash");
  const clientCashTooltip = () =>
    props.event.paidHint
      ? `Caja hoy: ${props.event.paidHint} · Haz clic para registrar otro cobro`
      : "Movimiento en caja hoy · Haz clic para registrar otro cobro";

  return (
    <Show when={!NON_PAYABLE_PROCESS_IDS.has(props.event.processId)}>
      <Show
        when={!isConfirmedPaid()}
        fallback={
          <button
            type="button"
            disabled
            class={`flex w-full cursor-default items-center gap-2 rounded-lg border px-3 py-2 text-left font-semibold ${
              props.event.paidVia === "bonus"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            <span aria-hidden="true">✓</span>
            <span>{props.event.paidVia === "bonus" ? "Bono" : "Cita pagada"}</span>
          </button>
        }
      >
        <Show
          when={isClientCash()}
          fallback={
            <button
              type="button"
              onClick={() => props.onPayEvent(props.event)}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
            >
              <span>Pagar cita</span>
            </button>
          }
        >
          <button
            type="button"
            title={clientCashTooltip()}
            onClick={() => props.onPayEvent(props.event)}
            class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-left font-semibold text-sky-800 transition hover:border-sky-300 hover:bg-sky-100"
          >
            <span class="flex items-center gap-1.5">
              <span aria-hidden="true">✓</span>
              <span>Caja hoy</span>
            </span>
            <Show when={props.event.paidHint}>
              {(hint) => (
                <span class="truncate text-[10.5px] font-medium text-sky-700">{hint()}</span>
              )}
            </Show>
          </button>
        </Show>
      </Show>
    </Show>
  );
}

export function AppointmentDetailMenuModal(props: AppointmentDetailMenuModalProps) {
  return (
    <DesktopModal
      open={Boolean(props.event)}
      titleId="citas-event-menu-title"
      title="Detalle de cita"
      subtitle={formatEventSubtitle(props.event)}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <Show when={props.event}>
        {(ev) => (
          <div class="space-y-3 p-4 text-xs text-stone-800">
            <Show when={ev().blockedWith}>
              <div class="font-semibold text-rose-700">
                Bloqueada con {props.worker?.label ?? ev().workerId}
              </div>
            </Show>

            <Show when={ev().clientName || ev().clientTel}>
              <div class="rounded-lg bg-stone-100 p-2.5">
                <div class="font-semibold text-stone-900">
                  CLIENTE: {[ev().clientName, ev().clientSurname].filter(Boolean).join(" ")}
                </div>
                <Show when={ev().clientTel}>
                  <div class="mt-0.5 text-stone-600 tabular-nums">
                    TEL: {formatClientPhone(ev().clientTel)}
                  </div>
                </Show>
              </div>
            </Show>

            <Show when={ev().reminderSent !== "none"}>
              <div class="flex items-center gap-1.5 font-medium text-[#36671b]">
                <span>✓</span>
                <span>Correo de recordatorio enviado</span>
              </div>
            </Show>

            <Show when={ev().treatments.length > 0}>
              <div class="space-y-0.5 border-t border-stone-200 pt-2">
                <For each={ev().treatments}>
                  {(tid) => {
                    const title = () => props.treatments.find((t) => t.id === tid)?.title;
                    return <div>- {title() ?? "tratamiento"}</div>;
                  }}
                </For>
              </div>
            </Show>

            <Show when={ev().summary}>
              <div class="border-t border-stone-200 pt-2 whitespace-pre-wrap text-stone-700">
                {ev().summary}
              </div>
            </Show>

            <div class="space-y-1.5 border-t border-stone-200 pt-3">
              <Show when={ev().clientId}>
                <button
                  type="button"
                  onClick={() => props.onOpenClient(ev().clientId)}
                  class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
                >
                  <span>Ficha cliente</span>
                </button>
              </Show>

              <EventPaymentMenuAction event={ev()} onPayEvent={props.onPayEvent} />

              <button
                type="button"
                onClick={() => props.onEditEvent(ev())}
                class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left font-medium text-stone-800 transition hover:bg-stone-50"
              >
                <span>Modifica cita</span>
              </button>

              <button
                type="button"
                onClick={() => props.onDeleteEvent(ev())}
                class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-left font-medium text-rose-700 transition hover:bg-rose-100"
              >
                <span>Elimina cita</span>
              </button>
            </div>
          </div>
        )}
      </Show>
    </DesktopModal>
  );
}
