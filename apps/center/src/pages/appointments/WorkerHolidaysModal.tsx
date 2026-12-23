import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingsDayResponse, DesktopBookingWorker } from "@in-and-out/domain";
import { createEffect, createSignal, untrack } from "solid-js";
import { DesktopModal } from "../DesktopModal";
import { persistWorkerHolidaysRange } from "./appointmentMutations";

export interface WorkerHolidaysModalProps {
  worker: DesktopBookingWorker | null;
  schedule: DesktopBookingsDayResponse | null;
  selectedDate: string;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onConflict: (message: string) => void;
}

export function WorkerHolidaysModal(props: WorkerHolidaysModalProps) {
  const [fromDate, setFromDate] = createSignal("");
  const [toDate, setToDate] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  createEffect(() => {
    if (!props.worker) return;
    const initialDate = untrack(() => props.selectedDate);
    setFromDate(initialDate);
    setToDate(initialDate);
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const worker = props.worker;
    const schedule = props.schedule;
    if (!worker || !schedule || busy()) return;
    if (!fromDate() || !toDate() || toDate() < fromDate()) return;

    setBusy(true);
    try {
      const hadConflict = await persistWorkerHolidaysRange({
        desktopClient: props.desktopClient,
        worker,
        currentSchedule: schedule,
        selectedDate: props.selectedDate,
        fromDate: fromDate(),
        toDate: toDate(),
      });
      props.onClose();
      if (hadConflict) props.onConflict("Parece que ya hay una cita en esas horas");
      await props.onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <DesktopModal
      open={Boolean(props.worker)}
      titleId="citas-holiday-modal-title"
      title="VACACIONES:"
      subtitle={props.worker?.label}
      busy={busy()}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label for="citas-holiday-from" class="block text-xs font-medium text-stone-700">
            DESDE
          </label>
          <input
            id="citas-holiday-from"
            type="date"
            value={fromDate()}
            onInput={(e) => setFromDate(e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label for="citas-holiday-to" class="block text-xs font-medium text-stone-700">
            HASTA
          </label>
          <input
            id="citas-holiday-to"
            type="date"
            value={toDate()}
            onInput={(e) => setToDate(e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div class="flex justify-end gap-2 pt-2">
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
