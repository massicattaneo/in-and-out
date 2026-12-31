import type {
  DesktopBookingEvent,
  DesktopBookingWorker,
  DesktopClientSummary,
  LegacyCenterId,
} from "@in-and-out/domain";

export interface NoteModalTarget {
  worker: DesktopBookingWorker;
  existing: DesktopBookingEvent | null;
}

export interface ExceptionModalTarget {
  worker: DesktopBookingWorker;
  centerIndex: number;
  from: number;
  to: number;
}

export interface CashModalLaunchState {
  open: boolean;
  bookingId?: string;
  client: DesktopClientSummary | null;
  amount: number | undefined;
  description: string;
  cart: string[];
  centerId: LegacyCenterId;
}

export interface AppointmentEditorRouteParams {
  dateStr: string;
  workerId: string;
  eventId: string;
  startMs: number;
  endMs: number;
  duration: number;
  processId?: number;
  summary?: string;
  treatmentQuery?: string;
}
