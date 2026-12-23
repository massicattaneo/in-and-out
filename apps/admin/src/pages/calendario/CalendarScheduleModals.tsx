import type { AdminCalendarDetail, AdminCalendarWorkerOption } from "@in-and-out/domain";
import { Show } from "solid-js";
import { AddWorkerToCenterModal } from "../../components/calendario/AddWorkerToCenterModal";
import { WEEKDAYS, type ShiftPreset } from "../../components/calendario/calendarUtils";
import {
  ShiftEditorModal,
  type ShiftEditorTarget,
} from "../../components/calendario/ShiftEditorModal";
import { CalendarDateRangeModal } from "./CalendarDateRangeModal";
import type {
  AddWorkerTarget,
  DateModalMode,
  RemoveSlotParams,
  UpsertSlotParams,
} from "./calendarWeekMutations";

export interface CalendarScheduleModalsProps {
  activeWeekIndex: number;
  selectedCalendar: AdminCalendarDetail | null;
  activeWorkers: AdminCalendarWorkerOption[];
  presets: ShiftPreset[];
  shiftEditorTarget: ShiftEditorTarget | null;
  addWorkerTarget: AddWorkerTarget | null;
  dateModalMode: DateModalMode | null;
  modalFromDate: string;
  modalToDate: string;
  copyFromCurrent: boolean;
  saving: boolean;
  onUpsertSlot: (params: UpsertSlotParams) => void;
  onRemoveSlot: (params: RemoveSlotParams) => void;
  onCloseShiftEditor: () => void;
  onCloseAddWorker: () => void;
  onModalFromDateChange: (value: string) => void;
  onModalToDateChange: (value: string) => void;
  onCopyFromCurrentChange: (value: boolean) => void;
  onSubmitDateModal: (event: SubmitEvent) => void;
  onCloseDateModal: () => void;
}

export function CalendarScheduleModals(props: CalendarScheduleModalsProps) {
  return (
    <>
      <Show when={props.shiftEditorTarget}>
        {(target) => (
          <ShiftEditorModal
            target={target()}
            presets={props.presets}
            onSaveDay={(from, to) => {
              props.onUpsertSlot({
                weekIndex: props.activeWeekIndex,
                centerIndex: target().centerIndex,
                workerIndex: target().workerIndex,
                days: [target().day],
                from,
                to,
              });
              props.onCloseShiftEditor();
            }}
            onApplyAllWeekdays={(from, to) => {
              props.onUpsertSlot({
                weekIndex: props.activeWeekIndex,
                centerIndex: target().centerIndex,
                workerIndex: target().workerIndex,
                days: WEEKDAYS.map((d) => d.day),
                from,
                to,
              });
              props.onCloseShiftEditor();
            }}
            onRemoveDay={() => {
              props.onRemoveSlot({
                weekIndex: props.activeWeekIndex,
                centerIndex: target().centerIndex,
                workerIndex: target().workerIndex,
                days: [target().day],
              });
              props.onCloseShiftEditor();
            }}
            onRemoveAllWeekdays={() => {
              props.onRemoveSlot({
                weekIndex: props.activeWeekIndex,
                centerIndex: target().centerIndex,
                workerIndex: target().workerIndex,
                days: WEEKDAYS.map((d) => d.day),
              });
              props.onCloseShiftEditor();
            }}
            onClose={props.onCloseShiftEditor}
          />
        )}
      </Show>

      <Show when={props.addWorkerTarget}>
        {(target) => (
          <AddWorkerToCenterModal
            centerLabel={target().center.label}
            workers={props.activeWorkers}
            existingWorkerIndexes={target().existingWorkerIndexes}
            presets={props.presets}
            onAdd={(workerIndex, days, from, to) => {
              props.onUpsertSlot({
                weekIndex: props.activeWeekIndex,
                centerIndex: target().center.index,
                workerIndex,
                days,
                from,
                to,
              });
              props.onCloseAddWorker();
            }}
            onClose={props.onCloseAddWorker}
          />
        )}
      </Show>

      <Show when={props.dateModalMode}>
        {(mode) => (
          <CalendarDateRangeModal
            mode={mode()}
            selectedCalendar={props.selectedCalendar}
            fromDate={props.modalFromDate}
            toDate={props.modalToDate}
            copyFromCurrent={props.copyFromCurrent}
            saving={props.saving}
            onFromDateChange={props.onModalFromDateChange}
            onToDateChange={props.onModalToDateChange}
            onCopyFromCurrentChange={props.onCopyFromCurrentChange}
            onSubmit={props.onSubmitDateModal}
            onClose={props.onCloseDateModal}
          />
        )}
      </Show>
    </>
  );
}
