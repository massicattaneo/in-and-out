import type { AdminClosureItem } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatDateSpan } from "./closureFormatting";

export interface DeleteClosureModalProps {
  target: AdminClosureItem | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteClosureModal(props: DeleteClosureModalProps) {
  return (
    <Show when={props.target}>
      {(target) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar eliminación"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
            <h2 class="text-sm font-semibold text-stone-900">Eliminar registro</h2>
            <p class="mt-2 text-xs text-stone-600">
              ¿Seguro que deseas eliminar{" "}
              <strong class="text-stone-900">{target().description}</strong> (
              {target().centerLabel ?? "Sin centro"} ·{" "}
              {formatDateSpan(target().fromDate, target().toDate)})?
            </p>
            <div class="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={props.deleting}
                onClick={() => props.onCancel()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={props.deleting}
                onClick={() => props.onConfirm()}
                class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {props.deleting ? "Eliminando..." : "Confirmar eliminación"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
