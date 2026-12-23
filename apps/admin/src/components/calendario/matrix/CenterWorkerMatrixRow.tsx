import type { AdminSettingsCenterSummary } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { WEEKDAYS, type CalendarWeek } from "../calendarUtils";
import type { ShiftEditorTarget } from "../ShiftEditorModal";
import { MatrixShiftCell } from "./MatrixShiftCell";
import { formatHoursBadge, type CenterWorkerRow, type MatrixDragItem } from "./matrixSchedule";

export interface CenterWorkerMatrixRowProps {
  center: AdminSettingsCenterSummary;
  row: CenterWorkerRow;
  rowIndex: number;
  totalRows: number;
  canReorder: boolean;
  totalHours: number;
  week: CalendarWeek;
  baseWeek?: CalendarWeek;
  highlightDiff: boolean;
  centerByIndex: Map<number, AdminSettingsCenterSummary>;
  conflicts: Set<string>;
  dragState: MatrixDragItem | null;
  dropTarget: MatrixDragItem | null;
  onSetDragState: (item: MatrixDragItem | null) => void;
  onSetDropTarget: (item: MatrixDragItem | null) => void;
  onDropWorker: (sourceWorkerId: string, targetIndex: number) => void;
  onMoveRow: (fromIndex: number, toIndex: number) => void;
  onEditCell: (target: ShiftEditorTarget) => void;
  onRemoveWorker: (centerIndex: number, workerIndex: number) => void;
}

interface WorkerReorderControlsProps {
  rowLabel: string;
  centerLabel: string;
  rowIndex: number;
  totalRows: number;
  onMoveRow: (fromIndex: number, toIndex: number) => void;
}

function WorkerReorderControls(props: WorkerReorderControlsProps) {
  return (
    <>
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
          disabled={props.rowIndex === 0}
          aria-label={`Subir a ${props.rowLabel} en ${props.centerLabel}`}
          title="Subir"
          onClick={() => props.onMoveRow(props.rowIndex, props.rowIndex - 1)}
          class="cursor-pointer px-0.5 text-[10px] leading-none text-stone-400 transition hover:text-stone-800 disabled:cursor-not-allowed disabled:opacity-25"
        >
          ▲
        </button>
        <button
          type="button"
          disabled={props.rowIndex === props.totalRows - 1}
          aria-label={`Bajar a ${props.rowLabel} en ${props.centerLabel}`}
          title="Bajar"
          onClick={() => props.onMoveRow(props.rowIndex, props.rowIndex + 1)}
          class="cursor-pointer px-0.5 text-[10px] leading-none text-stone-400 transition hover:text-stone-800 disabled:cursor-not-allowed disabled:opacity-25"
        >
          ▼
        </button>
      </div>
    </>
  );
}

export function CenterWorkerMatrixRow(props: CenterWorkerMatrixRowProps) {
  const isDragging = () =>
    props.dragState !== null &&
    props.dragState.centerId === props.center.id &&
    props.dragState.workerId === props.row.workerId;

  const isDropOver = () =>
    props.dropTarget !== null &&
    props.dragState !== null &&
    props.dropTarget.centerId === props.center.id &&
    props.dropTarget.workerId === props.row.workerId &&
    props.dragState.workerId !== props.row.workerId;

  const handleDragStart = (event: DragEvent) => {
    const workerId = props.row.workerId;
    if (!props.canReorder || !workerId) return;
    props.onSetDragState({ centerId: props.center.id, workerId });
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", workerId);
    }
  };

  const handleDragOver = (event: DragEvent) => {
    const src = props.dragState;
    const workerId = props.row.workerId;
    if (!src || src.centerId !== props.center.id || !workerId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    props.onSetDropTarget({ centerId: props.center.id, workerId });
  };

  const handleDragLeave = () => {
    const target = props.dropTarget;
    if (target?.centerId === props.center.id && target.workerId === props.row.workerId) {
      props.onSetDropTarget(null);
    }
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    const src = props.dragState;
    props.onSetDragState(null);
    props.onSetDropTarget(null);
    if (!src || src.centerId !== props.center.id || !props.row.workerId) return;
    props.onDropWorker(src.workerId, props.rowIndex);
  };

  const handleDragEnd = () => {
    props.onSetDragState(null);
    props.onSetDropTarget(null);
  };

  return (
    <tr
      draggable={props.canReorder && Boolean(props.row.workerId)}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onDragEnd={handleDragEnd}
      class={`transition hover:bg-stone-50/60 ${isDragging() ? "opacity-50" : ""} ${
        isDropOver() ? "border-t-2 border-t-[#56ab29] bg-[#f2f9ee]/40" : ""
      }`}
    >
      <td class="px-4 py-2">
        <div class="flex items-center gap-1.5">
          <Show when={props.canReorder && Boolean(props.row.workerId)}>
            <WorkerReorderControls
              rowLabel={props.row.label}
              centerLabel={props.center.label}
              rowIndex={props.rowIndex}
              totalRows={props.totalRows}
              onMoveRow={props.onMoveRow}
            />
          </Show>
          <span
            class={`truncate text-xs font-semibold ${
              props.row.deleted ? "text-rose-700 line-through" : "text-stone-900"
            }`}
          >
            {props.row.label}
          </span>
        </div>
      </td>

      <For each={WEEKDAYS}>
        {({ day, label: dayLabel }) => (
          <MatrixShiftCell
            week={props.week}
            baseWeek={props.baseWeek}
            highlightDiff={props.highlightDiff}
            centerIndex={props.center.index}
            centerLabel={props.center.label}
            workerIndex={props.row.workerIndex}
            workerLabel={props.row.label}
            day={day}
            dayLabel={dayLabel}
            centerByIndex={props.centerByIndex}
            conflicts={props.conflicts}
            onEditCell={props.onEditCell}
          />
        )}
      </For>

      <td class="px-3 py-2 text-right">
        <div class="inline-flex items-center justify-end gap-1.5">
          <span class="inline-block rounded-lg bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-stone-700">
            {formatHoursBadge(props.totalHours)}
          </span>
          <button
            type="button"
            title={`Quitar a ${props.row.label} de ${props.center.label} en esta semana`}
            aria-label={`Quitar a ${props.row.label} de ${props.center.label}`}
            onClick={() => props.onRemoveWorker(props.center.index, props.row.workerIndex)}
            class="cursor-pointer rounded-lg p-1 text-xs text-stone-400 transition hover:bg-rose-50 hover:text-rose-700"
          >
            ✕
          </button>
        </div>
      </td>
    </tr>
  );
}
