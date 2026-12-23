import { For, Show } from "solid-js";

export interface HolidaysToolbarProps {
  year: number;
  availableYears: number[];
  focusedWorkerIndex: number | null;
  onYearChange: (year: number) => void;
  onClearFocusedWorker: () => void;
  onOpenCreateAllocation: () => void;
  onOpenInitYear: () => void;
  onOpenAbsenceModal: (type: "holiday" | "exception") => void;
  onOpenTimeline: () => void;
}

export function HolidaysToolbar(props: HolidaysToolbarProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex items-center gap-2 text-xs font-medium text-stone-700">
          Año
          <select
            aria-label="Año de vacaciones"
            value={props.year}
            onChange={(e) => props.onYearChange(Number(e.currentTarget.value))}
            class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900"
          >
            <For each={props.availableYears}>{(y) => <option value={y}>{y}</option>}</For>
          </select>
        </label>

        <Show when={props.focusedWorkerIndex !== null}>
          <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
            Filtrado por empleado #{props.focusedWorkerIndex}
            <button
              type="button"
              onClick={() => props.onClearFocusedWorker()}
              class="cursor-pointer font-bold hover:text-emerald-950"
            >
              ×
            </button>
          </span>
        </Show>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => props.onOpenCreateAllocation()}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499522]"
        >
          + Añadir días
        </button>
        <button
          type="button"
          onClick={() => props.onOpenInitYear()}
          class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          Inicializar año
        </button>
        <button
          type="button"
          onClick={() => props.onOpenAbsenceModal("holiday")}
          class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          + Vacaciones
        </button>
        <button
          type="button"
          onClick={() => props.onOpenAbsenceModal("exception")}
          class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
        >
          + Baja
        </button>
        <button
          type="button"
          onClick={() => props.onOpenTimeline()}
          class="cursor-pointer rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
        >
          Calendario Vacaciones
        </button>
      </div>
    </div>
  );
}
