import type { AdminCalendarWorkerOption, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { formatDecimalHour, WEEKDAYS, type CalendarWeek } from "./calendarUtils";
import type { ShiftEditorTarget } from "./ShiftEditorModal";

export interface CalendarCoverageViewProps {
  week: CalendarWeek;
  centers: AdminSettingsCenterSummary[];
  workers: AdminCalendarWorkerOption[];
  onEditCell: (target: ShiftEditorTarget) => void;
}

const TIMELINE_START = 9;
const TIMELINE_END = 21;
const TIMELINE_SPAN = TIMELINE_END - TIMELINE_START;
const HOUR_MARKS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] as const;

export function CalendarCoverageView(props: CalendarCoverageViewProps) {
  const [selectedDay, setSelectedDay] = createSignal<number>(1);

  const workerMap = createMemo(() => {
    const map = new Map<number, AdminCalendarWorkerOption>();
    for (const w of props.workers) map.set(w.index, w);
    return map;
  });

  const daySlots = createMemo(() => props.week.days[selectedDay()] ?? []);

  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-2xs">
        <span class="text-xs font-semibold text-stone-600 uppercase">
          Cobertura horaria (09:00 – 21:00)
        </span>
        <div class="flex flex-wrap gap-1">
          <For each={WEEKDAYS}>
            {({ day, label }) => (
              <button
                type="button"
                onClick={() => setSelectedDay(day)}
                class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  selectedDay() === day
                    ? "bg-[#111111] text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {label}
              </button>
            )}
          </For>
        </div>
      </div>

      <For each={props.centers}>
        {(center) => {
          const slots = createMemo(() =>
            daySlots()
              .filter((s) => s.centerIndex === center.index)
              .sort((a, b) => a.from - b.from || a.workerIndex - b.workerIndex),
          );

          const countAtHour = (hour: number) =>
            slots().filter((s) => s.from <= hour && s.to > hour).length;

          return (
            <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
              <div class="flex items-center justify-between border-b border-stone-200 bg-stone-50/80 px-4 py-2.5">
                <div class="flex items-center gap-2">
                  <span
                    class="h-3 w-3 rounded-full border border-black/10"
                    style={{ "background-color": center.color || "#56ab29" }}
                  />
                  <h3 class="text-sm font-bold text-stone-900">{center.label}</h3>
                  <span class="text-xs text-stone-500">
                    ({slots().length} turno{slots().length === 1 ? "" : "s"})
                  </span>
                </div>
              </div>

              <div class="overflow-x-auto p-4">
                <div class="min-w-[680px] space-y-2">
                  {/* Hour axis */}
                  <div class="grid grid-cols-[130px_1fr] items-center gap-3">
                    <div class="text-[10px] font-semibold text-stone-400 uppercase">Empleada</div>
                    <div class="grid grid-cols-12 text-center font-mono text-[10px] text-stone-400">
                      <For each={HOUR_MARKS}>
                        {(h) => (
                          <div class="border-l border-stone-100">{String(h).padStart(2, "0")}h</div>
                        )}
                      </For>
                    </div>
                  </div>

                  {/* Worker bars */}
                  <Show
                    when={slots().length > 0}
                    fallback={
                      <p class="py-4 text-center text-xs text-stone-400">
                        Sin turnos programados este día en {center.label}.
                      </p>
                    }
                  >
                    <For each={slots()}>
                      {(slot) => {
                        const worker = () => workerMap().get(slot.workerIndex);
                        const leftPct = () =>
                          Math.max(0, ((slot.from - TIMELINE_START) / TIMELINE_SPAN) * 100);
                        const widthPct = () =>
                          Math.min(
                            100 - leftPct(),
                            Math.max(4, ((slot.to - slot.from) / TIMELINE_SPAN) * 100),
                          );

                        return (
                          <div class="grid grid-cols-[130px_1fr] items-center gap-3">
                            <div class="truncate text-xs font-semibold text-stone-800">
                              {worker()?.label ?? `#${slot.workerIndex}`}
                            </div>
                            <div class="relative h-7 rounded-lg bg-stone-100/90">
                              <button
                                type="button"
                                onClick={() =>
                                  props.onEditCell({
                                    centerIndex: center.index,
                                    centerLabel: center.label,
                                    workerIndex: slot.workerIndex,
                                    workerLabel: worker()?.label ?? `#${slot.workerIndex}`,
                                    day: selectedDay(),
                                    initialFrom: slot.from,
                                    initialTo: slot.to,
                                    hasExistingSlot: true,
                                  })
                                }
                                style={{
                                  left: `${leftPct()}%`,
                                  width: `${widthPct()}%`,
                                }}
                                class="absolute top-0.5 bottom-0.5 flex cursor-pointer items-center justify-center overflow-hidden rounded-md bg-[#56ab29]/85 px-1.5 font-mono text-[10px] font-semibold text-white shadow-2xs transition hover:bg-[#499322]"
                              >
                                {formatDecimalHour(slot.from)}–{formatDecimalHour(slot.to)}
                              </button>
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </Show>

                  {/* Hourly headcount strip */}
                  <div class="grid grid-cols-[130px_1fr] items-center gap-3 border-t border-stone-100 pt-2">
                    <div class="text-[10px] font-semibold text-stone-500 uppercase">
                      Personas / hora
                    </div>
                    <div class="grid grid-cols-12 gap-1 text-center font-mono text-[11px] font-bold">
                      <For each={HOUR_MARKS}>
                        {(h) => {
                          const count = () => countAtHour(h);
                          return (
                            <div
                              class={`rounded py-1 ${
                                count() === 0
                                  ? "bg-stone-100 text-stone-400"
                                  : count() <= 2
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-[#f2f9ee] text-[#36671b]"
                              }`}
                            >
                              {count()}
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        }}
      </For>
    </div>
  );
}
