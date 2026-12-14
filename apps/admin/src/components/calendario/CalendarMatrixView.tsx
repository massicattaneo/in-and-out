import type {
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  computeWeeklyHoursByWorker,
  computeWorkerDayConflicts,
  formatDecimalHour,
  isCellDifferentFromBase,
  WEEKDAYS,
  type CalendarSlot,
  type CalendarWeek,
} from "./calendarUtils";
import type { ShiftEditorTarget } from "./ShiftEditorModal";

export interface CalendarMatrixViewProps {
  week: CalendarWeek;
  baseWeek?: CalendarWeek;
  highlightDiff: boolean;
  centers: AdminSettingsCenterSummary[];
  allCenters?: AdminSettingsCenterSummary[];
  workers: AdminCalendarWorkerOption[];
  workerFilter: string;
  onEditCell: (target: ShiftEditorTarget) => void;
  onOpenAddWorker: (center: AdminSettingsCenterSummary, existingWorkerIndexes: Set<number>) => void;
  onRemoveWorkerFromCenter: (centerIndex: number, workerIndex: number) => void;
  onReorderWorkers?: (centerId: LegacyCenterId, workerOrder: string[]) => void;
  reorderingCenterId?: string | null;
}

function formatHoursBadge(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}h`;
}

export function CalendarMatrixView(props: CalendarMatrixViewProps) {
  const weeklyHours = createMemo(() => computeWeeklyHoursByWorker(props.week));
  const conflicts = createMemo(() => computeWorkerDayConflicts(props.week));
  const [dragState, setDragState] = createSignal<{ centerId: string; workerId: string } | null>(
    null,
  );
  const [dropTarget, setDropTarget] = createSignal<{ centerId: string; workerId: string } | null>(
    null,
  );

  const workerByIndex = createMemo(() => {
    const map = new Map<number, AdminCalendarWorkerOption>();
    for (const w of props.workers) {
      map.set(w.index, w);
    }
    return map;
  });

  const centerByIndex = createMemo(() => {
    const map = new Map<number, AdminSettingsCenterSummary>();
    for (const c of props.allCenters ?? props.centers) {
      map.set(c.index, c);
    }
    return map;
  });

  const getWorkerSlotsInCenterForDay = (
    centerIndex: number,
    workerIndex: number,
    day: number,
  ): CalendarSlot[] =>
    (props.week.days[day] ?? []).filter(
      (s) => s.centerIndex === centerIndex && s.workerIndex === workerIndex,
    );

  const getWorkerOtherCentersForDay = (
    centerIndex: number,
    workerIndex: number,
    day: number,
  ): string[] => {
    const others = new Set<string>();
    for (const s of props.week.days[day] ?? []) {
      if (s.workerIndex === workerIndex && s.centerIndex !== centerIndex) {
        const c = centerByIndex().get(s.centerIndex);
        if (c) others.add(c.label);
      }
    }
    return Array.from(others);
  };

  return (
    <div class="space-y-4">
      <For each={props.centers}>
        {(center) => {
          const workerIndexesInCenter = createMemo(() => {
            const set = new Set<number>();
            for (const { day } of WEEKDAYS) {
              for (const slot of props.week.days[day] ?? []) {
                if (slot.centerIndex === center.index) {
                  set.add(slot.workerIndex);
                }
              }
            }
            return set;
          });

          const rows = createMemo(() => {
            const q = props.workerFilter.trim().toLowerCase();
            const customOrder = center.workerOrder ?? [];
            const list = Array.from(workerIndexesInCenter()).map((workerIndex) => {
              const w = workerByIndex().get(workerIndex);
              return {
                workerIndex,
                workerId: w?.id ?? null,
                label: w?.label ?? `Empleada #${workerIndex}`,
                fullName: w?.fullName ?? "",
                deleted: w?.deleted ?? false,
              };
            });
            return list
              .filter((r) =>
                !q
                  ? true
                  : r.label.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q),
              )
              .sort((a, b) => {
                if (customOrder.length > 0) {
                  const ai = a.workerId ? customOrder.indexOf(a.workerId) : -1;
                  const bi = b.workerId ? customOrder.indexOf(b.workerId) : -1;
                  if (ai !== -1 && bi !== -1) return ai - bi;
                  if (ai !== -1) return -1;
                  if (bi !== -1) return 1;
                }
                return a.label.localeCompare(b.label, "es");
              });
          });

          const canReorder = createMemo(
            () =>
              Boolean(props.onReorderWorkers) &&
              props.workerFilter.trim() === "" &&
              rows().length > 1,
          );

          const commitReorder = (fromIndex: number, toIndex: number) => {
            const currentRows = rows();
            if (
              fromIndex < 0 ||
              toIndex < 0 ||
              fromIndex >= currentRows.length ||
              toIndex >= currentRows.length ||
              fromIndex === toIndex
            ) {
              return;
            }
            const nextRows = [...currentRows];
            const [moved] = nextRows.splice(fromIndex, 1);
            if (!moved) return;
            nextRows.splice(toIndex, 0, moved);

            const orderedVisibleIds = nextRows
              .map((r) => r.workerId)
              .filter((id): id is string => Boolean(id));
            const visibleSet = new Set(orderedVisibleIds);
            const preservedHiddenIds = (center.workerOrder ?? []).filter(
              (id) => !visibleSet.has(id),
            );
            props.onReorderWorkers?.(center.id, [...orderedVisibleIds, ...preservedHiddenIds]);
          };

          const dailyCount = (day: number) => {
            const unique = new Set<number>();
            for (const slot of props.week.days[day] ?? []) {
              if (slot.centerIndex === center.index) unique.add(slot.workerIndex);
            }
            return unique.size;
          };

          return (
            <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-2.5">
                <div class="flex items-center gap-2">
                  <span
                    class="h-3 w-3 rounded-full border border-black/10"
                    style={{ "background-color": center.color || "#56ab29" }}
                  />
                  <h3 class="text-sm font-bold text-stone-900">{center.label}</h3>
                  <span class="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    {workerIndexesInCenter().size} empleada
                    {workerIndexesInCenter().size === 1 ? "" : "s"}
                  </span>
                  <Show when={props.reorderingCenterId === center.id}>
                    <span class="text-[11px] font-medium text-[#36671b]">Guardando orden...</span>
                  </Show>
                </div>

                <button
                  type="button"
                  onClick={() => props.onOpenAddWorker(center, workerIndexesInCenter())}
                  class="cursor-pointer rounded-xl bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
                >
                  + Añadir empleada
                </button>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr class="border-b border-stone-200 bg-stone-50/40 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                      <th class="w-56 px-4 py-2">Empleada</th>
                      <For each={WEEKDAYS}>
                        {({ day, label }) => (
                          <th class="px-2 py-2 text-center">
                            <span>{label}</span>
                            <span class="ml-1.5 rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                              {dailyCount(day)}
                            </span>
                          </th>
                        )}
                      </For>
                      <th class="w-28 px-3 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-stone-100">
                    <Show
                      when={rows().length > 0}
                      fallback={
                        <tr>
                          <td colSpan={7} class="px-4 py-6 text-center text-xs text-stone-400">
                            Sin empleadas asignadas en {center.label}. Pulsa{" "}
                            <strong>+ Añadir empleada</strong> para empezar.
                          </td>
                        </tr>
                      }
                    >
                      <For each={rows()}>
                        {(row, rowIdx) => {
                          const totalHours = () => weeklyHours().get(row.workerIndex) ?? 0;
                          const isDragging = () => {
                            const d = dragState();
                            return (
                              d !== null && d.centerId === center.id && d.workerId === row.workerId
                            );
                          };
                          const isDropOver = () => {
                            const d = dropTarget();
                            const src = dragState();
                            return (
                              d !== null &&
                              src !== null &&
                              d.centerId === center.id &&
                              d.workerId === row.workerId &&
                              src.workerId !== row.workerId
                            );
                          };
                          return (
                            <tr
                              draggable={canReorder() && Boolean(row.workerId)}
                              onDragStart={(e) => {
                                if (!canReorder() || !row.workerId) return;
                                setDragState({ centerId: center.id, workerId: row.workerId });
                                if (e.dataTransfer) {
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData("text/plain", row.workerId);
                                }
                              }}
                              onDragOver={(e) => {
                                const src = dragState();
                                if (!src || src.centerId !== center.id || !row.workerId) return;
                                e.preventDefault();
                                if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                                setDropTarget({ centerId: center.id, workerId: row.workerId });
                              }}
                              onDragLeave={() => {
                                const target = dropTarget();
                                if (
                                  target?.centerId === center.id &&
                                  target.workerId === row.workerId
                                ) {
                                  setDropTarget(null);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const src = dragState();
                                setDragState(null);
                                setDropTarget(null);
                                if (!src || src.centerId !== center.id || !row.workerId) return;
                                const fromIdx = rows().findIndex(
                                  (r) => r.workerId === src.workerId,
                                );
                                const toIdx = rowIdx();
                                if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
                                  commitReorder(fromIdx, toIdx);
                                }
                              }}
                              onDragEnd={() => {
                                setDragState(null);
                                setDropTarget(null);
                              }}
                              class={`transition hover:bg-stone-50/60 ${
                                isDragging() ? "opacity-50" : ""
                              } ${isDropOver() ? "border-t-2 border-t-[#56ab29] bg-[#f2f9ee]/40" : ""}`}
                            >
                              <td class="px-4 py-2">
                                <div class="flex items-center gap-1.5">
                                  <Show when={canReorder() && Boolean(row.workerId)}>
                                    <span
                                      title="Arrastra para reordenar columnas en Citas"
                                      class="cursor-grab text-stone-400 select-none hover:text-stone-700 active:cursor-grabbing"
                                      aria-hidden="true"
                                    >
                                      ⋮⋮
                                    </span>
                                    <div class="flex flex-col">
                                      <button
                                        type="button"
                                        disabled={rowIdx() === 0}
                                        aria-label={`Subir a ${row.label} en ${center.label}`}
                                        title="Subir"
                                        onClick={() => commitReorder(rowIdx(), rowIdx() - 1)}
                                        class="cursor-pointer px-0.5 text-[10px] leading-none text-stone-400 transition hover:text-stone-800 disabled:cursor-not-allowed disabled:opacity-25"
                                      >
                                        ▲
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowIdx() === rows().length - 1}
                                        aria-label={`Bajar a ${row.label} en ${center.label}`}
                                        title="Bajar"
                                        onClick={() => commitReorder(rowIdx(), rowIdx() + 1)}
                                        class="cursor-pointer px-0.5 text-[10px] leading-none text-stone-400 transition hover:text-stone-800 disabled:cursor-not-allowed disabled:opacity-25"
                                      >
                                        ▼
                                      </button>
                                    </div>
                                  </Show>
                                  <span
                                    class={`truncate text-xs font-semibold ${
                                      row.deleted ? "text-rose-700 line-through" : "text-stone-900"
                                    }`}
                                  >
                                    {row.label}
                                  </span>
                                </div>
                              </td>

                              <For each={WEEKDAYS}>
                                {({ day, label: dayLabel }) => {
                                  const slots = () =>
                                    getWorkerSlotsInCenterForDay(
                                      center.index,
                                      row.workerIndex,
                                      day,
                                    );
                                  const otherCenters = () =>
                                    getWorkerOtherCentersForDay(center.index, row.workerIndex, day);
                                  const hasConflict = () =>
                                    conflicts().has(`${row.workerIndex}:${day}`);
                                  const isDiff = () =>
                                    props.highlightDiff &&
                                    isCellDifferentFromBase(
                                      props.week,
                                      props.baseWeek,
                                      center.index,
                                      row.workerIndex,
                                      day,
                                    );

                                  const openEditor = () => {
                                    const first = slots()[0];
                                    props.onEditCell({
                                      centerIndex: center.index,
                                      centerLabel: center.label,
                                      workerIndex: row.workerIndex,
                                      workerLabel: row.label,
                                      day,
                                      initialFrom: first?.from ?? 9.5,
                                      initialTo: first?.to ?? 18,
                                      hasExistingSlot: slots().length > 0,
                                    });
                                  };

                                  return (
                                    <td class="px-1.5 py-1.5 text-center">
                                      <button
                                        type="button"
                                        aria-label={`${row.label} ${center.label} ${dayLabel}`}
                                        onClick={openEditor}
                                        class={`group flex min-h-9 w-full cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1 transition ${
                                          hasConflict()
                                            ? "border-rose-400 bg-rose-50 text-rose-800 hover:bg-rose-100"
                                            : isDiff()
                                              ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                                              : slots().length > 0
                                                ? "border-stone-200 bg-stone-50/80 text-stone-800 hover:border-[#56ab29] hover:bg-[#f2f9ee]"
                                                : "border-transparent bg-transparent text-stone-400 hover:border-dashed hover:border-stone-300 hover:bg-stone-50"
                                        }`}
                                      >
                                        <Show
                                          when={slots().length > 0}
                                          fallback={
                                            <Show
                                              when={otherCenters().length > 0}
                                              fallback={
                                                <span class="text-xs text-stone-300 group-hover:text-[#56ab29]">
                                                  —
                                                </span>
                                              }
                                            >
                                              <span class="truncate text-[10px] font-medium text-stone-400">
                                                En {otherCenters()[0]}
                                              </span>
                                            </Show>
                                          }
                                        >
                                          <For each={slots()}>
                                            {(slot) => (
                                              <span class="font-mono text-xs font-medium">
                                                {formatDecimalHour(slot.from)}–
                                                {formatDecimalHour(slot.to)}
                                              </span>
                                            )}
                                          </For>
                                          <Show when={hasConflict()}>
                                            <span class="text-[9px] font-bold text-rose-700 uppercase">
                                              Conflicto
                                            </span>
                                          </Show>
                                        </Show>
                                      </button>
                                    </td>
                                  );
                                }}
                              </For>

                              <td class="px-3 py-2 text-right">
                                <div class="inline-flex items-center justify-end gap-1.5">
                                  <span class="inline-block rounded-lg bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700">
                                    {formatHoursBadge(totalHours())}
                                  </span>
                                  <button
                                    type="button"
                                    title={`Quitar a ${row.label} de ${center.label} en esta semana`}
                                    aria-label={`Quitar a ${row.label} de ${center.label}`}
                                    onClick={() =>
                                      props.onRemoveWorkerFromCenter(center.index, row.workerIndex)
                                    }
                                    class="cursor-pointer rounded-lg p-1 text-xs text-stone-400 transition hover:bg-rose-50 hover:text-rose-700"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }}
                      </For>
                    </Show>
                  </tbody>
                </table>
              </div>
            </section>
          );
        }}
      </For>
    </div>
  );
}
