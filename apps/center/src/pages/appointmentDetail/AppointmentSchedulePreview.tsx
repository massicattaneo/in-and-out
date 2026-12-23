import type { DesktopBookingEvent, DesktopBookingsDayResponse } from "@in-and-out/domain";
import { BookingsGrid } from "../BookingsGrid";
import { resolveWorkerShiftColor } from "./appointmentDraft";

export interface AppointmentSchedulePreviewProps {
  daySchedule: DesktopBookingsDayResponse;
  worker: DesktopBookingsDayResponse["workers"][number] | null;
  bookDate: string;
  booking: DesktopBookingEvent;
  onSelectRange: (startHour: number, endHour: number) => void;
}

export function AppointmentSchedulePreview(props: AppointmentSchedulePreviewProps) {
  const shiftColor = () => resolveWorkerShiftColor(props.daySchedule, props.worker);

  return (
    <div class="flex min-h-[420px] min-w-0 flex-1 flex-col gap-1.5 lg:min-h-0">
      <div class="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200/80 bg-white px-3 py-1.5 text-[11px] text-stone-600 shadow-xs">
        <span class="inline-flex items-center gap-1.5">
          <span
            class="inline-block h-3 w-3 rounded border border-stone-300"
            style={{ "background-color": shiftColor() }}
          />
          <span>Libre</span>
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="process-color-disabled inline-block h-3 w-3 rounded border border-stone-400" />
          <span>Ocupado</span>
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span
            class={`inline-block h-3 w-3 rounded border border-stone-900 process-color-${props.booking.resolvedProcessId}`}
          />
          <span>Cita actual</span>
        </span>
      </div>
      <BookingsGrid
        dayData={props.daySchedule}
        workers={props.worker ? [props.worker] : []}
        dateStr={props.bookDate}
        isWorker={false}
        nowMs={Date.now()}
        selectionEvent={props.booking}
        onSelectRange={(_, startHour, endHour) => props.onSelectRange(startHour, endHour)}
      />
    </div>
  );
}
