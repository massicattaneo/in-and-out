import type {
  AdminClosureItem,
  AdminHolidayEntryBalance,
  AdminWorkerHolidaySummaryItem,
} from "@in-and-out/domain";
import { Show } from "solid-js";
import { HolidayTimelineModal } from "../HolidayTimelineModal";
import { HolidayAllocationModal } from "./HolidayAllocationModal";
import { HolidayConfirmModal } from "./HolidayConfirmModal";
import type { AllocationModalMode, HolidayConfirmAction } from "./holidayBalanceFormat";
import type {
  CreateAbsencePayload,
  InitializeYearPayload,
  SaveAllocationPayload,
} from "./holidayMutations";
import { InitializeYearModal } from "./InitializeYearModal";
import { WorkerAbsenceModal } from "./WorkerAbsenceModal";
import { WorkerHolidayLedgerModal } from "./WorkerHolidayLedgerModal";

export interface HolidaysModalsProps {
  year: number;
  currentYear: number;
  workers: AdminWorkerHolidaySummaryItem[];
  allClosures: AdminClosureItem[];
  defaultAbsenceWorker: string;
  busy: boolean;
  activeLedgerWorker: AdminWorkerHolidaySummaryItem | null;
  allocationModalMode: AllocationModalMode | null;
  showInitYearModal: boolean;
  absenceModalType: "holiday" | "exception" | null;
  confirmAction: HolidayConfirmAction | null;
  showTimeline: boolean;
  onCloseLedger: () => void;
  onOpenCreateAllocation: (preselectedWorkerIndexes: number[]) => void;
  onOpenEditAllocation: (workerIndex: number, entry: AdminHolidayEntryBalance) => void;
  onRequestDeleteEntry: (entry: AdminHolidayEntryBalance, workerLabel: string) => void;
  onCloseAllocation: () => void;
  onSaveAllocation: (payload: SaveAllocationPayload) => void;
  onCloseInitYear: () => void;
  onInitializeYear: (payload: InitializeYearPayload) => void;
  onCloseAbsence: () => void;
  onSaveAbsence: (payload: CreateAbsencePayload) => void;
  onCloseConfirm: () => void;
  onConfirmAction: () => void;
  onCloseTimeline: () => void;
  onValidationError: (message: string) => void;
}

export function HolidaysModals(props: HolidaysModalsProps) {
  return (
    <>
      <Show when={props.activeLedgerWorker}>
        {(worker) => (
          <WorkerHolidayLedgerModal
            worker={worker()}
            year={props.year}
            onAddEntry={(workerIndex) => props.onOpenCreateAllocation([workerIndex])}
            onEditEntry={(workerIndex, entry) => props.onOpenEditAllocation(workerIndex, entry)}
            onDeleteEntry={(entry, workerLabel) => props.onRequestDeleteEntry(entry, workerLabel)}
            onClose={() => props.onCloseLedger()}
          />
        )}
      </Show>

      <Show when={props.allocationModalMode}>
        {(mode) => (
          <HolidayAllocationModal
            mode={mode()}
            year={props.year}
            workers={props.workers}
            busy={props.busy}
            onSubmit={(payload) => props.onSaveAllocation(payload)}
            onValidationError={(message) => props.onValidationError(message)}
            onClose={() => props.onCloseAllocation()}
          />
        )}
      </Show>

      <Show when={props.showInitYearModal}>
        <InitializeYearModal
          year={props.year}
          busy={props.busy}
          onSubmit={(payload) => props.onInitializeYear(payload)}
          onClose={() => props.onCloseInitYear()}
        />
      </Show>

      <Show when={props.absenceModalType}>
        {(type) => (
          <WorkerAbsenceModal
            type={type()}
            year={props.year}
            currentYear={props.currentYear}
            defaultWorkerIndex={props.defaultAbsenceWorker}
            workers={props.workers}
            busy={props.busy}
            onSubmit={(payload) => props.onSaveAbsence(payload)}
            onValidationError={(message) => props.onValidationError(message)}
            onClose={() => props.onCloseAbsence()}
          />
        )}
      </Show>

      <Show when={props.confirmAction}>
        {(action) => (
          <HolidayConfirmModal
            action={action()}
            busy={props.busy}
            onConfirm={() => props.onConfirmAction()}
            onClose={() => props.onCloseConfirm()}
          />
        )}
      </Show>

      <Show when={props.showTimeline}>
        <HolidayTimelineModal
          year={props.year}
          workers={props.workers}
          closures={props.allClosures}
          onClose={() => props.onCloseTimeline()}
        />
      </Show>
    </>
  );
}
