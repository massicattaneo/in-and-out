import { For, Show } from "solid-js";
import type { CalendarWeek } from "../../components/calendario/calendarUtils";
import type { ActiveTab } from "./calendarWeekMutations";

export interface CalendarWeekToolbarProps {
  weeks: CalendarWeek[];
  activeTab: ActiveTab;
  activeWeekIndex: number;
  hasCurrentWeek: boolean;
  futureExceptionsCount: number;
  workerFilter: string;
  highlightDiff: boolean;
  viewMode: "table" | "coverage";
  onSelectTab: (tab: ActiveTab) => void;
  onAddWeek: () => void;
  onWorkerFilterChange: (value: string) => void;
  onHighlightDiffChange: (value: boolean) => void;
  onViewModeChange: (mode: "table" | "coverage") => void;
  onDuplicateWeek: () => void;
  onDeleteWeek: () => void;
}

export function CalendarWeekToolbar(props: CalendarWeekToolbarProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 shadow-2xs">
      <div
        role="tablist"
        aria-label="Semanas del horario"
        class="flex flex-wrap items-center gap-1.5"
      >
        <For each={props.weeks}>
          {(_, idx) => {
            const isSelected = () => {
              const tab = props.activeTab;
              return tab.kind === "week" && tab.index === idx();
            };
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isSelected()}
                onClick={() => props.onSelectTab({ kind: "week", index: idx() })}
                class={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  isSelected()
                    ? "bg-[#111111] text-white shadow-2xs"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                Semana {idx() + 1}
              </button>
            );
          }}
        </For>

        <button
          type="button"
          onClick={() => props.onAddWeek()}
          class="cursor-pointer rounded-xl border border-dashed border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600 transition hover:border-[#56ab29] hover:text-[#36671b]"
        >
          + Semana
        </button>

        <span aria-hidden="true" class="mx-1 h-4 w-px bg-stone-200" />

        <button
          type="button"
          role="tab"
          aria-selected={props.activeTab.kind === "exceptions"}
          onClick={() => props.onSelectTab({ kind: "exceptions" })}
          class={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            props.activeTab.kind === "exceptions"
              ? "bg-[#111111] text-white shadow-2xs"
              : "bg-stone-100 text-stone-700 hover:bg-stone-200"
          }`}
        >
          Excepciones ({props.futureExceptionsCount})
        </button>
      </div>

      <Show when={props.activeTab.kind === "week" && props.hasCurrentWeek}>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={props.workerFilter}
            onInput={(e) => props.onWorkerFilterChange(e.currentTarget.value)}
            placeholder="Filtrar empleada..."
            class="w-36 rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />

          <Show when={props.activeWeekIndex > 0 && props.viewMode === "table"}>
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-[11px] font-medium text-amber-900">
              <input
                type="checkbox"
                checked={props.highlightDiff}
                onChange={(e) => props.onHighlightDiffChange(e.currentTarget.checked)}
                class="h-3.5 w-3.5 accent-amber-600"
              />
              Cambios vs S1
            </label>
          </Show>

          <div class="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => props.onViewModeChange("table")}
              class={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                props.viewMode === "table"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Tabla
            </button>
            <button
              type="button"
              onClick={() => props.onViewModeChange("coverage")}
              class={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                props.viewMode === "coverage"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Cobertura
            </button>
          </div>

          <button
            type="button"
            onClick={() => props.onDuplicateWeek()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
          >
            Duplicar
          </button>
          <button
            type="button"
            onClick={() => props.onDeleteWeek()}
            class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
          >
            Quitar semana
          </button>
        </div>
      </Show>
    </div>
  );
}
