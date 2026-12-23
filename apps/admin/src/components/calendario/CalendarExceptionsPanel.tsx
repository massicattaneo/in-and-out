import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal } from "solid-js";
import { todayIsoMadrid, type CalendarWeek } from "./calendarUtils";
import {
  buildMonthGrid,
  filterCalendarExceptions,
  FULL_WEEK_HEADERS,
  groupExceptionsByDate,
  monthHasWeekendException,
  shiftYearMonth,
  summarizeMonthsWithExceptions,
  WEEKDAY_HEADERS,
  type CalendarExceptionEntry,
} from "./exceptions/exceptionCalendar";
import { ExceptionDayDetailModal } from "./exceptions/ExceptionDayDetailModal";
import { ExceptionMonthGrid } from "./exceptions/ExceptionMonthGrid";
import { ExceptionMonthToolbar } from "./exceptions/ExceptionMonthToolbar";

export interface CalendarExceptionsPanelProps {
  calendarFromDate: string;
  weeks: CalendarWeek[];
  exceptions: AdminCalendarDetail["exceptions"];
  centers: AdminSettingsCenterSummary[];
  workers: AdminCalendarWorkerOption[];
  saving: boolean;
  onDelete: (ex: AdminCalendarDetail["exceptions"][number]) => void;
}

export function CalendarExceptionsPanel(props: CalendarExceptionsPanelProps) {
  const todayIso = todayIsoMadrid();
  const [filterCenter, setFilterCenter] = createSignal<string>("all");
  const [filterWorker, setFilterWorker] = createSignal<string>("");
  const [activeMonth, setActiveMonth] = createSignal<string>(todayIso.slice(0, 7));
  const [monthInitialized, setMonthInitialized] = createSignal(false);
  const [selectedDateIso, setSelectedDateIso] = createSignal<string | null>(null);
  const [confirmKey, setConfirmKey] = createSignal<string | null>(null);

  const workerMap = createMemo(() => {
    const map = new Map<number, AdminCalendarWorkerOption>();
    for (const w of props.workers) map.set(w.index, w);
    return map;
  });

  const centerMap = createMemo(() => {
    const map = new Map<number, AdminSettingsCenterSummary>();
    for (const c of props.centers) map.set(c.index, c);
    return map;
  });

  const filteredExceptions = createMemo(() =>
    filterCalendarExceptions(props.exceptions, {
      centerId: filterCenter(),
      workerQuery: filterWorker(),
      centerMap: centerMap(),
      workerMap: workerMap(),
    }),
  );

  const exceptionsByDate = createMemo(() => groupExceptionsByDate(filteredExceptions()));

  const monthsWithExceptions = createMemo(() =>
    summarizeMonthsWithExceptions(filteredExceptions()),
  );

  createEffect(() => {
    const list = monthsWithExceptions();
    if (!monthInitialized() && list.length > 0) {
      setActiveMonth(list[0]!.ym);
      setMonthInitialized(true);
    }
  });

  const hasWeekendExceptionInMonth = createMemo(() =>
    monthHasWeekendException(activeMonth(), exceptionsByDate()),
  );

  const gridCells = createMemo(() => buildMonthGrid(activeMonth(), hasWeekendExceptionInMonth()));

  const dayHeaders = createMemo(() =>
    hasWeekendExceptionInMonth() ? FULL_WEEK_HEADERS : WEEKDAY_HEADERS,
  );

  const selectedDayExceptions = createMemo(() => {
    const iso = selectedDateIso();
    if (!iso) return [];
    return exceptionsByDate().get(iso) ?? [];
  });

  // Auto-close modal if last exception of that day was removed
  createEffect(() => {
    const iso = selectedDateIso();
    if (iso && (exceptionsByDate().get(iso)?.length ?? 0) === 0) {
      setSelectedDateIso(null);
      setConfirmKey(null);
    }
  });

  const openDayDetail = (iso: string) => {
    setSelectedDateIso(iso);
    setConfirmKey(null);
  };

  const closeDayDetail = () => {
    setSelectedDateIso(null);
    setConfirmKey(null);
  };

  const confirmDeleteException = (ex: CalendarExceptionEntry) => {
    setConfirmKey(null);
    props.onDelete(ex);
  };

  return (
    <div class="space-y-3">
      <ExceptionMonthToolbar
        activeMonth={activeMonth()}
        filterCenter={filterCenter()}
        filterWorker={filterWorker()}
        centers={props.centers}
        monthsWithExceptions={monthsWithExceptions()}
        onPrevMonth={() => setActiveMonth((m) => shiftYearMonth(m, -1))}
        onNextMonth={() => setActiveMonth((m) => shiftYearMonth(m, 1))}
        onSelectMonth={setActiveMonth}
        onFilterCenterChange={setFilterCenter}
        onFilterWorkerChange={setFilterWorker}
      />

      <ExceptionMonthGrid
        todayIso={todayIso}
        hasWeekendException={hasWeekendExceptionInMonth()}
        dayHeaders={dayHeaders()}
        gridCells={gridCells()}
        exceptionsByDate={exceptionsByDate()}
        workerMap={workerMap()}
        centerMap={centerMap()}
        onSelectDate={openDayDetail}
      />

      <ExceptionDayDetailModal
        dateIso={selectedDateIso()}
        todayIso={todayIso}
        exceptions={selectedDayExceptions()}
        calendarFromDate={props.calendarFromDate}
        weeks={props.weeks}
        workerMap={workerMap()}
        centerMap={centerMap()}
        confirmKey={confirmKey()}
        saving={props.saving}
        onClose={closeDayDetail}
        onRequestConfirm={setConfirmKey}
        onCancelConfirm={() => setConfirmKey(null)}
        onConfirmDelete={confirmDeleteException}
      />
    </div>
  );
}
