import { For } from "solid-js";
import { WORKING_HOUR_SLOTS } from "../appointmentUtils";
import { COLUMN_HEADER_TOTAL, isHourInRange, type SlotTimeRange } from "./bookingGridMetrics";

export interface GridTimeAxisProps {
  slotHeight: number;
  currentSelectionRange: SlotTimeRange | null;
  hoverRange: SlotTimeRange | null;
}

export function GridTimeAxis(props: GridTimeAxisProps) {
  return (
    <div class="sticky left-0 z-[92] w-[52px] shrink-0 border-r border-stone-200 bg-white">
      <div style={{ height: `${COLUMN_HEADER_TOTAL}px` }} class="border-b border-stone-200" />
      <For each={WORKING_HOUR_SLOTS}>
        {(slot) => {
          const isHourMark = Math.round(slot.decimalHour) === slot.decimalHour;
          const isSelectedRow = () =>
            isHourInRange(slot.decimalHour, props.currentSelectionRange) ||
            isHourInRange(slot.decimalHour, props.hoverRange);
          return (
            <div
              style={{
                height: `${props.slotHeight}px`,
                "background-color": isSelectedRow() ? "#d6d3d1" : undefined,
              }}
              class={`relative flex items-center justify-end pr-1.5 text-[11px] text-stone-600 tabular-nums ${
                isHourMark ? "border-t border-stone-400" : "border-t border-stone-200"
              }`}
            >
              {slot.label}
            </div>
          );
        }}
      </For>
    </div>
  );
}
