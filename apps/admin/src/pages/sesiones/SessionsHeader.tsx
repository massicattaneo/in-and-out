import type { DesktopActorKind } from "@in-and-out/domain";
import { Show } from "solid-js";
import { KIND_LABELS } from "./sessionFormatting";

export interface SessionsHeaderProps {
  loading: boolean;
  confirmBulkOpen: boolean;
  revokingBulk: boolean;
  kindFilter: "all" | DesktopActorKind;
  activeTotal: number;
  onRefresh: () => void;
  onOpenBulkConfirm: () => void;
  onCancelBulkConfirm: () => void;
  onConfirmBulkRevoke: () => void;
}

export function SessionsHeader(props: SessionsHeaderProps) {
  return (
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold text-stone-900">Sesiones y seguridad</h1>
        <p class="mt-1 text-sm text-stone-500">
          Supervisa y revoca sesiones activas de administradores, centros y empleados.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          disabled={props.loading}
          onClick={() => props.onRefresh()}
        >
          {props.loading ? "Actualizando..." : "Actualizar"}
        </button>
        <Show
          when={!props.confirmBulkOpen}
          fallback={
            <div class="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm">
              <span class="font-medium text-red-800">
                ¿Cerrar todas las demás
                {props.kindFilter !== "all" ? ` (${KIND_LABELS[props.kindFilter]})` : ""}?
              </span>
              <button
                type="button"
                class="rounded bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                disabled={props.revokingBulk}
                onClick={() => props.onConfirmBulkRevoke()}
              >
                {props.revokingBulk ? "Cerrando..." : "Confirmar"}
              </button>
              <button
                type="button"
                class="rounded border border-stone-300 bg-white px-2 py-0.5 text-xs text-stone-700 hover:bg-stone-50"
                disabled={props.revokingBulk}
                onClick={() => props.onCancelBulkConfirm()}
              >
                Cancelar
              </button>
            </div>
          }
        >
          <button
            type="button"
            class="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
            disabled={props.activeTotal <= 1}
            onClick={() => props.onOpenBulkConfirm()}
          >
            Cerrar todas las demás
          </button>
        </Show>
      </div>
    </div>
  );
}
