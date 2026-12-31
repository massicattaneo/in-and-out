import type {
  DesktopBookingDayShift,
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingsDayResponse,
  DesktopBookingWorker,
} from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { CLOSURE_TYPE_LABELS, WORKING_HOUR_SLOTS } from "../appointmentUtils";
import { BookingEventBlock } from "./BookingEventBlock";
import type { BookingTooltipState, GridSelectionState } from "./bookingGridInteraction";
import {
  computeDragPreviewEndHour,
  DAY_NOTE_PROCESS_ID,
  isHourInRange,
  NOTE_HEIGHT,
  WORKER_HEADER_HEIGHT,
} from "./bookingGridMetrics";

export interface WorkerScheduleColumnProps {
  worker: DesktopBookingWorker;
  daySchedule: DesktopBookingsDayResponse;
  centerByIndex: Map<number, DesktopBookingsDayResponse["centers"][number]>;
  treatmentTitleById: Map<string, string>;
  availableSlotKeys: Set<string>;
  slotHeight: number;
  isWorker: boolean;
  selectionEvent?: DesktopBookingEvent | null;
  dragBookingType?: DesktopBookingProcess | null;
  draggingEvent?: DesktopBookingEvent | null;
  selection: GridSelectionState;
  tooltip: BookingTooltipState;
  onDragEventStart?: (event: DesktopBookingEvent) => void;
  onDragEndAll?: () => void;
  onDropBookingType?: (
    worker: DesktopBookingWorker,
    decimalHour: number,
    bookingType: DesktopBookingProcess,
  ) => void;
  onDropEvent?: (
    targetWorker: DesktopBookingWorker,
    decimalHour: number,
    event: DesktopBookingEvent,
  ) => void;
  onEventClick?: (event: DesktopBookingEvent, anchorEl: HTMLElement) => void;
  onEventDoubleClick?: (event: DesktopBookingEvent) => void;
  onNoteClick?: (worker: DesktopBookingWorker, existingNote: DesktopBookingEvent | null) => void;
  onExceptionClick?: (
    worker: DesktopBookingWorker,
    shift: DesktopBookingDayShift | undefined,
  ) => void;
}

const WAITING_LIST_CLOCK_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48' fill='none' stroke='rgba(15,23,42,0.1)' stroke-width='1.35' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='6.5'/><path d='M12 8.5v3.5l2.5 1.5'/><circle cx='36' cy='36' r='6.5'/><path d='M36 32.5v3.5l2.5 1.5'/></svg>";

const WAITING_LIST_PATTERN_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(WAITING_LIST_CLOCK_SVG)}")`;

function resolveSlotBackgroundColor(params: {
  disabled: boolean;
  isSelected: boolean;
  isAvailableForDrag: boolean;
  isWaitingList: boolean;
  centerColor: string | undefined;
}): string {
  if (params.disabled) return "#ffffff";
  if (params.isSelected) return "#aaaaaa";
  if (params.isAvailableForDrag) return "#fef08a";
  if (params.isWaitingList) return "transparent";
  return params.centerColor ? `${params.centerColor}88` : "#f5f5f4";
}

function resolveSlotBorderClass(disabled: boolean, isHourMark: boolean): string {
  if (disabled) return "pointer-events-none border-t border-white";
  return isHourMark ? "border-t border-stone-300/95" : "border-t border-stone-200/70";
}

function WorkerSlotTrack(props: {
  worker: DesktopBookingWorker;
  shift: DesktopBookingDayShift | undefined;
  centerColor: string | undefined;
  availableSlotKeys: Set<string>;
  slotHeight: number;
  isWorker: boolean;
  dragBookingType?: DesktopBookingProcess | null;
  draggingEvent?: DesktopBookingEvent | null;
  selection: GridSelectionState;
  onDropBookingType?: (
    worker: DesktopBookingWorker,
    decimalHour: number,
    bookingType: DesktopBookingProcess,
  ) => void;
  onDropEvent?: (
    targetWorker: DesktopBookingWorker,
    decimalHour: number,
    event: DesktopBookingEvent,
  ) => void;
  onDragEndAll?: () => void;
}) {
  const trackStyle = () =>
    props.worker.isWaitingList
      ? {
          "background-color": props.centerColor ? `${props.centerColor}88` : "#f5f5f4",
          "background-image": WAITING_LIST_PATTERN_IMAGE,
          "background-size": "48px 48px",
        }
      : undefined;

  return (
    <div
      style={trackStyle()}
      onPointerLeave={() => {
        if (!props.isWorker) props.selection.setHoverHour(null);
      }}
      onPointerUp={() => {
        if (!props.isWorker) props.selection.finishPointerSelection(props.worker.id);
      }}
      onDragLeave={(e) => {
        if (
          !props.selection.isPointerSelecting() &&
          !e.currentTarget.contains(e.relatedTarget as Node | null)
        ) {
          props.selection.clearSelection();
        }
      }}
    >
      <For each={WORKING_HOUR_SLOTS}>
        {(slot) => {
          const slotDisabled = () => {
            const s = props.shift;
            if (!s) return true;
            return slot.decimalHour < s.from || slot.decimalHour >= s.to;
          };

          const isSelected = () =>
            props.selection.selection()?.workerId === props.worker.id &&
            isHourInRange(slot.decimalHour, props.selection.currentSelectionRange());

          const bgColor = () =>
            resolveSlotBackgroundColor({
              disabled: slotDisabled(),
              isSelected: isSelected(),
              isAvailableForDrag: Boolean(
                props.dragBookingType &&
                props.availableSlotKeys.has(`${props.worker.index}:${slot.decimalHour}`),
              ),
              isWaitingList: props.worker.isWaitingList,
              centerColor: props.centerColor,
            });

          const isHourMark = Math.round(slot.decimalHour) === slot.decimalHour;

          return (
            <div
              data-hour={slot.decimalHour}
              data-worker-id={props.worker.id}
              data-disabled={slotDisabled() ? "true" : "false"}
              style={{
                height: `${props.slotHeight}px`,
                "background-color": bgColor(),
              }}
              class={resolveSlotBorderClass(slotDisabled(), isHourMark)}
              onPointerDown={(e) => {
                if (props.isWorker || slotDisabled() || e.button !== 0) return;
                props.selection.startPointerSelection(props.worker.id, slot.decimalHour);
              }}
              onPointerMove={() => {
                if (props.isWorker || slotDisabled()) return;
                props.selection.setHoverHour(slot.decimalHour);
                props.selection.updatePointerSelectionEnd(props.worker.id, slot.decimalHour);
              }}
              onDragOver={(e) => {
                if (props.isWorker || slotDisabled()) return;
                e.preventDefault();
                const endHour = computeDragPreviewEndHour({
                  decimalHour: slot.decimalHour,
                  dragBookingType: props.dragBookingType,
                  draggingEvent: props.draggingEvent,
                });
                props.selection.setDragSelection(props.worker.id, slot.decimalHour, endHour);
              }}
              onDrop={(e) => {
                if (props.isWorker || slotDisabled()) return;
                e.preventDefault();
                const bookingType = props.dragBookingType;
                const dragEv = props.draggingEvent;
                props.selection.clearSelection();
                if (bookingType) {
                  props.onDropBookingType?.(props.worker, slot.decimalHour, bookingType);
                } else if (dragEv) {
                  props.onDropEvent?.(props.worker, slot.decimalHour, dragEv);
                }
                props.onDragEndAll?.();
              }}
            />
          );
        }}
      </For>
    </div>
  );
}

export function WorkerScheduleColumn(props: WorkerScheduleColumnProps) {
  const shift = createMemo(() =>
    props.daySchedule.dayShifts.find((s) => s.workerIndex === props.worker.index),
  );
  const center = createMemo(() => {
    const idx = shift()?.centerIndex;
    return idx !== undefined ? props.centerByIndex.get(idx) : undefined;
  });
  const isWorking = createMemo(() => {
    const s = shift();
    return Boolean(s && s.to > s.from);
  });

  const workerBookings = createMemo(() =>
    props.daySchedule.bookings.filter(
      (b) => b.workerId === props.worker.id && b.id !== props.selectionEvent?.id,
    ),
  );
  const noteEvent = createMemo(
    () => workerBookings().find((b) => b.processId === DAY_NOTE_PROCESS_ID) ?? null,
  );
  const events = createMemo(() => {
    const base = workerBookings().filter((b) => b.processId !== DAY_NOTE_PROCESS_ID);
    if (props.selectionEvent && props.selectionEvent.workerId === props.worker.id) {
      return [...base, props.selectionEvent];
    }
    return base;
  });

  return (
    <div
      data-worker-column={props.worker.id}
      class="relative min-w-0 flex-1 border-r border-stone-300 last:border-r-0"
    >
      {/* Day notes top cell */}
      <button
        type="button"
        disabled={props.isWorker}
        title={noteEvent()?.summary || "No hay notas"}
        onClick={() => props.onNoteClick?.(props.worker, noteEvent())}
        style={{ height: `${NOTE_HEIGHT}px` }}
        class={`block w-full truncate px-1.5 text-left text-[11px] font-medium transition ${
          props.isWorker ? "cursor-default" : "cursor-pointer hover:bg-stone-100"
        } ${noteEvent() ? "text-rose-600" : "text-stone-400"}`}
      >
        {noteEvent() ? noteEvent()!.summary : "NOTAS"}
      </button>

      {/* Worker Header */}
      <button
        type="button"
        disabled={props.isWorker}
        title={props.isWorker ? "" : "Haz clic para modificar el horario"}
        onClick={() => props.onExceptionClick?.(props.worker, shift())}
        style={{ height: `${WORKER_HEADER_HEIGHT}px` }}
        class={`flex w-full items-center justify-between gap-1 px-1.5 text-left text-xs font-semibold text-white ${
          props.worker.isWaitingList
            ? props.isWorker
              ? "cursor-default bg-slate-600"
              : "cursor-pointer bg-slate-600 hover:bg-slate-700"
            : props.isWorker
              ? "cursor-default bg-[#56ab29]"
              : "cursor-pointer bg-[#56ab29] hover:bg-[#4b9823]"
        }`}
      >
        <span class="flex min-w-0 items-center gap-1">
          <Show when={props.worker.isWaitingList}>
            <svg
              viewBox="0 0 20 20"
              class="h-3.5 w-3.5 shrink-0 opacity-85"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-13a.75.75 0 0 0-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 0 0 0-1.5h-3.25V5Z"
                clip-rule="evenodd"
              />
            </svg>
          </Show>
          <span class="truncate">{props.worker.label}</span>
        </span>
        <Show when={shift()?.hasException}>
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 shrink-0"
            fill="currentColor"
            aria-label="Horario modificado"
          >
            <path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14a2 2 0 0 0 2 2h7v-2H5V8h14v4h2V5c0-1.1-.9-2-2-2zm-2.3 11.35 1-1a.996.996 0 0 1 1.41 0l1.54 1.54c.39.39.39 1.02 0 1.41l-1 1-2.95-2.95zm-1.06 1.06-4.64 4.64V23h2.95l4.64-4.64-2.95-2.95z" />
          </svg>
        </Show>
      </button>

      {/* Closure vertical label when not working */}
      <Show when={!isWorking() && shift()?.closureType}>
        {(closureType) => (
          <div class="pointer-events-none relative w-full">
            <div
              class="absolute top-2 left-1.5 z-10 text-xs font-semibold tracking-widest text-stone-700"
              style={{
                "writing-mode": "vertical-lr",
                "text-orientation": "upright",
              }}
            >
              {CLOSURE_TYPE_LABELS[closureType()]}
            </div>
          </div>
        )}
      </Show>

      <WorkerSlotTrack
        worker={props.worker}
        shift={shift()}
        centerColor={center()?.color}
        availableSlotKeys={props.availableSlotKeys}
        slotHeight={props.slotHeight}
        isWorker={props.isWorker}
        dragBookingType={props.dragBookingType}
        draggingEvent={props.draggingEvent}
        selection={props.selection}
        onDropBookingType={props.onDropBookingType}
        onDropEvent={props.onDropEvent}
        onDragEndAll={props.onDragEndAll}
      />

      <For each={events()}>
        {(ev) => (
          <BookingEventBlock
            event={ev}
            workerLabel={props.worker.label}
            workerBookings={workerBookings()}
            treatmentTitleById={props.treatmentTitleById}
            slotHeight={props.slotHeight}
            isWorker={props.isWorker}
            selectionEvent={props.selectionEvent}
            onScheduleTooltip={props.tooltip.scheduleTooltip}
            onHideTooltip={props.tooltip.hideTooltip}
            onClearSelection={props.selection.clearSelection}
            onDragEventStart={props.onDragEventStart}
            onDragEndAll={props.onDragEndAll}
            onEventClick={props.onEventClick}
            onEventDoubleClick={props.onEventDoubleClick}
          />
        )}
      </For>
    </div>
  );
}
