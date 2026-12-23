import { For } from "solid-js";
import { formatSpanishLongDate, shiftDateStr, type WeekStripDay } from "../../utils/format";

export interface AgendaDateStripProps {
  selectedDate: string;
  todayStr: string;
  isToday: boolean;
  weekDays: WeekStripDay[];
  onSelectDate: (date: string) => void;
}

export function AgendaDateStrip(props: AgendaDateStripProps) {
  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h1 class="text-lg font-bold tracking-tight text-stone-900">Agenda</h1>
          <p class="truncate text-xs font-medium text-stone-500">
            {formatSpanishLongDate(props.selectedDate)}
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onSelectDate(props.todayStr)}
            disabled={props.isToday}
            class={`min-h-[38px] cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              props.isToday
                ? "border border-[#d3edc4] bg-[#f5faf2] text-[#36671b]"
                : "bg-[#111111] text-white hover:bg-stone-800 active:scale-[0.98]"
            }`}
          >
            Hoy
          </button>
          <label class="relative flex min-h-[38px] cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-stone-700 hover:bg-stone-100">
            <span class="sr-only">Elegir fecha</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
              class="h-4 w-4"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M8 2v3m8-3v3M3.5 9.5h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 5Z"
              />
            </svg>
            <input
              type="date"
              aria-label="Seleccionar fecha"
              value={props.selectedDate}
              onInput={(e) => {
                const val = e.currentTarget.value;
                if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                  props.onSelectDate(val);
                }
              }}
              class="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      {/* 7-day strip with prev/next day arrows */}
      <div class="mt-3 flex items-center gap-1">
        <button
          type="button"
          aria-label="Día anterior"
          onClick={() => props.onSelectDate(shiftDateStr(props.selectedDate, -1))}
          class="flex h-12 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 active:scale-95"
        >
          ‹
        </button>

        <div class="grid flex-1 grid-cols-7 gap-1">
          <For each={props.weekDays}>
            {(day) => {
              const selected = () => day.dateStr === props.selectedDate;
              const isDayToday = () => day.dateStr === props.todayStr;
              return (
                <button
                  type="button"
                  aria-pressed={selected()}
                  aria-label={formatSpanishLongDate(day.dateStr)}
                  onClick={() => props.onSelectDate(day.dateStr)}
                  class={`flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-2xl transition active:scale-95 ${
                    selected()
                      ? "bg-[#111111] text-white shadow-xs"
                      : "bg-stone-50/70 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span
                    class={`text-[10px] font-semibold ${
                      selected() ? "text-stone-300" : "text-stone-400"
                    }`}
                  >
                    {day.shortWeekday}
                  </span>
                  <span class="mt-0.5 text-sm leading-none font-bold">{day.dayNumber}</span>
                  <span
                    class={`mt-1 h-1 w-1 rounded-full ${
                      isDayToday()
                        ? selected()
                          ? "bg-[#9fe07b]"
                          : "bg-[#56ab29]"
                        : "bg-transparent"
                    }`}
                  />
                </button>
              );
            }}
          </For>
        </div>

        <button
          type="button"
          aria-label="Día siguiente"
          onClick={() => props.onSelectDate(shiftDateStr(props.selectedDate, 1))}
          class="flex h-12 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 active:scale-95"
        >
          ›
        </button>
      </div>
    </div>
  );
}
