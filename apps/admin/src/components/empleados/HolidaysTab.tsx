import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import {
  createHolidaysModalActions,
  createHolidaysQueryState,
} from "./holidays/createHolidaysTabState";
import {
  HolidayFeedbackBanner,
  LegacyQuotaImportBanner,
  PendingHolidayRequestsBanner,
} from "./holidays/HolidayAlertBanners";
import { HolidayBalanceTable } from "./holidays/HolidayBalanceTable";
import { HolidaysModals } from "./holidays/HolidaysModals";
import { HolidaysToolbar } from "./holidays/HolidaysToolbar";
import { WorkerAbsencesRegistry } from "./holidays/WorkerAbsencesRegistry";

export interface HolidaysTabProps {
  adminClient: AdminApiClient;
  focusedWorkerIndex: number | null;
  onClearFocusedWorker?: () => void;
}

export function HolidaysTab(props: HolidaysTabProps) {
  const query = createHolidaysQueryState({
    getAdminClient: () => props.adminClient,
    getFocusedWorkerIndex: () => props.focusedWorkerIndex,
  });

  const actions = createHolidaysModalActions({
    getAdminClient: () => props.adminClient,
    getYear: () => query.year(),
    getWorkers: () => query.workers(),
    onReload: () => query.triggerReload(),
  });

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      <HolidaysToolbar
        year={query.year()}
        availableYears={query.availableYears()}
        focusedWorkerIndex={props.focusedWorkerIndex}
        onYearChange={query.setYear}
        onClearFocusedWorker={() => {
          query.setFilterWorkerIndex("all");
          props.onClearFocusedWorker?.();
        }}
        onOpenCreateAllocation={() => actions.openCreateAllocation([])}
        onOpenInitYear={() => actions.setShowInitYearModal(true)}
        onOpenAbsenceModal={actions.openAbsence}
        onOpenTimeline={() => actions.setShowTimeline(true)}
      />

      <HolidayFeedbackBanner feedback={actions.feedback()} />

      <Show when={query.summaryData()?.hasLegacyImportCandidates}>
        <LegacyQuotaImportBanner
          year={query.year()}
          busy={actions.busy()}
          onImport={actions.importLegacy}
        />
      </Show>

      <PendingHolidayRequestsBanner
        requests={query.pendingRequests()}
        onApprove={(closure) => actions.setConfirmAction({ kind: "approve", closure })}
        onReject={(closure) => actions.setConfirmAction({ kind: "reject", closure })}
      />

      <HolidayBalanceTable
        year={query.year()}
        loading={query.summaryData.loading}
        workers={query.workers()}
        focusedWorkerIndex={props.focusedWorkerIndex}
        onAddDaysForWorker={(workerIndex) => actions.openCreateAllocation([workerIndex])}
        onOpenLedgerForWorker={actions.setLedgerWorkerIndex}
      />

      <WorkerAbsencesRegistry
        closures={query.filteredWorkerClosures()}
        workers={query.workers()}
        filterWorkerIndex={query.filterWorkerIndex()}
        filterType={query.filterType()}
        filterStatus={query.filterStatus()}
        searchQuery={query.searchQuery()}
        onFilterWorkerChange={query.setFilterWorkerIndex}
        onFilterTypeChange={query.setFilterType}
        onFilterStatusChange={query.setFilterStatus}
        onSearchQueryChange={query.setSearchQuery}
        onApprove={(closure) => actions.setConfirmAction({ kind: "approve", closure })}
        onReject={(closure) => actions.setConfirmAction({ kind: "reject", closure })}
        onDelete={(closure) => actions.setConfirmAction({ kind: "deleteClosure", closure })}
      />

      <HolidaysModals
        year={query.year()}
        currentYear={query.currentYear}
        workers={query.workers()}
        allClosures={query.allClosures()}
        defaultAbsenceWorker={query.defaultAbsenceWorker()}
        busy={actions.busy()}
        activeLedgerWorker={actions.activeLedgerWorker()}
        allocationModalMode={actions.allocationModalMode()}
        showInitYearModal={actions.showInitYearModal()}
        absenceModalType={actions.absenceModalType()}
        confirmAction={actions.confirmAction()}
        showTimeline={actions.showTimeline()}
        onCloseLedger={() => actions.setLedgerWorkerIndex(null)}
        onOpenCreateAllocation={actions.openCreateAllocation}
        onOpenEditAllocation={actions.openEditAllocation}
        onRequestDeleteEntry={(entry, workerLabel) =>
          actions.setConfirmAction({ kind: "deleteEntry", entry, workerLabel })
        }
        onCloseAllocation={() => actions.setAllocationModalMode(null)}
        onSaveAllocation={actions.saveAllocation}
        onCloseInitYear={() => actions.setShowInitYearModal(false)}
        onInitializeYear={actions.initializeYear}
        onCloseAbsence={() => actions.setAbsenceModalType(null)}
        onSaveAbsence={actions.saveAbsence}
        onCloseConfirm={() => actions.setConfirmAction(null)}
        onConfirmAction={actions.confirmPendingAction}
        onCloseTimeline={() => actions.setShowTimeline(false)}
        onValidationError={(text) => actions.setFeedback({ type: "error", text })}
      />
    </div>
  );
}
