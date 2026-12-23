import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
} from "@in-and-out/domain";
import { createMemo, createSignal, onMount } from "solid-js";
import {
  cloneWeeksDeep,
  cloneWeekWithFreshTimestamps,
  computeFrequentShiftPresets,
  createEmptyWeek,
  todayIsoMadrid,
  type CalendarWeek,
} from "../../components/calendario/calendarUtils";
import type { ShiftEditorTarget } from "../../components/calendario/ShiftEditorModal";
import { createCalendarApiActions } from "./calendarApiActions";
import {
  classifyCalendarPeriod,
  countWorkersInCenterForWeek,
  listFutureCalendarExceptions,
  removeWeekSlotForDays,
  upsertWeekSlotForDays,
  type ActiveTab,
  type AddWorkerTarget,
  type DateModalMode,
  type RemoveSlotParams,
  type UpsertSlotParams,
} from "./calendarWeekMutations";

function createCatalogSignals() {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [calendars, setCalendars] = createSignal<AdminCalendarDetail[]>([]);
  const [centers, setCenters] = createSignal<AdminSettingsCenterSummary[]>([]);
  const [workers, setWorkers] = createSignal<AdminCalendarWorkerOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  return {
    loading,
    setLoading,
    loadError,
    setLoadError,
    calendars,
    setCalendars,
    centers,
    setCenters,
    workers,
    setWorkers,
    selectedId,
    setSelectedId,
  };
}

function createScheduleDraftSignals() {
  const [weeks, setWeeks] = createSignal<CalendarWeek[]>([]);
  const [undoStack, setUndoStack] = createSignal<CalendarWeek[][]>([]);
  const [isDirty, setIsDirty] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal<ActiveTab>({ kind: "week", index: 0 });
  const [selectedCenterTab, setSelectedCenterTab] = createSignal<string>("all");
  const [viewMode, setViewMode] = createSignal<"table" | "coverage">("table");
  const [highlightDiff, setHighlightDiff] = createSignal(true);
  const [workerFilter, setWorkerFilter] = createSignal("");
  return {
    weeks,
    setWeeks,
    undoStack,
    setUndoStack,
    isDirty,
    setIsDirty,
    activeTab,
    setActiveTab,
    selectedCenterTab,
    setSelectedCenterTab,
    viewMode,
    setViewMode,
    highlightDiff,
    setHighlightDiff,
    workerFilter,
    setWorkerFilter,
  };
}

function createActionModalSignals() {
  const [shiftEditorTarget, setShiftEditorTarget] = createSignal<ShiftEditorTarget | null>(null);
  const [addWorkerTarget, setAddWorkerTarget] = createSignal<AddWorkerTarget | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);
  const [reorderingCenterId, setReorderingCenterId] = createSignal<string | null>(null);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [dateModalMode, setDateModalMode] = createSignal<DateModalMode | null>(null);
  const [modalFromDate, setModalFromDate] = createSignal(todayIsoMadrid());
  const [modalToDate, setModalToDate] = createSignal(todayIsoMadrid());
  const [copyFromCurrent, setCopyFromCurrent] = createSignal(true);
  return {
    shiftEditorTarget,
    setShiftEditorTarget,
    addWorkerTarget,
    setAddWorkerTarget,
    saving,
    setSaving,
    saveError,
    setSaveError,
    saveSuccess,
    setSaveSuccess,
    reorderingCenterId,
    setReorderingCenterId,
    confirmDelete,
    setConfirmDelete,
    dateModalMode,
    setDateModalMode,
    modalFromDate,
    setModalFromDate,
    modalToDate,
    setModalToDate,
    copyFromCurrent,
    setCopyFromCurrent,
  };
}

function createCalendarSignals() {
  return {
    ...createCatalogSignals(),
    ...createScheduleDraftSignals(),
    ...createActionModalSignals(),
  };
}

type CalendarSignals = ReturnType<typeof createCalendarSignals>;

function createCalendarDerived(signals: CalendarSignals, nowMs: number) {
  const selectedCalendar = createMemo(
    () => signals.calendars().find((c) => c.id === signals.selectedId()) ?? null,
  );
  const activeWorkers = createMemo(() => signals.workers().filter((w) => !w.deleted));
  const activeCalendar = createMemo(
    () => signals.calendars().find((c) => c.from <= nowMs && c.to >= nowMs) ?? null,
  );
  const currentAndUpcomingCalendars = createMemo(() =>
    signals.calendars().filter((c) => c.to >= nowMs),
  );
  const historicalCalendars = createMemo(() => signals.calendars().filter((c) => c.to < nowMs));
  const selectedStatus = createMemo(() => classifyCalendarPeriod(selectedCalendar(), nowMs));
  const frequentPresets = createMemo(() => computeFrequentShiftPresets(signals.weeks()));
  const futureExceptions = createMemo(() => listFutureCalendarExceptions(selectedCalendar()));
  const activeWeekIndex = () => {
    const tab = signals.activeTab();
    return tab.kind === "week" ? tab.index : -1;
  };
  const currentWeek = createMemo(() => {
    const idx = activeWeekIndex();
    return idx >= 0 ? (signals.weeks()[idx] ?? null) : null;
  });
  const visibleCenters = createMemo(() => {
    const tab = signals.selectedCenterTab();
    if (tab === "all") return signals.centers();
    const matched = signals.centers().filter((c) => c.id === tab);
    return matched.length > 0 ? matched : signals.centers();
  });

  return {
    selectedCalendar,
    activeWorkers,
    activeCalendar,
    currentAndUpcomingCalendars,
    historicalCalendars,
    selectedStatus,
    frequentPresets,
    futureExceptions,
    activeWeekIndex,
    currentWeek,
    visibleCenters,
  };
}

function createWeekEditingActions(signals: CalendarSignals, activeWeekIndex: () => number) {
  const mutateWeeks = (updater: (prev: CalendarWeek[]) => CalendarWeek[]) => {
    const snapshot = cloneWeeksDeep(signals.weeks());
    signals.setUndoStack((prev) => [...prev.slice(-19), snapshot]);
    signals.setWeeks((prev) => updater(prev));
    signals.setIsDirty(true);
    signals.setSaveSuccess(null);
  };

  const undo = () => {
    const stack = signals.undoStack();
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1]!;
    const nextStack = stack.slice(0, -1);
    signals.setUndoStack(nextStack);
    signals.setWeeks(previous);
    signals.setIsDirty(nextStack.length > 0);
    signals.setSaveSuccess(null);
  };

  const upsertSlot = (params: UpsertSlotParams) => {
    mutateWeeks((prev) => upsertWeekSlotForDays(prev, params, Date.now()));
  };

  const removeSlot = (params: RemoveSlotParams) => {
    mutateWeeks((prev) => removeWeekSlotForDays(prev, params));
  };

  const addWeek = () => {
    const nextIdx = signals.weeks().length;
    mutateWeeks((prev) => [...prev, createEmptyWeek(Date.now() + nextIdx)]);
    signals.setActiveTab({ kind: "week", index: nextIdx });
  };

  const duplicateCurrentWeek = () => {
    const idx = activeWeekIndex();
    const current = signals.weeks()[idx];
    if (!current) return;
    const copy = cloneWeekWithFreshTimestamps(current, Date.now());
    const nextIdx = signals.weeks().length;
    mutateWeeks((prev) => [...prev, copy]);
    signals.setActiveTab({ kind: "week", index: nextIdx });
  };

  const deleteCurrentWeek = () => {
    const idx = activeWeekIndex();
    if (idx < 0 || idx >= signals.weeks().length) return;
    mutateWeeks((prev) => prev.filter((_, i) => i !== idx));
    signals.setActiveTab({ kind: "week", index: Math.max(0, idx - 1) });
  };

  return {
    undo,
    upsertSlot,
    removeSlot,
    addWeek,
    duplicateCurrentWeek,
    deleteCurrentWeek,
  };
}

export function createCalendarioState(getAdminClient: () => AdminApiClient) {
  const nowMs = Date.now();
  const signals = createCalendarSignals();
  const derived = createCalendarDerived(signals, nowMs);

  const selectCalendar = (cal: AdminCalendarDetail) => {
    signals.setSelectedId(cal.id);
    signals.setWeeks(cloneWeeksDeep(cal.weeks));
    signals.setUndoStack([]);
    signals.setIsDirty(false);
    signals.setActiveTab({ kind: "week", index: 0 });
    signals.setConfirmDelete(false);
    signals.setSaveError(null);
    signals.setSaveSuccess(null);
  };

  const weekActions = createWeekEditingActions(signals, derived.activeWeekIndex);
  const apiActions = createCalendarApiActions({
    getAdminClient,
    nowMs,
    ...signals,
    selectedCalendar: derived.selectedCalendar,
    selectCalendar,
  });

  const openCreateDateModal = () => {
    const today = todayIsoMadrid();
    signals.setModalFromDate(today);
    signals.setModalToDate(today);
    signals.setCopyFromCurrent(Boolean(derived.selectedCalendar()));
    signals.setDateModalMode("create");
  };

  const openEditDateModal = (cal: AdminCalendarDetail) => {
    signals.setModalFromDate(cal.fromDate);
    signals.setModalToDate(cal.toDate);
    signals.setDateModalMode("edit");
  };

  const workerCountForCenterInCurrentWeek = (centerIndex: number) =>
    countWorkersInCenterForWeek(derived.currentWeek(), centerIndex);

  onMount(() => {
    void apiActions.loadCalendars();
  });

  return {
    nowMs,
    ...signals,
    ...derived,
    ...weekActions,
    ...apiActions,
    selectCalendar,
    openCreateDateModal,
    openEditDateModal,
    workerCountForCenterInCurrentWeek,
  };
}
