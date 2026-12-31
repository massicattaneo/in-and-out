import { Show } from "solid-js";

export interface WorkerDeleteDialogProps {
  open: boolean;
  workerName: string;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function WorkerDeleteDialog(props: WorkerDeleteDialogProps) {
  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirmar baja de empleado"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      >
        <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
          <h2 class="text-sm font-semibold text-stone-900">Dar de baja al empleado</h2>
          <p class="mt-2 text-xs text-stone-600">
            ¿Seguro que deseas marcar como baja a{" "}
            <strong class="text-stone-900">{props.workerName}</strong>? Se bloqueará su acceso
            conservando su correo, se confirmarán sus horas pendientes y se cerrarán sus bajas
            abiertas con fecha de hoy, manteniendo su historial.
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
              {props.deleting ? "Eliminando..." : "Confirmar baja"}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
