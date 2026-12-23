import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingEvent } from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup } from "solid-js";
import { DesktopModal } from "../DesktopModal";

export interface DeleteAppointmentModalProps {
  target: DesktopBookingEvent | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onDeleted: () => Promise<void>;
  onError: (message: string) => void;
}

function isActionLinkOrButton(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.tagName === "BUTTON" || el.tagName === "A"));
}

function hasKeyboardModifier(event: KeyboardEvent): boolean {
  return event.isComposing || event.metaKey || event.ctrlKey || event.altKey;
}

export function DeleteAppointmentModal(props: DeleteAppointmentModalProps) {
  const [motivation, setMotivation] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  let detailsInputRef: HTMLInputElement | undefined;

  const handleConfirmDelete = async (event?: SubmitEvent) => {
    event?.preventDefault();
    const target = props.target;
    const trimmedMotivation = motivation().trim();
    if (!target || busy()) return;
    setBusy(true);
    try {
      await props.desktopClient.bookings.delete.mutate({
        id: target.id,
        motivation: trimmedMotivation,
      });
      props.onClose();
      setMotivation("");
      await props.onDeleted();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : "No se pudo eliminar la cita");
    } finally {
      setBusy(false);
    }
  };

  createEffect(() => {
    if (!props.target) return;
    setMotivation("");

    queueMicrotask(() => {
      detailsInputRef?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (hasKeyboardModifier(event) || busy()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        props.onClose();
        return;
      }
      if (event.key === "Enter" && !isActionLinkOrButton(event.target)) {
        event.preventDefault();
        void handleConfirmDelete();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <DesktopModal
      open={Boolean(props.target)}
      titleId="citas-delete-modal-title"
      title="Eliminar cita"
      busy={busy()}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={(e) => void handleConfirmDelete(e)}>
        <p class="text-xs text-stone-600">Añade tu nombre y mas detalles para eliminar la cita</p>
        <input
          ref={detailsInputRef}
          type="text"
          aria-label="Detalles"
          placeholder="Detalles"
          autofocus
          value={motivation()}
          onInput={(e) => setMotivation(e.currentTarget.value)}
          disabled={busy()}
          class="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
        />
        <div class="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy()}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy()}
            class="cursor-pointer rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {busy() ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
