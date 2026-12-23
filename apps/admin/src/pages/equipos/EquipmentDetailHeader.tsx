import type { AdminEquipmentDetail } from "@in-and-out/domain";
import { Show } from "solid-js";

export interface EquipmentDetailHeaderProps {
  isCreating: boolean;
  selectedEquipment: AdminEquipmentDetail | null;
  confirmDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

export function EquipmentDetailHeader(props: EquipmentDetailHeaderProps) {
  return (
    <>
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h2 class="text-lg font-bold text-stone-900">
            {props.isCreating ? "Nuevo equipo" : props.selectedEquipment?.label}
          </h2>
          <Show when={!props.isCreating && props.selectedEquipment}>
            {(equipment) => (
              <p class="text-xs text-stone-500">
                Identificador: <span class="font-mono">{equipment().id}</span>
              </p>
            )}
          </Show>
        </div>

        <Show when={!props.isCreating && props.selectedEquipment}>
          <div class="flex items-center gap-2">
            <Show
              when={props.confirmDelete}
              fallback={
                <button
                  type="button"
                  onClick={() => props.onRequestDelete()}
                  class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  Eliminar
                </button>
              }
            >
              <button
                type="button"
                disabled={props.deleting}
                onClick={() => props.onConfirmDelete()}
                class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {props.deleting ? "Eliminando..." : "Confirmar eliminación"}
              </button>
              <button
                type="button"
                onClick={() => props.onCancelDelete()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
              >
                Cancelar
              </button>
            </Show>
          </div>
        </Show>
      </div>

      <Show when={(props.selectedEquipment?.linkedTreatments.length ?? 0) > 0}>
        <div class="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <strong>Usado en tratamientos:</strong>{" "}
          {props.selectedEquipment?.linkedTreatments.join(", ")}
        </div>
      </Show>
    </>
  );
}
