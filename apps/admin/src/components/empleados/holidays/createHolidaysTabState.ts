import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminHolidayEntryBalance, AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { createEffect, createMemo, createResource, createSignal } from "solid-js";
import {
  collectAvailableYears,
  filterWorkerClosures,
  findWorkerByIndex,
  resolveDefaultAbsenceWorkerIndex,
  selectPendingHolidayRequests,
  selectWorkerClosures,
  type AbsenceFilterStatus,
  type AbsenceFilterType,
  type AllocationModalMode,
  type HolidayConfirmAction,
  type HolidayFeedback,
} from "./holidayBalanceFormat";
import {
  createWorkerAbsenceRecord,
  executeHolidayConfirmation,
  importLegacyHolidayQuotas,
  initializeHolidayYear,
  saveHolidayAllocation,
  type CreateAbsencePayload,
  type InitializeYearPayload,
  type SaveAllocationPayload,
} from "./holidayMutations";

export interface HolidaysQueryStateParams {
  getAdminClient: () => AdminApiClient;
  getFocusedWorkerIndex: () => number | null;
}

function createHolidaysFilterSignals(getFocusedWorkerIndex: () => number | null) {
  const [filterWorkerIndex, setFilterWorkerIndex] = createSignal<string>("all");
  const [filterType, setFilterType] = createSignal<AbsenceFilterType>("all");
  const [filterStatus, setFilterStatus] = createSignal<AbsenceFilterStatus>("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  createEffect(() => {
    const focused = getFocusedWorkerIndex();
    if (focused !== null) setFilterWorkerIndex(String(focused));
  });

  return {
    filterWorkerIndex,
    setFilterWorkerIndex,
    filterType,
    setFilterType,
    filterStatus,
    setFilterStatus,
    searchQuery,
    setSearchQuery,
  };
}

export function createHolidaysQueryState(params: HolidaysQueryStateParams) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = createSignal(currentYear);
  const [refreshTick, setRefreshTick] = createSignal(0);
  const filters = createHolidaysFilterSignals(params.getFocusedWorkerIndex);

  const [summaryData] = createResource(
    () => ({ year: year(), tick: refreshTick() }),
    async ({ year: selectedYear }) =>
      params.getAdminClient().hr.holidaySummary.query({ year: selectedYear }),
  );
  const [closuresData] = createResource(
    () => ({ year: year(), tick: refreshTick() }),
    async ({ year: selectedYear }) =>
      params.getAdminClient().closures.list.query({ year: selectedYear, scope: "all" }),
  );

  const triggerReload = () => setRefreshTick((n) => n + 1);
  const workers = createMemo(() => summaryData()?.workers ?? []);
  const allClosures = createMemo(() => closuresData()?.items ?? []);
  const workerClosures = createMemo(() => selectWorkerClosures(allClosures()));
  const pendingRequests = createMemo(() => selectPendingHolidayRequests(workerClosures()));
  const filteredWorkerClosures = createMemo(() =>
    filterWorkerClosures({
      closures: workerClosures(),
      workerIndex: filters.filterWorkerIndex(),
      type: filters.filterType(),
      status: filters.filterStatus(),
      query: filters.searchQuery(),
    }),
  );
  const availableYears = createMemo(() =>
    collectAvailableYears(currentYear, year(), closuresData()?.availableYears),
  );
  const defaultAbsenceWorker = createMemo(() =>
    resolveDefaultAbsenceWorkerIndex(filters.filterWorkerIndex(), workers()),
  );

  return {
    currentYear,
    year,
    setYear,
    ...filters,
    summaryData,
    workers,
    allClosures,
    pendingRequests,
    filteredWorkerClosures,
    availableYears,
    defaultAbsenceWorker,
    triggerReload,
  };
}

interface MutationRunnerParams {
  setBusy: (busy: boolean) => void;
  setFeedback: (feedback: HolidayFeedback | null) => void;
  onReload: () => void;
}

function createMutationRunner(params: MutationRunnerParams) {
  return async (
    operation: () => Promise<string>,
    fallbackError: string,
    onSuccess?: () => void,
  ) => {
    params.setBusy(true);
    params.setFeedback(null);
    try {
      const message = await operation();
      onSuccess?.();
      params.setFeedback({ type: "success", text: message });
      params.onReload();
    } catch (err) {
      params.setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : fallbackError,
      });
    } finally {
      params.setBusy(false);
    }
  };
}

function createHolidaysModalSignals(getWorkers: () => AdminWorkerHolidaySummaryItem[]) {
  const [feedback, setFeedback] = createSignal<HolidayFeedback | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [ledgerWorkerIndex, setLedgerWorkerIndex] = createSignal<number | null>(null);
  const [showTimeline, setShowTimeline] = createSignal(false);
  const [showInitYearModal, setShowInitYearModal] = createSignal(false);
  const [absenceModalType, setAbsenceModalType] = createSignal<"holiday" | "exception" | null>(
    null,
  );
  const [allocationModalMode, setAllocationModalMode] = createSignal<AllocationModalMode | null>(
    null,
  );
  const [confirmAction, setConfirmAction] = createSignal<HolidayConfirmAction | null>(null);

  const activeLedgerWorker = createMemo(() => findWorkerByIndex(getWorkers(), ledgerWorkerIndex()));

  const openCreateAllocation = (preselectedWorkerIndexes: number[]) => {
    setFeedback(null);
    setAllocationModalMode({ kind: "create", preselectedWorkerIndexes });
  };
  const openEditAllocation = (workerIndex: number, entry: AdminHolidayEntryBalance) => {
    setFeedback(null);
    setAllocationModalMode({ kind: "edit", workerIndex, entry });
  };
  const openAbsence = (type: "holiday" | "exception") => {
    setFeedback(null);
    setAbsenceModalType(type);
  };

  return {
    feedback,
    setFeedback,
    busy,
    setBusy,
    activeLedgerWorker,
    setLedgerWorkerIndex,
    showTimeline,
    setShowTimeline,
    showInitYearModal,
    setShowInitYearModal,
    absenceModalType,
    setAbsenceModalType,
    allocationModalMode,
    setAllocationModalMode,
    confirmAction,
    setConfirmAction,
    openCreateAllocation,
    openEditAllocation,
    openAbsence,
  };
}

export interface HolidaysModalActionsParams {
  getAdminClient: () => AdminApiClient;
  getYear: () => number;
  getWorkers: () => AdminWorkerHolidaySummaryItem[];
  onReload: () => void;
}

export function createHolidaysModalActions(params: HolidaysModalActionsParams) {
  const modal = createHolidaysModalSignals(params.getWorkers);
  const runMutation = createMutationRunner({
    setBusy: modal.setBusy,
    setFeedback: modal.setFeedback,
    onReload: params.onReload,
  });

  const saveAllocation = (payload: SaveAllocationPayload) => {
    const client = params.getAdminClient();
    void runMutation(
      () => saveHolidayAllocation(client, payload),
      "No se pudo guardar el movimiento.",
      () => modal.setAllocationModalMode(null),
    );
  };
  const importLegacy = () => {
    const client = params.getAdminClient();
    const targetYear = params.getYear();
    void runMutation(
      () => importLegacyHolidayQuotas(client, targetYear),
      "Error al importar cuotas legacy.",
    );
  };
  const initializeYear = (payload: InitializeYearPayload) => {
    const client = params.getAdminClient();
    void runMutation(
      () => initializeHolidayYear(client, payload),
      "No se pudo inicializar el año.",
      () => modal.setShowInitYearModal(false),
    );
  };
  const saveAbsence = (payload: CreateAbsencePayload) => {
    const client = params.getAdminClient();
    void runMutation(
      () => createWorkerAbsenceRecord(client, payload),
      "No se pudo guardar el registro.",
      () => modal.setAbsenceModalType(null),
    );
  };
  const confirmPendingAction = () => {
    const action = modal.confirmAction();
    if (!action) return;
    const client = params.getAdminClient();
    void runMutation(
      () => executeHolidayConfirmation(client, action),
      "Error al ejecutar la acción.",
      () => modal.setConfirmAction(null),
    );
  };

  return {
    ...modal,
    saveAllocation,
    importLegacy,
    initializeYear,
    saveAbsence,
    confirmPendingAction,
  };
}
