import type {
  DesktopBookingDayShift,
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingsDayResponse,
  DesktopBookingWorker,
} from "@in-and-out/domain";
import { Show } from "solid-js";
import { BookingsGrid } from "../BookingsGrid";

export interface AppointmentsCalendarPaneProps {
  schedule: DesktopBookingsDayResponse | null;
  loading: boolean;
  error: string | null;
  notice: string | null;
  selectedDate: string;
  isWorker: boolean;
  nowMs: number;
  isNarrow: boolean;
  visibleWorkers: DesktopBookingWorker[];
  activeMobileWorkerList: DesktopBookingWorker[];
  mobileWorkerIdx: number;
  dragProcess: DesktopBookingProcess | null;
  draggingEvent: DesktopBookingEvent | null;
  onRetry: () => void;
  onDismissNotice: () => void;
  onPrevMobileWorker: () => void;
  onNextMobileWorker: () => void;
  onDragEventStart: (ev: DesktopBookingEvent) => void;
  onDragEndAll: () => void;
  onSelectRange: (workerId: string, startHour: number, endHour: number) => void;
  onDropTemplate: (
    worker: DesktopBookingWorker,
    hour: number,
    template: DesktopBookingProcess,
  ) => void;
  onDropEvent: (worker: DesktopBookingWorker, hour: number, ev: DesktopBookingEvent) => void;
  onEventClick: (ev: DesktopBookingEvent) => void;
  onEventDoubleClick: (ev: DesktopBookingEvent) => void;
  onNoteClick: (worker: DesktopBookingWorker, existing: DesktopBookingEvent | null) => void;
  onExceptionClick: (
    worker: DesktopBookingWorker,
    shift: DesktopBookingDayShift | undefined,
  ) => void;
}

export function AppointmentsCalendarPane(props: AppointmentsCalendarPaneProps) {
  return (
    <section aria-label="Calendario de citas" class="flex min-h-0 min-w-0 flex-1 flex-col p-2.5">
      <Show when={props.error}>
        {(err) => (
          <div class="mb-2 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <Show when={props.notice}>
        {(msg) => (
          <div
            role="status"
            class="mb-2 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            <span>{msg()}</span>
            <button
              type="button"
              onClick={() => props.onDismissNotice()}
              class="cursor-pointer text-rose-700 hover:text-rose-950"
            >
              ✕
            </button>
          </div>
        )}
      </Show>

      <Show
        when={!props.loading && props.schedule}
        fallback={
          <div class="flex flex-1 items-center justify-center rounded-xl border border-stone-200/80 bg-white text-sm text-stone-500">
            Cargando citas...
          </div>
        }
      >
        {(schedule) => (
          <>
            {/* Mobile worker switcher (< md) */}
            <Show when={props.isNarrow && props.visibleWorkers.length > 1}>
              <div class="mb-2 flex items-center justify-between rounded-lg border border-stone-200 bg-white px-2.5 py-1.5">
                <button
                  type="button"
                  aria-label="Trabajadora anterior"
                  onClick={() => props.onPrevMobileWorker()}
                  class="cursor-pointer rounded px-2 py-0.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                >
                  ‹
                </button>
                <span class="text-xs font-semibold text-stone-900">
                  {props.visibleWorkers[props.mobileWorkerIdx]?.label ?? ""}
                </span>
                <button
                  type="button"
                  aria-label="Siguiente trabajadora"
                  onClick={() => props.onNextMobileWorker()}
                  class="cursor-pointer rounded px-2 py-0.5 text-sm font-bold text-stone-700 hover:bg-stone-100"
                >
                  ›
                </button>
              </div>
            </Show>

            <div class="flex min-h-0 flex-1">
              <BookingsGrid
                dayData={schedule()}
                workers={props.isNarrow ? props.activeMobileWorkerList : props.visibleWorkers}
                dateStr={props.selectedDate}
                isWorker={props.isWorker}
                nowMs={props.nowMs}
                dragProcess={props.dragProcess}
                draggingEvent={props.draggingEvent}
                onDragEventStart={(ev) => props.onDragEventStart(ev)}
                onDragEndAll={() => props.onDragEndAll()}
                onSelectRange={(workerId, startHour, endHour) =>
                  props.onSelectRange(workerId, startHour, endHour)
                }
                onDropProcess={(worker, hour, template) =>
                  props.onDropTemplate(worker, hour, template)
                }
                onDropEvent={(worker, hour, ev) => props.onDropEvent(worker, hour, ev)}
                onEventClick={(ev) => props.onEventClick(ev)}
                onEventDoubleClick={(ev) => props.onEventDoubleClick(ev)}
                onNoteClick={(worker, existing) => props.onNoteClick(worker, existing)}
                onExceptionClick={(worker, shift) => props.onExceptionClick(worker, shift)}
              />
            </div>
          </>
        )}
      </Show>
    </section>
  );
}
