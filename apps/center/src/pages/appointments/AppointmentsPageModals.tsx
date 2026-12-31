import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopBookingEvent,
  DesktopBookingsDayResponse,
  DesktopBookingWorker,
} from "@in-and-out/domain";
import { CashEntryModal } from "../CashEntryModal";
import { AppointmentDetailMenuModal } from "./AppointmentDetailMenuModal";
import { DeleteAppointmentModal } from "./DeleteAppointmentModal";
import { WorkerDayNoteModal } from "./WorkerDayNoteModal";
import { WorkerHolidaysModal } from "./WorkerHolidaysModal";
import { WorkerScheduleExceptionModal } from "./WorkerScheduleExceptionModal";
import type {
  CashModalLaunchState,
  ExceptionModalTarget,
  NoteModalTarget,
} from "./appointmentTypes";

export interface AppointmentsPageModalsProps {
  desktopClient: DesktopApiClient;
  selectedDate: string;
  schedule: DesktopBookingsDayResponse | null;
  menuEvent: DesktopBookingEvent | null;
  menuWorker: DesktopBookingWorker | null;
  noteModal: NoteModalTarget | null;
  exceptionModal: ExceptionModalTarget | null;
  holidayModalWorker: DesktopBookingWorker | null;
  deleteTarget: DesktopBookingEvent | null;
  cashModalState: CashModalLaunchState | null;
  onCloseMenu: () => void;
  onOpenClient: (clientId: string) => void;
  onPayEvent: (ev: DesktopBookingEvent) => void;
  onEditEvent: (ev: DesktopBookingEvent) => void;
  onRequestDeleteEvent: (ev: DesktopBookingEvent) => void;
  onCloseNote: () => void;
  onCloseException: () => void;
  onCloseHolidays: () => void;
  onCloseDelete: () => void;
  onCloseCash: () => void;
  onReloadDay: () => Promise<void>;
  onNotice: (message: string) => void;
}

function AppointmentCashEntryModal(props: {
  cashModalState: CashModalLaunchState | null;
  selectedDate: string;
  schedule: DesktopBookingsDayResponse | null;
  desktopClient: DesktopApiClient;
  onCloseCash: () => void;
  onReloadDay: () => Promise<void>;
}) {
  return (
    <CashEntryModal
      open={Boolean(props.cashModalState?.open)}
      mode="create"
      selectedDate={props.selectedDate}
      client={props.cashModalState?.client ?? null}
      initialAmount={props.cashModalState?.amount}
      initialDescription={props.cashModalState?.description}
      initialCart={props.cashModalState?.cart}
      initialCenterId={props.cashModalState?.centerId}
      bookingId={props.cashModalState?.bookingId}
      editableCenters={props.schedule?.editableCenters ?? []}
      desktopClient={props.desktopClient}
      onClose={() => props.onCloseCash()}
      onSaved={() => {
        props.onCloseCash();
        void props.onReloadDay();
      }}
    />
  );
}

export function AppointmentsPageModals(props: AppointmentsPageModalsProps) {
  return (
    <>
      <AppointmentDetailMenuModal
        event={props.menuEvent}
        worker={props.menuWorker}
        treatments={props.schedule?.treatments ?? []}
        onClose={() => props.onCloseMenu()}
        onOpenClient={(cid) => props.onOpenClient(cid)}
        onPayEvent={(ev) => props.onPayEvent(ev)}
        onEditEvent={(ev) => props.onEditEvent(ev)}
        onDeleteEvent={(ev) => props.onRequestDeleteEvent(ev)}
      />

      <WorkerDayNoteModal
        target={props.noteModal}
        selectedDate={props.selectedDate}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseNote()}
        onSaved={() => props.onReloadDay()}
        onError={(msg) => props.onNotice(msg)}
      />

      <WorkerScheduleExceptionModal
        target={props.exceptionModal}
        calendarId={props.schedule?.calendarId}
        selectedDate={props.selectedDate}
        centers={props.schedule?.centers ?? []}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseException()}
        onSaved={() => props.onReloadDay()}
      />

      <WorkerHolidaysModal
        worker={props.holidayModalWorker}
        schedule={props.schedule}
        selectedDate={props.selectedDate}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseHolidays()}
        onSaved={() => props.onReloadDay()}
        onConflict={(msg) => props.onNotice(msg)}
      />

      <DeleteAppointmentModal
        target={props.deleteTarget}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseDelete()}
        onDeleted={() => props.onReloadDay()}
        onError={(msg) => props.onNotice(msg)}
      />

      <AppointmentCashEntryModal
        cashModalState={props.cashModalState}
        selectedDate={props.selectedDate}
        schedule={props.schedule}
        desktopClient={props.desktopClient}
        onCloseCash={props.onCloseCash}
        onReloadDay={props.onReloadDay}
      />
    </>
  );
}
