import type {
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { WEEKDAYS, type CalendarWeek } from "../calendarUtils";
import type { ShiftEditorTarget } from "../ShiftEditorModal";
import { CenterWorkerMatrixRow } from "./CenterWorkerMatrixRow";
import {
  buildSortedCenterRows,
  collectCenterWorkerIndexes,
  computeReorderedWorkerIds,
  countCenterWorkersForDay,
  type MatrixDragItem,
} from "./matrixSchedule";

export interface CenterMatrixSectionProps {
  center: AdminSettingsCenterSummary;
  week: CalendarWeek;
  baseWeek?: CalendarWeek;
  highlightDiff: boolean;
  workerFilter: string;
  workerByIndex: Map<number, AdminCalendarWorkerOption>;
  centerByIndex: Map<number, AdminSettingsCenterSummary>;
  weeklyHours: Map<number, number>;
  conflicts: Set<string>;
  dragState: MatrixDragItem | null;
  dropTarget: MatrixDragItem | null;
  reorderingCenterId?: string | null;
  onSetDragState: (item: MatrixDragItem | null) => void;
  onSetDropTarget: (item: MatrixDragItem | null) => void;
  onEditCell: (target: ShiftEditorTarget) => void;
  onOpenAddWorker: (center: AdminSettingsCenterSummary, existingWorkerIndexes: Set<number>) => void;
  onRemoveWorkerFromCenter: (centerIndex: number, workerIndex: number) => void;
  onReorderWorkers?: (centerId: LegacyCenterId, workerOrder: string[]) => void;
}

export function CenterMatrixSection(props: CenterMatrixSectionProps) {
  const workerIndexesInCenter = createMemo(() =>
    collectCenterWorkerIndexes(props.week, props.center.index),
  );

  const rows = createMemo(() =>
    buildSortedCenterRows({
      workerIndexes: workerIndexesInCenter(),
      workerByIndex: props.workerByIndex,
      workerFilter: props.workerFilter,
      customOrder: props.center.workerOrder ?? [],
    }),
  );

  const canReorder = createMemo(
    () => Boolean(props.onReorderWorkers) && props.workerFilter.trim() === "" && rows().length > 1,
  );

  const commitReorder = (fromIndex: number, toIndex: number) => {
    const nextOrder = computeReorderedWorkerIds({
      rows: rows(),
      fromIndex,
      toIndex,
      previousOrder: props.center.workerOrder ?? [],
    });
    if (!nextOrder) return;
    props.onReorderWorkers?.(props.center.id, nextOrder);
  };

  const handleDropWorker = (sourceWorkerId: string, targetIndex: number) => {
    const fromIndex = rows().findIndex((row) => row.workerId === sourceWorkerId);
    if (fromIndex !== -1 && targetIndex !== -1 && fromIndex !== targetIndex) {
      commitReorder(fromIndex, targetIndex);
    }
  };

  return (
    <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-2.5">
        <div class="flex items-center gap-2">
          <span
            class="h-3 w-3 rounded-full border border-black/10"
            style={{ "background-color": props.center.color || "#56ab29" }}
          />
          <h3 class="text-sm font-bold text-stone-900">{props.center.label}</h3>
          <span class="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
            {workerIndexesInCenter().size} empleada
            {workerIndexesInCenter().size === 1 ? "" : "s"}
          </span>
          <Show when={props.reorderingCenterId === props.center.id}>
            <span class="text-[11px] font-medium text-[#36671b]">Guardando orden...</span>
          </Show>
        </div>

        <button
          type="button"
          onClick={() => props.onOpenAddWorker(props.center, workerIndexesInCenter())}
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
                      {countCenterWorkersForDay(props.week, props.center.index, day)}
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
                    Sin empleadas asignadas en {props.center.label}. Pulsa{" "}
                    <strong>+ Añadir empleada</strong> para empezar.
                  </td>
                </tr>
              }
            >
              <For each={rows()}>
                {(row, rowIdx) => (
                  <CenterWorkerMatrixRow
                    center={props.center}
                    row={row}
                    rowIndex={rowIdx()}
                    totalRows={rows().length}
                    canReorder={canReorder()}
                    totalHours={props.weeklyHours.get(row.workerIndex) ?? 0}
                    week={props.week}
                    baseWeek={props.baseWeek}
                    highlightDiff={props.highlightDiff}
                    centerByIndex={props.centerByIndex}
                    conflicts={props.conflicts}
                    dragState={props.dragState}
                    dropTarget={props.dropTarget}
                    onSetDragState={props.onSetDragState}
                    onSetDropTarget={props.onSetDropTarget}
                    onDropWorker={handleDropWorker}
                    onMoveRow={commitReorder}
                    onEditCell={props.onEditCell}
                    onRemoveWorker={props.onRemoveWorkerFromCenter}
                  />
                )}
              </For>
            </Show>
          </tbody>
        </table>
      </div>
    </section>
  );
}
