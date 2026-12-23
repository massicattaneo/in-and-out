import type {
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, createSignal, For } from "solid-js";
import {
  computeWeeklyHoursByWorker,
  computeWorkerDayConflicts,
  type CalendarWeek,
} from "./calendarUtils";
import { CenterMatrixSection } from "./matrix/CenterMatrixSection";
import type { MatrixDragItem } from "./matrix/matrixSchedule";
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

export function CalendarMatrixView(props: CalendarMatrixViewProps) {
  const weeklyHours = createMemo(() => computeWeeklyHoursByWorker(props.week));
  const conflicts = createMemo(() => computeWorkerDayConflicts(props.week));
  const [dragState, setDragState] = createSignal<MatrixDragItem | null>(null);
  const [dropTarget, setDropTarget] = createSignal<MatrixDragItem | null>(null);

  const workerByIndex = createMemo(() => {
    const map = new Map<number, AdminCalendarWorkerOption>();
    for (const worker of props.workers) {
      map.set(worker.index, worker);
    }
    return map;
  });

  const centerByIndex = createMemo(() => {
    const map = new Map<number, AdminSettingsCenterSummary>();
    for (const center of props.allCenters ?? props.centers) {
      map.set(center.index, center);
    }
    return map;
  });

  return (
    <div class="space-y-4">
      <For each={props.centers}>
        {(center) => (
          <CenterMatrixSection
            center={center}
            week={props.week}
            baseWeek={props.baseWeek}
            highlightDiff={props.highlightDiff}
            workerFilter={props.workerFilter}
            workerByIndex={workerByIndex()}
            centerByIndex={centerByIndex()}
            weeklyHours={weeklyHours()}
            conflicts={conflicts()}
            dragState={dragState()}
            dropTarget={dropTarget()}
            reorderingCenterId={props.reorderingCenterId}
            onSetDragState={setDragState}
            onSetDropTarget={setDropTarget}
            onEditCell={props.onEditCell}
            onOpenAddWorker={props.onOpenAddWorker}
            onRemoveWorkerFromCenter={props.onRemoveWorkerFromCenter}
            onReorderWorkers={props.onReorderWorkers}
          />
        )}
      </For>
    </div>
  );
}
