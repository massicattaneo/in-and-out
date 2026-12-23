import type { AdminSettingsCenterSummary } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDecimalHour, isCellDifferentFromBase, type CalendarWeek } from "../calendarUtils";
import type { ShiftEditorTarget } from "../ShiftEditorModal";
import { getWorkerOtherCentersForDay, getWorkerSlotsInCenterForDay } from "./matrixSchedule";

export interface MatrixShiftCellProps {
  week: CalendarWeek;
  baseWeek?: CalendarWeek;
  highlightDiff: boolean;
  centerIndex: number;
  centerLabel: string;
  workerIndex: number;
  workerLabel: string;
  day: number;
  dayLabel: string;
  centerByIndex: Map<number, AdminSettingsCenterSummary>;
  conflicts: Set<string>;
  onEditCell: (target: ShiftEditorTarget) => void;
}

function resolveCellButtonClass(params: {
  hasConflict: boolean;
  isDiff: boolean;
  hasSlots: boolean;
}): string {
  if (params.hasConflict) {
    return "border-rose-400 bg-rose-50 text-rose-800 hover:bg-rose-100";
  }
  if (params.isDiff) {
    return "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100";
  }
  if (params.hasSlots) {
    return "border-stone-200 bg-stone-50/80 text-stone-800 hover:border-[#56ab29] hover:bg-[#f2f9ee]";
  }
  return "border-transparent bg-transparent text-stone-400 hover:border-dashed hover:border-stone-300 hover:bg-stone-50";
}

export function MatrixShiftCell(props: MatrixShiftCellProps) {
  const slots = () =>
    getWorkerSlotsInCenterForDay({
      week: props.week,
      centerIndex: props.centerIndex,
      workerIndex: props.workerIndex,
      day: props.day,
    });

  const otherCenters = () =>
    getWorkerOtherCentersForDay({
      week: props.week,
      centerByIndex: props.centerByIndex,
      centerIndex: props.centerIndex,
      workerIndex: props.workerIndex,
      day: props.day,
    });

  const hasConflict = () => props.conflicts.has(`${props.workerIndex}:${props.day}`);

  const isDiff = () =>
    props.highlightDiff &&
    isCellDifferentFromBase(
      props.week,
      props.baseWeek,
      props.centerIndex,
      props.workerIndex,
      props.day,
    );

  const openEditor = () => {
    const currentSlots = slots();
    const first = currentSlots[0];
    props.onEditCell({
      centerIndex: props.centerIndex,
      centerLabel: props.centerLabel,
      workerIndex: props.workerIndex,
      workerLabel: props.workerLabel,
      day: props.day,
      initialFrom: first?.from ?? 9.5,
      initialTo: first?.to ?? 18,
      hasExistingSlot: currentSlots.length > 0,
    });
  };

  return (
    <td class="px-1.5 py-1.5 text-center">
      <button
        type="button"
        aria-label={`${props.workerLabel} ${props.centerLabel} ${props.dayLabel}`}
        onClick={openEditor}
        class={`group flex min-h-9 w-full cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1 transition ${resolveCellButtonClass(
          {
            hasConflict: hasConflict(),
            isDiff: isDiff(),
            hasSlots: slots().length > 0,
          },
        )}`}
      >
        <Show
          when={slots().length > 0}
          fallback={
            <Show
              when={otherCenters().length > 0}
              fallback={<span class="text-xs text-stone-300 group-hover:text-[#56ab29]">—</span>}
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
                {formatDecimalHour(slot.from)}–{formatDecimalHour(slot.to)}
              </span>
            )}
          </For>
          <Show when={hasConflict()}>
            <span class="text-[9px] font-bold text-rose-700 uppercase">Conflicto</span>
          </Show>
        </Show>
      </button>
    </td>
  );
}
