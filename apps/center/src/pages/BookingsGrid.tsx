import type {
  DesktopBookingDayShift,
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingsDayResponse,
  DesktopBookingWorker,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { BookingEventTooltip } from "./bookingsGrid/BookingEventTooltip";
import {
  createBookingTooltipState,
  createGridSelectionState,
} from "./bookingsGrid/bookingGridInteraction";
import {
  computeAvailableSlotKeys,
  computeRedLineTopPx,
  computeSlotHeightForContainer,
} from "./bookingsGrid/bookingGridMetrics";
import { GridTimeAxis } from "./bookingsGrid/GridTimeAxis";
import { WorkerScheduleColumn } from "./bookingsGrid/WorkerScheduleColumn";

export interface BookingsGridProps {
  dayData: DesktopBookingsDayResponse;
  workers: readonly DesktopBookingWorker[];
  dateStr: string;
  isWorker: boolean;
  nowMs: number;
  selectionEvent?: DesktopBookingEvent | null;
  dragProcess?: DesktopBookingProcess | null;
  draggingEvent?: DesktopBookingEvent | null;
  onDragEventStart?: (event: DesktopBookingEvent) => void;
  onDragEndAll?: () => void;
  onSelectRange: (workerId: string, startHour: number, endHour: number) => void;
  onDropProcess?: (
    worker: DesktopBookingWorker,
    decimalHour: number,
    proc: DesktopBookingProcess,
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

export function BookingsGrid(props: BookingsGridProps) {
  let containerRef: HTMLDivElement | undefined;
  const [slotHeight, setSlotHeight] = createSignal(16);

  const selection = createGridSelectionState({
    isWorker: () => props.isWorker,
    hasActiveDrag: () => Boolean(props.dragProcess || props.draggingEvent),
    onSelectRange: (workerId, startHour, endHour) =>
      props.onSelectRange(workerId, startHour, endHour),
  });

  const tooltip = createBookingTooltipState(() =>
    Boolean(
      props.draggingEvent ||
      props.dragProcess ||
      selection.isPointerSelecting() ||
      props.selectionEvent,
    ),
  );

  onMount(() => {
    const updateHeight = () => {
      if (!containerRef) return;
      const nextHeight = computeSlotHeightForContainer(containerRef.clientHeight);
      if (nextHeight !== null) setSlotHeight(nextHeight);
    };
    updateHeight();
    if (typeof ResizeObserver !== "undefined" && containerRef) {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(containerRef);
      onCleanup(() => observer.disconnect());
    }
  });

  const centerByIndex = createMemo(() => {
    const map = new Map<number, DesktopBookingsDayResponse["centers"][number]>();
    for (const c of props.dayData.centers) map.set(c.index, c);
    return map;
  });

  const treatmentTitleById = createMemo(() => {
    const map = new Map<string, string>();
    for (const t of props.dayData.treatments) map.set(t.id, t.title);
    return map;
  });

  const availableSlotKeys = createMemo(() =>
    computeAvailableSlotKeys({
      dateStr: props.dateStr,
      daySchedule: props.dayData,
      dragBookingType: props.dragProcess,
    }),
  );

  const redLineTopPx = createMemo(() =>
    computeRedLineTopPx({
      dateStr: props.dateStr,
      nowMs: props.nowMs,
      slotHeight: slotHeight(),
    }),
  );

  return (
    <div
      ref={containerRef}
      onScroll={tooltip.hideTooltip}
      onDragLeave={(e) => {
        if (
          !selection.isPointerSelecting() &&
          !e.currentTarget.contains(e.relatedTarget as Node | null)
        ) {
          selection.clearSelection();
        }
      }}
      class="isolate flex h-full min-h-0 w-full flex-1 overflow-auto rounded-xl border border-stone-200/80 bg-white shadow-xs select-none"
    >
      <div class="relative flex w-full min-w-0 text-xs">
        <GridTimeAxis
          slotHeight={slotHeight()}
          currentSelectionRange={selection.currentSelectionRange()}
          hoverRange={selection.hoverRange()}
        />

        <Show when={redLineTopPx() !== null}>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute right-0 left-[52px] z-[91] border-t-2 border-rose-500/90"
            style={{ top: `${redLineTopPx()}px` }}
          >
            <span class="absolute -top-[5px] -left-1 h-2 w-2 rounded-full bg-rose-500" />
          </div>
        </Show>

        <Show
          when={props.workers.length > 0}
          fallback={
            <div class="flex flex-1 items-center justify-center p-8 text-sm text-stone-500">
              No hay columnas visibles para los centros seleccionados.
            </div>
          }
        >
          <div class="flex min-w-0 flex-1">
            <For each={props.workers}>
              {(worker) => (
                <WorkerScheduleColumn
                  worker={worker}
                  daySchedule={props.dayData}
                  centerByIndex={centerByIndex()}
                  treatmentTitleById={treatmentTitleById()}
                  availableSlotKeys={availableSlotKeys()}
                  slotHeight={slotHeight()}
                  isWorker={props.isWorker}
                  selectionEvent={props.selectionEvent}
                  dragBookingType={props.dragProcess}
                  draggingEvent={props.draggingEvent}
                  selection={selection}
                  tooltip={tooltip}
                  onDragEventStart={props.onDragEventStart}
                  onDragEndAll={props.onDragEndAll}
                  onDropBookingType={props.onDropProcess}
                  onDropEvent={props.onDropEvent}
                  onEventClick={props.onEventClick}
                  onEventDoubleClick={props.onEventDoubleClick}
                  onNoteClick={props.onNoteClick}
                  onExceptionClick={props.onExceptionClick}
                />
              )}
            </For>
          </div>
        </Show>
      </div>

      <BookingEventTooltip
        tooltip={tooltip.tooltip()}
        position={tooltip.tooltipPosition()}
        treatmentTitleById={treatmentTitleById()}
      />
    </div>
  );
}
