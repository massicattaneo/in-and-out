import type { AdminClosureItem, AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";

export interface HolidayTimelineModalProps {
  year: number;
  workers: AdminWorkerHolidaySummaryItem[];
  closures: AdminClosureItem[];
  onClose: () => void;
}

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAY_SHORT = ["D", "L", "M", "X", "J", "V", "S"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function HolidayTimelineModal(props: HolidayTimelineModalProps) {
  const initialMonth = () => {
    const now = new Date();
    return now.getFullYear() === props.year ? now.getMonth() : 0;
  };
  const [monthIndex, setMonthIndex] = createSignal(initialMonth());

  const days = createMemo(() => {
    const count = getDaysInMonth(props.year, monthIndex());
    const monthStr = pad2(monthIndex() + 1);
    return Array.from({ length: count }, (_, idx) => {
      const day = idx + 1;
      const dateStr = `${props.year}-${monthStr}-${pad2(day)}`;
      const dow = new Date(Date.UTC(props.year, monthIndex(), day)).getUTCDay();
      return {
        day,
        dateStr,
        dow,
        weekday: WEEKDAY_SHORT[dow] ?? "",
        isWeekend: dow === 0 || dow === 6,
      };
    });
  });

  const centerClosuresByDate = createMemo(() => {
    const map = new Map<string, AdminClosureItem[]>();
    const monthDays = days();
    const firstDate = monthDays[0]?.dateStr ?? "";
    const lastDate = monthDays[monthDays.length - 1]?.dateStr ?? "";
    for (const closure of props.closures) {
      if (closure.type !== "bankHoliday" && closure.type !== "closure") continue;
      if (closure.toDate < firstDate || closure.fromDate > lastDate) continue;
      for (const d of monthDays) {
        if (d.dateStr >= closure.fromDate && d.dateStr <= closure.toDate) {
          const existing = map.get(d.dateStr) ?? [];
          existing.push(closure);
          map.set(d.dateStr, existing);
        }
      }
    }
    return map;
  });

  const workerClosuresByKey = createMemo(() => {
    const map = new Map<string, AdminClosureItem>();
    const monthDays = days();
    const firstDate = monthDays[0]?.dateStr ?? "";
    const lastDate = monthDays[monthDays.length - 1]?.dateStr ?? "";
    for (const closure of props.closures) {
      if (closure.type !== "holiday" && closure.type !== "exception") continue;
      if (closure.workerIndex === null) continue;
      if (closure.status === "rejected") continue;
      if (closure.toDate < firstDate || closure.fromDate > lastDate) continue;
      for (const d of monthDays) {
        if (d.dateStr >= closure.fromDate && d.dateStr <= closure.toDate) {
          const key = `${closure.workerIndex}:${d.dateStr}`;
          // Prioritize exception over holiday, and accepted over pending
          const existing = map.get(key);
          if (!existing || (existing.type === "holiday" && closure.type === "exception")) {
            map.set(key, closure);
          }
        }
      }
    }
    return map;
  });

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
              onClick={handlePrevMonth}
              aria-label="Mes anterior"
              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              ←
            </button>
            <select
              aria-label="Mes del calendario"
              value={monthIndex()}
              onChange={(e) => setMonthIndex(Number(e.currentTarget.value))}
              class="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-900"
            >
              <For each={MONTH_NAMES}>
                {(name, idx) => <option value={idx()}>{name}</option>}
              </For>
            </select>
            <button
              type="button"
              onClick={handleNextMonth}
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

        <div class="flex-1 overflow-auto p-4">
          <Show
            when={props.workers.length > 0}
            fallback={
              <p class="py-10 text-center text-xs text-stone-500">
                No hay empleados activos para mostrar en el calendario.
              </p>
            }
          >
            <table class="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th class="sticky left-0 z-10 min-w-[140px] border border-stone-200 bg-stone-50 px-3 py-2 text-left font-semibold text-stone-700">
                    Empleado
                  </th>
                  <For each={days()}>
                    {(d) => {
                      const centerEvents = () => centerClosuresByDate().get(d.dateStr) ?? [];
                      return (
                        <th
                          title={
                            centerEvents().length > 0
                              ? centerEvents()
                                  .map((c) => `${c.centerLabel ?? "Centro"}: ${c.description}`)
                                  .join("\n")
                              : d.dateStr
                          }
                          class={`min-w-[28px] border border-stone-200 px-1 py-1.5 text-center font-medium ${
                            centerEvents().length > 0
                              ? "bg-sky-100 text-sky-900"
                              : d.isWeekend
                                ? "bg-stone-100 text-stone-400"
                                : "bg-stone-50 text-stone-700"
                          }`}
                        >
                          <div class="text-[10px] leading-none">{d.weekday}</div>
                          <div class="mt-0.5 font-semibold leading-none">{d.day}</div>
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
                      <For each={days()}>
                        {(d) => {
                          const closure = () =>
                            workerClosuresByKey().get(`${worker.workerIndex}:${d.dateStr}`);
                          const cellClass = () => {
                            const item = closure();
                            if (item) {
                              if (item.type === "exception") return "bg-rose-500 text-white";
                              if (item.status === "pending") return "bg-amber-400 text-amber-950";
                              return "bg-[#56ab29] text-white";
                            }
                            if (d.isWeekend) return "bg-stone-100/80";
                            if ((centerClosuresByDate().get(d.dateStr)?.length ?? 0) > 0) {
                              return "bg-sky-50";
                            }
                            return "bg-white";
                          };
                          const cellLabel = () => {
                            const item = closure();
                            if (!item) return "";
                            if (item.type === "exception") return "B";
                            if (item.status === "pending") return "P";
                            return "V";
                          };
                          const title = () => {
                            const item = closure();
                            if (!item) return d.dateStr;
                            const kind =
                              item.type === "exception"
                                ? "Baja"
                                : item.status === "pending"
                                  ? "Vacaciones (pendiente)"
                                  : "Vacaciones";
                            return `${worker.workerLabel} · ${kind}: ${item.description} (${item.fromDate} – ${item.toDate})`;
                          };
                          return (
                            <td
                              title={title()}
                              class={`h-8 border border-stone-200 text-center text-[10px] font-bold ${cellClass()}`}
                            >
                              {cellLabel()}
                            </td>
                          );
                        }}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </div>
    </div>
  );
}
