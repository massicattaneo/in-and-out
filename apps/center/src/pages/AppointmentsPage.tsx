import type { DesktopApiClient } from "@in-and-out/api-client";
import { AppointmentsCalendarPane } from "./appointments/AppointmentsCalendarPane";
import { AppointmentsPageModals } from "./appointments/AppointmentsPageModals";
import { AppointmentsSidebar } from "./appointments/AppointmentsSidebar";
import { createAppointmentsWorkspace } from "./appointments/createAppointmentsWorkspace";

export interface AppointmentsPageProps {
  desktopClient: DesktopApiClient;
  isWorker: boolean;
}

export function AppointmentsPage(props: AppointmentsPageProps) {
  const workspace = createAppointmentsWorkspace({
    desktopClient: () => props.desktopClient,
    isWorker: () => props.isWorker,
  });
  const { dayState, overlays } = workspace;

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      <AppointmentsSidebar
        selectedDate={dayState.selectedDate()}
        onSelectDate={dayState.selectDateInUrl}
        isWorker={props.isWorker}
        schedule={dayState.daySchedule()}
        visibleCenters={dayState.visibleCenters()}
        onToggleCenter={dayState.toggleCenter}
        draggingEvent={overlays.draggingEvent()}
        onStartTemplateDrag={overlays.setDragProcess}
        onEndTemplateDrag={() => overlays.setDragProcess(null)}
        onDropEventInTrash={workspace.handleDropEventInTrash}
      />

      <AppointmentsCalendarPane
        schedule={dayState.daySchedule()}
        loading={dayState.loading()}
        error={dayState.error()}
        notice={dayState.notice()}
        selectedDate={dayState.selectedDate()}
        isWorker={props.isWorker}
        nowMs={dayState.nowMs()}
        isNarrow={dayState.isNarrow()}
        visibleWorkers={dayState.visibleWorkers()}
        activeMobileWorkerList={dayState.activeMobileWorkerList()}
        mobileWorkerIdx={dayState.mobileWorkerIdx()}
        dragProcess={overlays.dragProcess()}
        draggingEvent={overlays.draggingEvent()}
        onRetry={() => void workspace.reloadSelectedDay()}
        onDismissNotice={() => dayState.setNotice(null)}
        onPrevMobileWorker={workspace.selectPrevMobileWorker}
        onNextMobileWorker={workspace.selectNextMobileWorker}
        onDragEventStart={overlays.setDraggingEvent}
        onDragEndAll={workspace.endAllDrags}
        onSelectRange={workspace.handleSelectRange}
        onDropTemplate={workspace.handleDropTemplate}
        onDropEvent={workspace.handleDropEvent}
        onEventClick={overlays.setMenuEvent}
        onEventDoubleClick={workspace.handleEditEvent}
        onNoteClick={(worker, existing) => overlays.setNoteModal({ worker, existing })}
        onExceptionClick={workspace.handleOpenException}
      />

      <AppointmentsPageModals
        desktopClient={props.desktopClient}
        selectedDate={dayState.selectedDate()}
        schedule={dayState.daySchedule()}
        menuEvent={overlays.menuEvent()}
        menuWorker={workspace.menuWorker()}
        noteModal={overlays.noteModal()}
        exceptionModal={overlays.exceptionModal()}
        holidayModalWorker={overlays.holidayModalWorker()}
        deleteTarget={overlays.deleteTarget()}
        cashModalState={overlays.cashModalState()}
        onCloseMenu={() => overlays.setMenuEvent(null)}
        onOpenClient={workspace.handleOpenClient}
        onPayEvent={workspace.handlePayEvent}
        onEditEvent={workspace.handleEditEvent}
        onRequestDeleteEvent={workspace.handleRequestDeleteEvent}
        onCloseNote={() => overlays.setNoteModal(null)}
        onCloseException={() => overlays.setExceptionModal(null)}
        onCloseHolidays={() => overlays.setHolidayModalWorker(null)}
        onCloseDelete={() => overlays.setDeleteTarget(null)}
        onCloseCash={() => overlays.setCashModalState(null)}
        onReloadDay={workspace.reloadSelectedDay}
        onNotice={dayState.showTempNotice}
      />
    </div>
  );
}
