import type { AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { createEffect, createSignal, For, untrack } from "solid-js";
import { getTodayIsoDate } from "./holidayBalanceFormat";
import type { CreateAbsencePayload } from "./holidayMutations";

export interface WorkerAbsenceModalProps {
  type: "holiday" | "exception";
  year: number;
  currentYear: number;
  defaultWorkerIndex: string;
  workers: AdminWorkerHolidaySummaryItem[];
  busy: boolean;
  onSubmit: (payload: CreateAbsencePayload) => void;
  onValidationError: (message: string) => void;
  onClose: () => void;
}

export function WorkerAbsenceModal(props: WorkerAbsenceModalProps) {
  const [workerIndex, setWorkerIndex] = createSignal<string>("");
  const [fromDate, setFromDate] = createSignal<string>("");
  const [toDate, setToDate] = createSignal<string>("");
  const [description, setDescription] = createSignal<string>("");

  createEffect(() => {
    const modalType = props.type;
    void modalType;
    untrack(() => {
      const defaultDate =
        props.year === props.currentYear ? getTodayIsoDate() : `${props.year}-01-15`;
      setWorkerIndex(props.defaultWorkerIndex);
      setFromDate(defaultDate);
      setToDate(defaultDate);
      setDescription("");
    });
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const wIdx = Number(workerIndex());
    if (!Number.isInteger(wIdx)) {
      props.onValidationError("Selecciona un empleado.");
      return;
    }
    props.onSubmit({
      type: props.type,
      workerIndex: wIdx,
      fromDate: fromDate(),
      toDate: toDate(),
      description: description().trim() || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={props.type === "holiday" ? "Nuevas vacaciones" : "Nueva baja"}
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        class="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
      >
        <h3 class="text-base font-semibold text-stone-900">
          {props.type === "holiday" ? "Registrar vacaciones" : "Registrar baja"}
        </h3>

        <div class="mt-4 space-y-3.5">
          <label class="block text-xs font-medium text-stone-700">
            Empleado
            <select
              required
              aria-label="Empleado"
              value={workerIndex()}
              onChange={(e) => setWorkerIndex(e.currentTarget.value)}
              class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
            >
              <For each={props.workers}>
                {(w) => <option value={String(w.workerIndex)}>{w.workerLabel}</option>}
              </For>
            </select>
          </label>

          <div class="grid grid-cols-2 gap-3">
            <label class="block text-xs font-medium text-stone-700">
              Desde
              <input
                type="date"
                required
                aria-label="Desde"
                value={fromDate()}
                onInput={(e) => {
                  const val = e.currentTarget.value;
                  setFromDate(val);
                  if (toDate() < val) setToDate(val);
                }}
                class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
              />
            </label>

            <label class="block text-xs font-medium text-stone-700">
              Hasta
              <input
                type="date"
                required
                aria-label="Hasta"
                value={toDate()}
                onInput={(e) => setToDate(e.currentTarget.value)}
                class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
              />
            </label>
          </div>

          <label class="block text-xs font-medium text-stone-700">
            Descripción (opcional)
            <input
              type="text"
              maxLength={160}
              aria-label="Descripción"
              value={description()}
              onInput={(e) => setDescription(e.currentTarget.value)}
              placeholder={props.type === "holiday" ? "Ej. Vacaciones verano" : "Ej. Baja médica"}
              class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
            />
          </label>
        </div>

        <div class="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499522] disabled:opacity-50"
          >
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
