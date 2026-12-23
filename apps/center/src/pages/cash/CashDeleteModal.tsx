import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCashEntry } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "../DesktopModal";

export interface CashDeleteModalProps {
  entry: DesktopCashEntry | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}

export function CashDeleteModal(props: CashDeleteModalProps) {
  const [deleting, setDeleting] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);

  createEffect(() => {
    if (props.entry) {
      setDeleteError(null);
    }
  });

  const confirmDelete = async () => {
    const target = props.entry;
    if (!target || deleting()) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await props.desktopClient.cash.delete.mutate({ id: target.id });
      await props.onDeleted();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "No se pudo eliminar el movimiento.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DesktopModal
      open={Boolean(props.entry)}
      titleId="delete-cash-modal-title"
      title="¿Estás seguro?"
      busy={deleting()}
      maxWidthClass="max-w-sm"
      onClose={props.onClose}
    >
      <div class="p-5">
        <p class="text-sm text-stone-700">
          ¿Quieres eliminar &quot;{props.entry?.description ?? ""}&quot;?
        </p>

        <Show when={deleteError()}>
          {(err) => (
            <p
              role="alert"
              class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting()}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={deleting()}
            onClick={() => void confirmDelete()}
            class="cursor-pointer rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            {deleting() ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}
