import type { DesktopApiClient } from "@in-and-out/api-client";
import { createEffect, createSignal } from "solid-js";
import { DesktopModal } from "../DesktopModal";
import { persistWorkerDayNote } from "./appointmentMutations";
import type { NoteModalTarget } from "./appointmentTypes";

export interface WorkerDayNoteModalProps {
  target: NoteModalTarget | null;
  selectedDate: string;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}

export function WorkerDayNoteModal(props: WorkerDayNoteModalProps) {
  const [noteText, setNoteText] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  createEffect(() => {
    const target = props.target;
    if (target) {
      setNoteText(target.existing?.summary ?? "");
    }
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const target = props.target;
    if (!target || busy()) return;
    setBusy(true);
    try {
      await persistWorkerDayNote({
        desktopClient: props.desktopClient,
        target,
        trimmedText: noteText().trim(),
        dateStr: props.selectedDate,
      });
      props.onClose();
      await props.onSaved();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : "No se pudo guardar la nota");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DesktopModal
      open={Boolean(props.target)}
      titleId="citas-note-modal-title"
      title="NOTAS:"
      subtitle={props.target?.worker.label}
      busy={busy()}
      maxWidthClass="max-w-md"
      onClose={() => props.onClose()}
    >
      <form class="p-5" onSubmit={(e) => void handleSubmit(e)}>
        <label for="citas-note-textarea" class="block text-xs font-medium text-stone-700">
          Nota
        </label>
        <textarea
          id="citas-note-textarea"
          rows={5}
          autofocus
          value={noteText()}
          onInput={(e) => setNoteText(e.currentTarget.value)}
          disabled={busy()}
          class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
        <div class="mt-4 flex justify-end gap-2">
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
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {busy() ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
