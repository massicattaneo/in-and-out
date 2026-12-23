import type { WorkerHolidayClosureItem } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatSpanishShortDate } from "../../utils/format";

export interface CancelHolidayModalProps {
  target: WorkerHolidayClosureItem | null;
  cancelling: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function CancelHolidayModal(props: CancelHolidayModalProps) {
  return (
    <Show when={props.target}>
      {(target) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-holiday-title"
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !props.cancelling) {
              props.onClose();
            }
          }}
        >
          <div class="worker-sheet-panel pb-safe-modal w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

            <h3 id="cancel-holiday-title" class="text-base font-bold text-stone-900">
              Cancelar solicitud
            </h3>
            <p class="mt-1.5 text-sm text-stone-600">
              ¿Seguro que quieres cancelar tu solicitud de vacaciones del{" "}
              <strong>
                {target().fromDate === target().toDate
                  ? formatSpanishShortDate(target().fromDate)
                  : `${formatSpanishShortDate(target().fromDate)} al ${formatSpanishShortDate(target().toDate)}`}
              </strong>
              ?
            </p>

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
                disabled={props.cancelling}
                onClick={() => props.onConfirm()}
                class="min-h-[46px] w-full cursor-pointer rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50 sm:flex-1"
              >
                {props.cancelling ? "Cancelando..." : "Sí, cancelar"}
              </button>
              <button
                type="button"
                disabled={props.cancelling}
                onClick={() => props.onClose()}
                class="min-h-[46px] w-full cursor-pointer rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-1"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
