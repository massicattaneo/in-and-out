import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { CalendarExceptionsPanel } from "../components/calendario/CalendarExceptionsPanel";
import { todayIsoMadrid } from "../components/calendario/calendarUtils";
import { CalendarPageHeader } from "./calendario/CalendarPageHeader";
import { CalendarScheduleModals } from "./calendario/CalendarScheduleModals";
import { CalendarStatusBanners } from "./calendario/CalendarStatusBanners";
import { CalendarWeekToolbar } from "./calendario/CalendarWeekToolbar";
import { CalendarWeekWorkspace } from "./calendario/CalendarWeekWorkspace";
import { createCalendarioState } from "./calendario/createCalendarioState";

export interface CalendarioPageProps {
  adminClient: AdminApiClient;
}

export function CalendarioPage(props: CalendarioPageProps) {
  const state = createCalendarioState(() => props.adminClient);

  return (
    <div class="h-full overflow-y-auto bg-[#eeeeee] p-4 md:p-6">
      <div class="mx-auto max-w-7xl space-y-4">
        <CalendarPageHeader
          loading={state.loading()}
          nowMs={state.nowMs}
          calendars={state.calendars()}
          currentAndUpcomingCalendars={state.currentAndUpcomingCalendars()}
          historicalCalendars={state.historicalCalendars()}
          selectedId={state.selectedId()}
          selectedCalendar={state.selectedCalendar()}
          selectedStatus={state.selectedStatus()}
          isDirty={state.isDirty()}
          canUndo={state.undoStack().length > 0}
          saving={state.saving()}
          confirmDelete={state.confirmDelete()}
          onSelectCalendar={state.selectCalendar}
          onOpenCreateModal={state.openCreateDateModal}
          onUndo={state.undo}
          onSaveWeeks={() => void state.saveWeeks()}
          onOpenEditDates={state.openEditDateModal}
          onConfirmDeleteChange={state.setConfirmDelete}
          onDeleteCalendar={() => void state.deleteCalendar()}
        />

        <CalendarStatusBanners
          selectedStatus={state.selectedStatus()}
          activeCalendar={state.activeCalendar()}
          loadError={state.loadError()}
          saveError={state.saveError()}
          saveSuccess={state.saveSuccess()}
          onSelectActiveCalendar={state.selectCalendar}
          onRetryLoad={() => void state.loadCalendars()}
        />

        <Show
          when={!state.loading()}
          fallback={
            <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
              Cargando calendario...
            </div>
          }
        >
          <Show
            when={state.selectedCalendar()}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                <p>No hay horarios creados todavía.</p>
                <button
                  type="button"
                  onClick={state.openCreateDateModal}
                  class="mt-3 cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
                >
                  + Crear primer horario
                </button>
              </div>
            }
          >
            <CalendarWeekToolbar
              weeks={state.weeks()}
              activeTab={state.activeTab()}
              activeWeekIndex={state.activeWeekIndex()}
              hasCurrentWeek={Boolean(state.currentWeek())}
              futureExceptionsCount={state.futureExceptions().length}
              workerFilter={state.workerFilter()}
              highlightDiff={state.highlightDiff()}
              viewMode={state.viewMode()}
              onSelectTab={state.setActiveTab}
              onAddWeek={state.addWeek}
              onWorkerFilterChange={state.setWorkerFilter}
              onHighlightDiffChange={state.setHighlightDiff}
              onViewModeChange={state.setViewMode}
              onDuplicateWeek={state.duplicateCurrentWeek}
              onDeleteWeek={state.deleteCurrentWeek}
            />

            <Show
              when={state.activeTab().kind === "week"}
              fallback={
                <CalendarExceptionsPanel
                  calendarFromDate={state.selectedCalendar()?.fromDate ?? todayIsoMadrid()}
                  weeks={state.weeks()}
                  exceptions={state.futureExceptions()}
                  centers={state.centers()}
                  workers={state.workers()}
                  saving={state.saving()}
                  onDelete={(ex) => void state.deleteException(ex)}
                />
              }
            >
              <CalendarWeekWorkspace
                currentWeek={state.currentWeek()}
                baseWeek={state.weeks()[0]}
                activeWeekIndex={state.activeWeekIndex()}
                viewMode={state.viewMode()}
                highlightDiff={state.highlightDiff()}
                centers={state.centers()}
                visibleCenters={state.visibleCenters()}
                selectedCenterTab={state.selectedCenterTab()}
                workers={state.workers()}
                workerFilter={state.workerFilter()}
                reorderingCenterId={state.reorderingCenterId()}
                workerCountForCenter={state.workerCountForCenterInCurrentWeek}
                onSelectCenterTab={state.setSelectedCenterTab}
                onEditCell={state.setShiftEditorTarget}
                onOpenAddWorker={(center, existingWorkerIndexes) =>
                  state.setAddWorkerTarget({ center, existingWorkerIndexes })
                }
                onRemoveWorkerFromCenter={(centerIndex, workerIndex) =>
                  state.removeSlot({
                    weekIndex: state.activeWeekIndex(),
                    centerIndex,
                    workerIndex,
                    days: [0, 1, 2, 3, 4, 5, 6],
                  })
                }
                onReorderWorkers={(centerId, workerOrder) =>
                  void state.reorderWorkers(centerId, workerOrder)
                }
              />
            </Show>
          </Show>
        </Show>

        <CalendarScheduleModals
          activeWeekIndex={state.activeWeekIndex()}
          selectedCalendar={state.selectedCalendar()}
          activeWorkers={state.activeWorkers()}
          presets={state.frequentPresets()}
          shiftEditorTarget={state.shiftEditorTarget()}
          addWorkerTarget={state.addWorkerTarget()}
          dateModalMode={state.dateModalMode()}
          modalFromDate={state.modalFromDate()}
          modalToDate={state.modalToDate()}
          copyFromCurrent={state.copyFromCurrent()}
          saving={state.saving()}
          onUpsertSlot={state.upsertSlot}
          onRemoveSlot={state.removeSlot}
          onCloseShiftEditor={() => state.setShiftEditorTarget(null)}
          onCloseAddWorker={() => state.setAddWorkerTarget(null)}
          onModalFromDateChange={state.setModalFromDate}
          onModalToDateChange={state.setModalToDate}
          onCopyFromCurrentChange={state.setCopyFromCurrent}
          onSubmitDateModal={(e) => void state.submitDateModal(e)}
          onCloseDateModal={() => state.setDateModalMode(null)}
        />
      </div>
    </div>
  );
}
