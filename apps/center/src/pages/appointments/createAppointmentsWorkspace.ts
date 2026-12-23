import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  adminMadridHourToUtcMs,
  type DesktopBookingDayShift,
  type DesktopBookingEvent,
  type DesktopBookingProcess,
  type DesktopBookingWorker,
} from "@in-and-out/domain";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, type Accessor } from "solid-js";
import { NEW_EVENT_ID } from "../appointmentUtils";
import {
  applyDroppedBookingTemplate,
  buildAppointmentEditorUrl,
  buildCashModalLaunchState,
  rescheduleBookingEvent,
} from "./appointmentMutations";
import type {
  CashModalLaunchState,
  ExceptionModalTarget,
  NoteModalTarget,
} from "./appointmentTypes";
import { createAppointmentsDayState } from "./createAppointmentsDayState";

function createAppointmentsOverlaySignals() {
  const [dragProcess, setDragProcess] = createSignal<DesktopBookingProcess | null>(null);
  const [draggingEvent, setDraggingEvent] = createSignal<DesktopBookingEvent | null>(null);
  const [menuEvent, setMenuEvent] = createSignal<DesktopBookingEvent | null>(null);
  const [noteModal, setNoteModal] = createSignal<NoteModalTarget | null>(null);
  const [exceptionModal, setExceptionModal] = createSignal<ExceptionModalTarget | null>(null);
  const [holidayModalWorker, setHolidayModalWorker] = createSignal<DesktopBookingWorker | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = createSignal<DesktopBookingEvent | null>(null);
  const [cashModalState, setCashModalState] = createSignal<CashModalLaunchState | null>(null);

  const isAnyModalOpen = () =>
    Boolean(
      menuEvent() ||
      noteModal() ||
      exceptionModal() ||
      holidayModalWorker() ||
      deleteTarget() ||
      cashModalState()?.open,
    );

  const isInteractionActive = () =>
    isAnyModalOpen() || Boolean(dragProcess()) || Boolean(draggingEvent());

  return {
    dragProcess,
    setDragProcess,
    draggingEvent,
    setDraggingEvent,
    menuEvent,
    setMenuEvent,
    noteModal,
    setNoteModal,
    exceptionModal,
    setExceptionModal,
    holidayModalWorker,
    setHolidayModalWorker,
    deleteTarget,
    setDeleteTarget,
    cashModalState,
    setCashModalState,
    isAnyModalOpen,
    isInteractionActive,
  };
}

type OverlaySignals = ReturnType<typeof createAppointmentsOverlaySignals>;
type DayState = ReturnType<typeof createAppointmentsDayState>;

function createCalendarInteractionHandlers(params: {
  desktopClient: Accessor<DesktopApiClient>;
  dayState: DayState;
  overlays: OverlaySignals;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const handleSelectRange = (workerId: string, startHour: number, endHour: number) => {
    const dateStr = params.dayState.selectedDate();
    params.navigate(
      buildAppointmentEditorUrl({
        dateStr,
        workerId,
        eventId: NEW_EVENT_ID,
        startMs: adminMadridHourToUtcMs(dateStr, startHour),
        endMs: adminMadridHourToUtcMs(dateStr, endHour),
        duration: Math.max(0.25, endHour - startHour),
        processId: 98,
      }),
    );
  };

  const handleDropTemplate = (
    worker: DesktopBookingWorker,
    decimalHour: number,
    template: DesktopBookingProcess,
  ) => {
    const schedule = params.dayState.daySchedule();
    if (!schedule) return;
    void applyDroppedBookingTemplate({
      desktopClient: params.desktopClient(),
      worker,
      decimalHour,
      template,
      schedule,
      dateStr: params.dayState.selectedDate(),
      reloadDay: params.dayState.loadDay,
      notify: params.dayState.showTempNotice,
      openHolidays: params.overlays.setHolidayModalWorker,
      navigate: (url) => params.navigate(url),
    });
  };

  const handleDropEvent = (
    targetWorker: DesktopBookingWorker,
    decimalHour: number,
    ev: DesktopBookingEvent,
  ) => {
    void rescheduleBookingEvent({
      desktopClient: params.desktopClient(),
      targetWorker,
      decimalHour,
      ev,
      dateStr: params.dayState.selectedDate(),
      reloadDay: params.dayState.loadDay,
      notify: params.dayState.showTempNotice,
    });
  };

  return { handleSelectRange, handleDropTemplate, handleDropEvent };
}

function createModalNavigationHandlers(params: {
  dayState: DayState;
  overlays: OverlaySignals;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const handleOpenException = (
    worker: DesktopBookingWorker,
    shift: DesktopBookingDayShift | undefined,
  ) => {
    const schedule = params.dayState.daySchedule();
    if (!schedule?.calendarId) return;
    params.overlays.setExceptionModal({
      worker,
      centerIndex: shift?.centerIndex ?? schedule.centers[0]?.index ?? 0,
      from: shift?.from ?? 9.5,
      to: shift?.to ?? 20,
    });
  };

  const handlePayEvent = (ev: DesktopBookingEvent) => {
    params.overlays.setMenuEvent(null);
    const schedule = params.dayState.daySchedule();
    if (schedule) params.overlays.setCashModalState(buildCashModalLaunchState(ev, schedule));
  };

  const handleOpenClient = (clientId: string) => {
    params.overlays.setMenuEvent(null);
    params.navigate(`/clientes/${encodeURIComponent(clientId)}`);
  };

  const handleEditEvent = (ev: DesktopBookingEvent) => {
    params.overlays.setMenuEvent(null);
    const dateParam = encodeURIComponent(params.dayState.selectedDate());
    params.navigate(
      `/citas/${encodeURIComponent(ev.workerId)}/${encodeURIComponent(ev.id)}?date=${dateParam}`,
    );
  };

  const handleRequestDeleteEvent = (ev: DesktopBookingEvent) => {
    params.overlays.setMenuEvent(null);
    params.overlays.setDeleteTarget(ev);
  };

  const handleDropEventInTrash = (ev: DesktopBookingEvent) => {
    params.overlays.setDraggingEvent(null);
    params.overlays.setDeleteTarget(ev);
  };

  return {
    handleOpenException,
    handlePayEvent,
    handleOpenClient,
    handleEditEvent,
    handleRequestDeleteEvent,
    handleDropEventInTrash,
  };
}

export function createAppointmentsWorkspace(params: {
  desktopClient: Accessor<DesktopApiClient>;
  isWorker: Accessor<boolean>;
}) {
  const navigate = useNavigate();
  const overlays = createAppointmentsOverlaySignals();

  const dayState = createAppointmentsDayState({
    desktopClient: params.desktopClient,
    isWorker: params.isWorker,
    isAnyModalOpen: overlays.isAnyModalOpen,
    isInteractionActive: overlays.isInteractionActive,
    onDateChange: () => overlays.setMenuEvent(null),
  });

  const menuWorker = createMemo(() => {
    const ev = overlays.menuEvent();
    const schedule = dayState.daySchedule();
    return ev && schedule ? (schedule.workers.find((w) => w.id === ev.workerId) ?? null) : null;
  });

  const calendarHandlers = createCalendarInteractionHandlers({
    desktopClient: params.desktopClient,
    dayState,
    overlays,
    navigate,
  });

  const modalHandlers = createModalNavigationHandlers({
    dayState,
    overlays,
    navigate,
  });

  const reloadSelectedDay = () => dayState.loadDay(dayState.selectedDate());
  const selectPrevMobileWorker = () =>
    dayState.setMobileWorkerIdx(
      (i) => (i - 1 + dayState.visibleWorkers().length) % dayState.visibleWorkers().length,
    );
  const selectNextMobileWorker = () =>
    dayState.setMobileWorkerIdx((i) => (i + 1) % dayState.visibleWorkers().length);
  const endAllDrags = () => {
    overlays.setDragProcess(null);
    overlays.setDraggingEvent(null);
  };

  return {
    dayState,
    overlays,
    menuWorker,
    reloadSelectedDay,
    selectPrevMobileWorker,
    selectNextMobileWorker,
    endAllDrags,
    ...calendarHandlers,
    ...modalHandlers,
  };
}
