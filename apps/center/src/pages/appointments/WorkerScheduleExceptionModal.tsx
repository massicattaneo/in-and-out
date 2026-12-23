import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingsDayResponse } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { EXCEPTION_HOUR_SLOTS } from "../appointmentUtils";
import { DesktopModal } from "../DesktopModal";
import type { ExceptionModalTarget } from "./appointmentTypes";

export interface WorkerScheduleExceptionModalProps {
  target: ExceptionModalTarget | null;
  calendarId: string | null | undefined;
  selectedDate: string;
  centers: readonly DesktopBookingsDayResponse["centers"][number][];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function WorkerScheduleExceptionModal(props: WorkerScheduleExceptionModalProps) {
  const [centerIndex, setCenterIndex] = createSignal(0);
  const [fromHour, setFromHour] = createSignal(9.5);
  const [toHour, setToHour] = createSignal(20);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const target = props.target;
    if (!target) return;
    setCenterIndex(target.centerIndex);
    setFromHour(target.from);
    setToHour(target.to);
    setError(null);
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const target = props.target;
    const calId = props.calendarId;
    if (!target || !calId || busy()) return;
    if (toHour() < fromHour()) {
      setError("La hora HASTA debe ser mayor o igual que DESDE.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await props.desktopClient.bookings.upsertException.mutate({
        calendarId: calId,
        date: props.selectedDate,
        workerIndex: target.worker.index,
        centerIndex: centerIndex(),
        from: fromHour(),
        to: toHour(),
      });
      props.onClose();
      await props.onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el horario.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DesktopModal
      open={Boolean(props.target)}
      titleId="citas-exception-modal-title"
      title={`Cambiar el horario por "${props.target?.worker.label ?? ""}"`}
      busy={busy()}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <Show when={props.target}>
        <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSubmit(e)}>
          <div>
            <label for="citas-exception-center" class="block text-xs font-medium text-stone-700">
              CENTRO
            </label>
            <select
              id="citas-exception-center"
              value={centerIndex()}
              onChange={(e) => setCenterIndex(Number(e.currentTarget.value))}
              class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
            >
              <For each={props.centers}>{(c) => <option value={c.index}>{c.label}</option>}</For>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="citas-exception-from" class="block text-xs font-medium text-stone-700">
                DESDE
              </label>
              <select
                id="citas-exception-from"
                value={fromHour()}
                onChange={(e) => setFromHour(Number(e.currentTarget.value))}
                class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              >
                <For each={EXCEPTION_HOUR_SLOTS}>
                  {(slot) => <option value={slot.value}>{slot.label}</option>}
                </For>
              </select>
            </div>

            <div>
              <label for="citas-exception-to" class="block text-xs font-medium text-stone-700">
                HASTA
              </label>
              <select
                id="citas-exception-to"
                value={toHour()}
                onChange={(e) => setToHour(Number(e.currentTarget.value))}
                class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              >
                <For each={EXCEPTION_HOUR_SLOTS}>
                  {(slot) => <option value={slot.value}>{slot.label}</option>}
                </For>
              </select>
            </div>
          </div>

          <Show when={error()}>
            {(err) => (
              <p role="alert" class="text-xs font-medium text-rose-700">
                {err()}
              </p>
            )}
          </Show>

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
      </Show>
    </DesktopModal>
  );
}
