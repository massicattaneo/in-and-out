import type { AdminCalendarWorkerOption, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDecimalHour } from "../calendarUtils";
import type { CalendarExceptionEntry, MonthGridCell } from "./exceptionCalendar";

export interface ExceptionMonthGridProps {
  todayIso: string;
  hasWeekendException: boolean;
  dayHeaders: readonly string[];
  gridCells: MonthGridCell[];
  exceptionsByDate: Map<string, CalendarExceptionEntry[]>;
  workerMap: Map<number, AdminCalendarWorkerOption>;
  centerMap: Map<number, AdminSettingsCenterSummary>;
  onSelectDate: (iso: string) => void;
}

interface ExceptionDayCellProps {
  cell: MonthGridCell;
  todayIso: string;
  items: CalendarExceptionEntry[];
  workerMap: Map<number, AdminCalendarWorkerOption>;
  centerMap: Map<number, AdminSettingsCenterSummary>;
  onSelectDate: (iso: string) => void;
}

function ExceptionDayCell(props: ExceptionDayCellProps) {
  const isToday = () => props.cell.iso === props.todayIso;
  const cellBgClass = () => {
    if (!props.cell.inMonth) return "bg-stone-50/70 text-stone-300";
    return props.items.length > 0 ? "bg-white hover:bg-[#f8fcf6]" : "bg-white";
  };
  const dayNumberClass = () => {
    if (isToday()) return "bg-[#56ab29] text-white";
    return props.cell.inMonth ? "text-stone-700" : "text-stone-300";
  };

  return (
    <div class={`min-h-24 p-2 transition ${cellBgClass()}`}>
      <div class="mb-1.5 flex items-center justify-between">
        <span
          class={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${dayNumberClass()}`}
        >
          {props.cell.dayNumber}
        </span>
        <Show when={props.items.length > 0}>
          <button
            type="button"
            onClick={() => props.onSelectDate(props.cell.iso)}
            class="cursor-pointer rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-bold text-[#36671b] hover:bg-[#56ab29] hover:text-white"
          >
            {props.items.length}
          </button>
        </Show>
      </div>

      <div class="space-y-1">
        <For each={props.items}>
          {(ex) => {
            const worker = () => props.workerMap.get(ex.workerIndex);
            const center = () => props.centerMap.get(ex.centerIndex);
            return (
              <button
                type="button"
                onClick={() => props.onSelectDate(props.cell.iso)}
                class="flex w-full cursor-pointer items-center justify-between gap-1 rounded-lg border border-stone-200 bg-stone-50/90 px-1.5 py-1 text-left text-[11px] transition hover:border-[#56ab29] hover:bg-[#f2f9ee]"
              >
                <span class="flex min-w-0 items-center gap-1">
                  <span
                    class="h-2 w-2 shrink-0 rounded-full"
                    style={{ "background-color": center()?.color || "#56ab29" }}
                  />
                  <span class="truncate font-semibold text-stone-900">
                    {worker()?.label ?? `#${ex.workerIndex}`}
                  </span>
                </span>
                <span class="shrink-0 font-mono text-[10px] text-stone-500">
                  {formatDecimalHour(ex.from)}–{formatDecimalHour(ex.to)}
                </span>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

export function ExceptionMonthGrid(props: ExceptionMonthGridProps) {
  const columnClass = () => (props.hasWeekendException ? "grid-cols-7" : "grid-cols-5");

  return (
    <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
      <div
        class={`grid border-b border-stone-200 bg-stone-50/80 text-center text-[11px] font-semibold tracking-wide text-stone-500 uppercase ${columnClass()}`}
      >
        <For each={props.dayHeaders}>{(day) => <div class="py-2">{day}</div>}</For>
      </div>

      <div class={`grid divide-x divide-y divide-stone-100 ${columnClass()}`}>
        <For each={props.gridCells}>
          {(cell) => (
            <ExceptionDayCell
              cell={cell}
              todayIso={props.todayIso}
              items={props.exceptionsByDate.get(cell.iso) ?? []}
              workerMap={props.workerMap}
              centerMap={props.centerMap}
              onSelectDate={props.onSelectDate}
            />
          )}
        </For>
      </div>
    </section>
  );
}
