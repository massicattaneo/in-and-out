import { createEffect, createMemo, createSignal, For, untrack } from "solid-js";
import {
  formatDateStr,
  formatMonthYearSpanish,
  getTodayMadridDateStr,
  parseDateStrParts,
} from "./cashDateUtils";

const WEEKDAY_HEADERS = ["Dom", "Lun", "Mar", "Mier", "Juev", "Vier", "Sab"] as const;
const FIRST_GRID_OFFSETS = [-7, -1, -2, -3, -4, -5, -6] as const;

export interface MiniCalendarProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
}

interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  inViewMonth: boolean;
  isWeekend: boolean;
}

/** Compact 6-week Sunday-first calendar matching the legacy admin MiniCalendar. */
export function MiniCalendar(props: MiniCalendarProps) {
  const initialParts = untrack(() => parseDateStrParts(props.selectedDate));
  const [viewYear, setViewYear] = createSignal(initialParts.year);
  const [viewMonth, setViewMonth] = createSignal(initialParts.month);

  createEffect(() => {
    const parts = parseDateStrParts(props.selectedDate);
    setViewYear(parts.year);
    setViewMonth(parts.month);
  });

  const todayStr = () => getTodayMadridDateStr();

  const shiftMonth = (delta: number) => {
    const target = new Date(Date.UTC(viewYear(), viewMonth() - 1 + delta, 1));
    setViewYear(target.getUTCFullYear());
    setViewMonth(target.getUTCMonth() + 1);
  };

  const rows = createMemo<CalendarCell[][]>(() => {
    const year = viewYear();
    const month = viewMonth();
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    let dayCursor = FIRST_GRID_OFFSETS[firstWeekday] ?? -1;

    const grid: CalendarCell[][] = [];
    for (let rowIdx = 0; rowIdx < 6; rowIdx += 1) {
      const row: CalendarCell[] = [];
      for (let colIdx = 0; colIdx < 7; colIdx += 1) {
        dayCursor += 1;
        const utcDate = new Date(Date.UTC(year, month - 1, dayCursor));
        const cellYear = utcDate.getUTCFullYear();
        const cellMonth = utcDate.getUTCMonth() + 1;
        const cellDay = utcDate.getUTCDate();
        const weekday = utcDate.getUTCDay();
        row.push({
          dateStr: formatDateStr(cellYear, cellMonth, cellDay),
          dayNumber: cellDay,
          inViewMonth: cellYear === year && cellMonth === month,
          isWeekend: weekday === 0 || weekday === 6,
        });
      }
      grid.push(row);
    }
    return grid;
  });

  return (
    <div aria-label="Calendario de caja" class="border-b border-white/10 px-2.5 pt-2 pb-2.5">
      <div class="mb-1.5 flex items-center justify-between gap-1">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() => shiftMonth(-1)}
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-400 transition hover:bg-white/10 hover:text-white"
        >
          ‹
        </button>
        <div class="text-center text-xs font-semibold tracking-wide text-[#7ad944] capitalize">
          {formatMonthYearSpanish(viewYear(), viewMonth())}
        </div>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() => shiftMonth(1)}
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-400 transition hover:bg-white/10 hover:text-white"
        >
          ›
        </button>
      </div>

      <table class="w-full table-fixed border-collapse text-center text-[11px]">
        <thead>
          <tr class="text-stone-400">
            <For each={WEEKDAY_HEADERS}>
              {(dayName) => <th class="pb-1 font-medium">{dayName}</th>}
            </For>
          </tr>
        </thead>
        <tbody>
          <For each={rows()}>
            {(row) => (
              <tr>
                <For each={row}>
                  {(cell) => {
                    const isSelected = () => cell.dateStr === props.selectedDate;
                    const isTodayCell = () => cell.dateStr === todayStr();
                    const isMuted = () => !cell.inViewMonth || cell.isWeekend;

                    return (
                      <td class="p-0.5">
                        <button
                          type="button"
                          aria-label={cell.dateStr}
                          aria-pressed={isSelected()}
                          onClick={() => props.onSelectDate(cell.dateStr)}
                          class={`mx-auto flex h-6 w-full cursor-pointer items-center justify-center rounded-md text-xs tabular-nums transition ${
                            isSelected()
                              ? "bg-[#56ab29] font-semibold text-white"
                              : isTodayCell()
                                ? "border border-white/45 font-semibold text-white hover:bg-white/10"
                                : isMuted()
                                  ? "text-stone-500 hover:bg-white/[0.06] hover:text-stone-300"
                                  : "text-stone-200 hover:bg-white/10"
                          }`}
                        >
                          {cell.dayNumber}
                        </button>
                      </td>
                    );
                  }}
                </For>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}
