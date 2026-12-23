import type { AdminClosureItem, AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  buildMonthDays,
  getCenterHeaderClass,
  getCenterHeaderTitle,
  getWorkerDayCellClass,
  getWorkerDayCellLabel,
  getWorkerDayCellTitle,
  HOLIDAY_MONTH_NAMES,
  indexCenterClosuresByDate,
  indexWorkerClosuresByKey,
  type TimelineDay,
} from "./holidays/holidayTimelineCalendar";

export interface HolidayTimelineModalProps {
  year: number;
  workers: AdminWorkerHolidaySummaryItem[];
  closures: AdminClosureItem[];
  onClose: () => void;
}

interface HolidayTimelineHeaderProps {
  year: number;
  monthIndex: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectMonth: (monthIndex: number) => void;
  onClose: () => void;
}

function HolidayTimelineHeader(props: HolidayTimelineHeaderProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
      <div>
        <h2 class="text-base font-semibold text-stone-900">
          Calendario de Vacaciones · {props.year}
        </h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Vista mensual de vacaciones aprobadas, solicitudes pendientes, bajas y festivos.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          onClick={() => props.onPrevMonth()}
          aria-label="Mes anterior"
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          ←
        </button>
        <select
          aria-label="Mes del calendario"
          value={props.monthIndex}
          onChange={(e) => props.onSelectMonth(Number(e.currentTarget.value))}
          class="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-900"
        >
          <For each={HOLIDAY_MONTH_NAMES}>
            {(name, idx) => <option value={idx()}>{name}</option>}
          </For>
        </select>
        <button
          type="button"
          onClick={() => props.onNextMonth()}
          aria-label="Mes siguiente"
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          →
        </button>
        <button
          type="button"
          onClick={() => props.onClose()}
          class="ml-2 cursor-pointer rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

function HolidayTimelineLegend() {
  return (
    <div class="flex flex-wrap items-center gap-4 border-b border-stone-100 bg-stone-50/70 px-5 py-2.5 text-[11px] text-stone-600">
      <span class="inline-flex items-center gap-1.5">
        <span class="h-3 w-3 rounded bg-[#56ab29]" /> Vacaciones aprobadas
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-3 w-3 rounded bg-amber-400" /> Pendientes
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-3 w-3 rounded bg-rose-500" /> Baja médica / ausencia
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-3 w-3 rounded bg-sky-200 ring-1 ring-sky-400" /> Festivo / cierre centro
      </span>
    </div>
  );
}

interface HolidayTimelineTableProps {
  workers: AdminWorkerHolidaySummaryItem[];
  days: TimelineDay[];
  centerClosuresByDate: Map<string, AdminClosureItem[]>;
  workerClosuresByKey: Map<string, AdminClosureItem>;
}

function HolidayTimelineTable(props: HolidayTimelineTableProps) {
  return (
    <table class="w-full border-collapse text-xs">
      <thead>
        <tr>
          <th class="sticky left-0 z-10 min-w-[140px] border border-stone-200 bg-stone-50 px-3 py-2 text-left font-semibold text-stone-700">
            Empleado
          </th>
          <For each={props.days}>
            {(day) => {
              const centerEvents = () => props.centerClosuresByDate.get(day.dateStr) ?? [];
              return (
                <th
                  title={getCenterHeaderTitle(day, centerEvents())}
                  class={`min-w-[28px] border border-stone-200 px-1 py-1.5 text-center font-medium ${getCenterHeaderClass(day, centerEvents().length > 0)}`}
                >
                  <div class="text-[10px] leading-none">{day.weekday}</div>
                  <div class="mt-0.5 leading-none font-semibold">{day.day}</div>
                </th>
              );
            }}
          </For>
        </tr>
      </thead>
      <tbody>
        <For each={props.workers}>
          {(worker) => (
            <tr>
              <td class="sticky left-0 z-10 border border-stone-200 bg-white px-3 py-2 font-medium text-stone-900">
                <div class="truncate">{worker.workerLabel}</div>
              </td>
              <For each={props.days}>
                {(day) => {
                  const closure = () =>
                    props.workerClosuresByKey.get(`${worker.workerIndex}:${day.dateStr}`);
                  const hasCenterClosure = () =>
                    (props.centerClosuresByDate.get(day.dateStr)?.length ?? 0) > 0;
                  return (
                    <td
                      title={getWorkerDayCellTitle(worker.workerLabel, day, closure())}
                      class={`h-8 border border-stone-200 text-center text-[10px] font-bold ${getWorkerDayCellClass(closure(), day, hasCenterClosure())}`}
                    >
                      {getWorkerDayCellLabel(closure())}
                    </td>
                  );
                }}
              </For>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}

export function HolidayTimelineModal(props: HolidayTimelineModalProps) {
  const initialMonth = () => {
    const now = new Date();
    return now.getFullYear() === props.year ? now.getMonth() : 0;
  };
  const [monthIndex, setMonthIndex] = createSignal(initialMonth());

  const days = createMemo(() => buildMonthDays(props.year, monthIndex()));
  const centerClosuresByDate = createMemo(() => indexCenterClosuresByDate(props.closures, days()));
  const workerClosuresByKey = createMemo(() => indexWorkerClosuresByKey(props.closures, days()));

  const handlePrevMonth = () => {
    setMonthIndex((prev) => (prev === 0 ? 11 : prev - 1));
  };

  const handleNextMonth = () => {
    setMonthIndex((prev) => (prev === 11 ? 0 : prev + 1));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Calendario de Vacaciones"
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        <HolidayTimelineHeader
          year={props.year}
          monthIndex={monthIndex()}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onSelectMonth={setMonthIndex}
          onClose={() => props.onClose()}
        />
        <HolidayTimelineLegend />
        <div class="flex-1 overflow-auto p-4">
          <Show
            when={props.workers.length > 0}
            fallback={
              <p class="py-10 text-center text-xs text-stone-500">
                No hay empleados activos para mostrar en el calendario.
              </p>
            }
          >
            <HolidayTimelineTable
              workers={props.workers}
              days={days()}
              centerClosuresByDate={centerClosuresByDate()}
              workerClosuresByKey={workerClosuresByKey()}
            />
          </Show>
        </div>
      </div>
    </div>
  );
}
