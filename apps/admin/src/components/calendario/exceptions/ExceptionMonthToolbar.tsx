import type { AdminSettingsCenterSummary } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatMonthLabel, type MonthExceptionSummary } from "./exceptionCalendar";

export interface ExceptionMonthToolbarProps {
  activeMonth: string;
  filterCenter: string;
  filterWorker: string;
  centers: AdminSettingsCenterSummary[];
  monthsWithExceptions: MonthExceptionSummary[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectMonth: (ym: string) => void;
  onFilterCenterChange: (centerId: string) => void;
  onFilterWorkerChange: (query: string) => void;
}

export function ExceptionMonthToolbar(props: ExceptionMonthToolbarProps) {
  return (
    <>
      {/* Top toolbar: month nav + filters */}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-2xs">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={() => props.onPrevMonth()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
          >
            ‹
          </button>
          <h3 class="min-w-36 text-center text-sm font-bold text-stone-900">
            {formatMonthLabel(props.activeMonth)}
          </h3>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => props.onNextMonth()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
          >
            ›
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar excepciones por centro"
            value={props.filterCenter}
            onChange={(e) => props.onFilterCenterChange(e.currentTarget.value)}
            class="rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-800"
          >
            <option value="all">Todos los centros</option>
            <For each={props.centers}>{(c) => <option value={c.id}>{c.label}</option>}</For>
          </select>

          <input
            type="text"
            value={props.filterWorker}
            onInput={(e) => props.onFilterWorkerChange(e.currentTarget.value)}
            placeholder="Buscar empleada..."
            class="w-40 rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Quick month jump pills */}
      <Show when={props.monthsWithExceptions.length > 0}>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] font-medium text-stone-500">Meses con cambios:</span>
          <For each={props.monthsWithExceptions}>
            {(m) => (
              <button
                type="button"
                onClick={() => props.onSelectMonth(m.ym)}
                class={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  props.activeMonth === m.ym
                    ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                    : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {m.label} ({m.count})
              </button>
            )}
          </For>
        </div>
      </Show>
    </>
  );
}
