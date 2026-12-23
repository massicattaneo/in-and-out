import type { AdminCalendarWorkerOption, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatLongDateEs, type CalendarWeek } from "../calendarUtils";
import { relativeDayLabel, type CalendarExceptionEntry } from "./exceptionCalendar";
import { ExceptionComparisonCard } from "./ExceptionComparisonCard";

export interface ExceptionDayDetailModalProps {
  dateIso: string | null;
  todayIso: string;
  exceptions: CalendarExceptionEntry[];
  calendarFromDate: string;
  weeks: CalendarWeek[];
  workerMap: Map<number, AdminCalendarWorkerOption>;
  centerMap: Map<number, AdminSettingsCenterSummary>;
  confirmKey: string | null;
  saving: boolean;
  onClose: () => void;
  onRequestConfirm: (key: string) => void;
  onCancelConfirm: () => void;
  onConfirmDelete: (ex: CalendarExceptionEntry) => void;
}

export function ExceptionDayDetailModal(props: ExceptionDayDetailModalProps) {
  return (
    <Show when={props.dateIso}>
      {(dateIso) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Excepciones del ${formatLongDateEs(dateIso())}`}
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              props.onClose();
            }
          }}
        >
          <div class="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl">
            <div class="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <div class="flex items-center gap-2">
                  <h4 class="text-base font-bold text-stone-900">{formatLongDateEs(dateIso())}</h4>
                  <Show when={relativeDayLabel(dateIso(), props.todayIso)}>
                    {(rel) => (
                      <span class="rounded-full bg-[#56ab29]/15 px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                        {rel()}
                      </span>
                    )}
                  </Show>
                </div>
                <p class="mt-0.5 text-xs text-stone-500">
                  Compara el turno habitual (gris) con la excepción (verde) antes de quitarla.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            <div class="mt-4 space-y-4">
              <For each={props.exceptions}>
                {(ex) => (
                  <ExceptionComparisonCard
                    exception={ex}
                    calendarFromDate={props.calendarFromDate}
                    weeks={props.weeks}
                    workerMap={props.workerMap}
                    centerMap={props.centerMap}
                    confirmKey={props.confirmKey}
                    saving={props.saving}
                    onRequestConfirm={props.onRequestConfirm}
                    onCancelConfirm={props.onCancelConfirm}
                    onConfirmDelete={props.onConfirmDelete}
                  />
                )}
              </For>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
