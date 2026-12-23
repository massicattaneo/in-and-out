import type { WorkerWorktimeItem } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatHoursValue, formatSpanishLongDate } from "../../utils/format";

export interface PendingConfirmAction {
  item: WorkerWorktimeItem;
  targetStatus: "worked" | "not-worked";
}

export interface ConfirmWorktimeModalProps {
  action: PendingConfirmAction | null;
  submitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmWorktimeModal(props: ConfirmWorktimeModalProps) {
  return (
    <Show when={props.action}>
      {(action) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-worktime-title"
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !props.submitting) {
              props.onClose();
            }
          }}
        >
          <div class="worker-sheet-panel pb-safe-modal w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

            <h3 id="confirm-worktime-title" class="text-base font-bold text-stone-900">
              {action().targetStatus === "worked"
                ? "Confirmar turno trabajado"
                : "Marcar turno como no trabajado"}
            </h3>
            <p class="mt-1.5 text-sm text-stone-600">
              {action().targetStatus === "worked"
                ? "¿Confirmas que has trabajado el siguiente turno?"
                : "¿Confirmas que NO has trabajado el siguiente turno?"}
            </p>

            <div class="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs">
              <div class="font-bold text-stone-900">
                {formatSpanishLongDate(action().item.date)}
              </div>
              <div class="mt-1 text-stone-600">
                {action().item.centerLabel} · {action().item.fromLabel} – {action().item.toLabel} (
                {formatHoursValue(action().item.durationHours)})
              </div>
            </div>

            <Show when={props.error}>
              {(err) => (
                <p
                  role="alert"
                  class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {err()}
                </p>
              )}
            </Show>

            <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                disabled={props.submitting}
                onClick={() => props.onConfirm()}
                class={`min-h-[46px] w-full cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 sm:flex-1 ${
                  action().targetStatus === "worked"
                    ? "bg-[#56ab29] hover:bg-[#499322]"
                    : "bg-stone-900 hover:bg-stone-800"
                }`}
              >
                {props.submitting ? "Guardando..." : "Sí, confirmar"}
              </button>
              <button
                type="button"
                disabled={props.submitting}
                onClick={() => props.onClose()}
                class="min-h-[46px] w-full cursor-pointer rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-1"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
