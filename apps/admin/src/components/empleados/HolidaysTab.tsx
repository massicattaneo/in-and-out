import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminClosureItem,
  AdminHolidayEntryBalance,
  AdminWorkerHolidaySummaryItem,
  WorkerHolidayCategory,
} from "@in-and-out/domain";
import { createEffect, createMemo, createResource, createSignal, For, Show } from "solid-js";
import { HolidayTimelineModal } from "./HolidayTimelineModal";

export interface HolidaysTabProps {
  adminClient: AdminApiClient;
  focusedWorkerIndex: number | null;
  onClearFocusedWorker?: () => void;
}

const CATEGORY_LABELS: Record<WorkerHolidayCategory, string> = {
  annual: "Cuota anual",
  carryover: "Remanente",
  extra: "Extra",
  adjustment: "Ajuste",
};

const ENTRY_STATUS_META: Record<
  AdminHolidayEntryBalance["status"],
  { label: string; className: string }
> = {
  active: { label: "Activo", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  expiring_soon: {
    label: "Caduca pronto",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  expired: { label: "Caducado", className: "bg-rose-50 text-rose-700 border-rose-200" },
  consumed: { label: "Consumido", className: "bg-stone-100 text-stone-600 border-stone-200" },
};

function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function formatDays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function HolidaysTab(props: HolidaysTabProps) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = createSignal(currentYear);
  const [refreshTick, setRefreshTick] = createSignal(0);

  // Filters for absences registry
  const [filterWorkerIndex, setFilterWorkerIndex] = createSignal<string>("all");
  const [filterType, setFilterType] = createSignal<"all" | "holiday" | "exception">("all");
  const [filterStatus, setFilterStatus] = createSignal<
    "all" | "accepted" | "pending" | "rejected"
  >("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  // Feedback
  const [feedback, setFeedback] = createSignal<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = createSignal(false);

  // Modals
  const [ledgerWorkerIndex, setLedgerWorkerIndex] = createSignal<number | null>(null);
  const [showTimeline, setShowTimeline] = createSignal(false);
  const [showInitYearModal, setShowInitYearModal] = createSignal(false);
  const [absenceModalType, setAbsenceModalType] = createSignal<"holiday" | "exception" | null>(
    null,
  );
  const [allocationModalMode, setAllocationModalMode] = createSignal<
    | { kind: "create"; preselectedWorkerIndexes: number[] }
    | { kind: "edit"; workerIndex: number; entry: AdminHolidayEntryBalance }
    | null
  >(null);
  const [confirmAction, setConfirmAction] = createSignal<
    | { kind: "approve"; closure: AdminClosureItem }
    | { kind: "reject"; closure: AdminClosureItem }
    | { kind: "deleteClosure"; closure: AdminClosureItem }
    | { kind: "deleteEntry"; entry: AdminHolidayEntryBalance; workerLabel: string }
    | null
  >(null);

  // Allocation form state
  const [allocWorkerIndexes, setAllocWorkerIndexes] = createSignal<number[]>([]);
  const [allocCategory, setAllocCategory] = createSignal<WorkerHolidayCategory>("annual");
  const [allocDays, setAllocDays] = createSignal<string>("22");
  const [allocExpiresAt, setAllocExpiresAt] = createSignal<string>("");
  const [allocDescription, setAllocDescription] = createSignal<string>("");

  // Init year form state
  const [initFromYear, setInitFromYear] = createSignal<number>(currentYear - 1);
  const [initIncludeCarryover, setInitIncludeCarryover] = createSignal<boolean>(true);
  const [initCarryoverExpiresAt, setInitCarryoverExpiresAt] = createSignal<string>(
    `${currentYear}-03-31`,
  );

  // Absence form state
  const [absenceWorkerIndex, setAbsenceWorkerIndex] = createSignal<string>("");
  const [absenceFromDate, setAbsenceFromDate] = createSignal<string>(todayIso());
  const [absenceToDate, setAbsenceToDate] = createSignal<string>(todayIso());
  const [absenceDescription, setAbsenceDescription] = createSignal<string>("");

  // Apply focusedWorkerIndex from Equipo tab
  createEffect(() => {
    const focused = props.focusedWorkerIndex;
    if (focused !== null) {
      setFilterWorkerIndex(String(focused));
    }
  });

  const [summaryData] = createResource(
    () => ({ year: year(), tick: refreshTick() }),
    async ({ year: selectedYear }) =>
      props.adminClient.hr.holidaySummary.query({ year: selectedYear }),
  );

  const [closuresData] = createResource(
    () => ({ year: year(), tick: refreshTick() }),
    async ({ year: selectedYear }) =>
      props.adminClient.closures.list.query({ year: selectedYear, scope: "all" }),
  );

  const triggerReload = () => setRefreshTick((n) => n + 1);

  const workers = createMemo(() => summaryData()?.workers ?? []);
  const allClosures = createMemo(() => closuresData()?.items ?? []);
  const workerClosures = createMemo(() =>
    allClosures().filter((item) => item.type === "holiday" || item.type === "exception"),
  );

  const pendingRequests = createMemo(() =>
    workerClosures().filter((item) => item.type === "holiday" && item.status === "pending"),
  );

  const filteredWorkerClosures = createMemo(() => {
    const wFilter = filterWorkerIndex();
    const tFilter = filterType();
    const sFilter = filterStatus();
    const q = searchQuery().trim().toLowerCase();

    return workerClosures().filter((item) => {
      if (wFilter !== "all" && String(item.workerIndex) !== wFilter) return false;
      if (tFilter !== "all" && item.type !== tFilter) return false;
      if (sFilter !== "all" && item.status !== sFilter) return false;
      if (q) {
        const hay = `${item.workerLabel ?? ""} ${item.description} ${item.fromDate} ${item.toDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  const availableYears = createMemo(() => {
    const set = new Set<number>([
      currentYear - 1,
      currentYear,
      currentYear + 1,
      year(),
      ...(closuresData()?.availableYears ?? []),
    ]);
    return Array.from(set).sort((a, b) => b - a);
  });

  const activeLedgerWorker = createMemo<AdminWorkerHolidaySummaryItem | null>(() => {
    const idx = ledgerWorkerIndex();
    if (idx === null) return null;
    return workers().find((w) => w.workerIndex === idx) ?? null;
  });

  const openCreateAllocationModal = (preselectedWorkerIndexes: number[]) => {
    setFeedback(null);
    const defaults =
      preselectedWorkerIndexes.length > 0
        ? preselectedWorkerIndexes
        : workers().map((w) => w.workerIndex);
    setAllocWorkerIndexes(defaults);
    setAllocCategory("annual");
    setAllocDays("22");
    setAllocExpiresAt("");
    setAllocDescription(`Cuota anual ${year()}`);
    setAllocationModalMode({ kind: "create", preselectedWorkerIndexes: defaults });
  };

  const openEditAllocationModal = (workerIndex: number, entry: AdminHolidayEntryBalance) => {
    setFeedback(null);
    setAllocWorkerIndexes([workerIndex]);
    setAllocCategory(entry.category);
    setAllocDays(String(entry.days));
    setAllocExpiresAt(entry.expiresAt ?? "");
    setAllocDescription(entry.description);
    setAllocationModalMode({ kind: "edit", workerIndex, entry });
  };

  const handleCategoryChange = (nextCategory: WorkerHolidayCategory) => {
    setAllocCategory(nextCategory);
    if (nextCategory === "carryover" && !allocExpiresAt()) {
      setAllocExpiresAt(`${year()}-03-31`);
    }
    if (allocationModalMode()?.kind === "create") {
      if (nextCategory === "annual") setAllocDescription(`Cuota anual ${year()}`);
      else if (nextCategory === "carryover") setAllocDescription(`Remanente ${year() - 1}`);
      else if (nextCategory === "extra") setAllocDescription("Días extra");
      else if (nextCategory === "adjustment") setAllocDescription("Ajuste manual");
    }
  };

  const toggleAllocWorker = (workerIndex: number) => {
    setAllocWorkerIndexes((prev) =>
      prev.includes(workerIndex)
        ? prev.filter((idx) => idx !== workerIndex)
        : [...prev, workerIndex],
    );
  };

  const handleSaveAllocation = async (e: Event) => {
    e.preventDefault();
    const mode = allocationModalMode();
    if (!mode) return;

    const daysNum = Number(allocDays());
    if (!Number.isFinite(daysNum) || daysNum === 0) {
      setFeedback({ type: "error", text: "Introduce un número de días distinto de 0." });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const expiresAt = allocExpiresAt().trim() || null;
      if (mode.kind === "create") {
        if (allocWorkerIndexes().length === 0) {
          setFeedback({ type: "error", text: "Selecciona al menos un empleado." });
          return;
        }
        await props.adminClient.workerHolidays.create.mutate({
          workerIndexes: allocWorkerIndexes(),
          year: year(),
          days: daysNum,
          category: allocCategory(),
          description: allocDescription().trim(),
          expiresAt,
        });
        setFeedback({ type: "success", text: "Movimiento de vacaciones añadido." });
      } else {
        await props.adminClient.workerHolidays.update.mutate({
          id: mode.entry.id,
          days: daysNum,
          category: allocCategory(),
          description: allocDescription().trim(),
          expiresAt,
        });
        setFeedback({ type: "success", text: "Movimiento de vacaciones actualizado." });
      }
      setAllocationModalMode(null);
      triggerReload();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "No se pudo guardar el movimiento.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportLegacy = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await props.adminClient.workerHolidays.importLegacy.mutate({ year: year() });
      setFeedback({
        type: "success",
        text: `Importadas ${result.insertedCount} cuotas legacy para ${result.year} (${result.skippedCount} omitidas).`,
      });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al importar cuotas legacy.",
      });
    } finally {
      setBusy(false);
    }
  };

  const openInitYearModal = () => {
    setInitFromYear(year() - 1);
    setInitIncludeCarryover(true);
    setInitCarryoverExpiresAt(`${year()}-03-31`);
    setShowInitYearModal(true);
  };

  const handleInitializeYear = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await props.adminClient.workerHolidays.initializeYear.mutate({
        fromYear: initFromYear(),
        toYear: year(),
        includeCarryover: initIncludeCarryover(),
        carryoverExpiresAt: initIncludeCarryover() ? initCarryoverExpiresAt().trim() || null : null,
      });
      setShowInitYearModal(false);
      setFeedback({
        type: "success",
        text: `Año ${res.toYear} inicializado: ${res.annualInsertedCount} cuotas anuales y ${res.carryoverInsertedCount} remanentes.`,
      });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "No se pudo inicializar el año.",
      });
    } finally {
      setBusy(false);
    }
  };

  const openAbsenceModal = (type: "holiday" | "exception") => {
    setFeedback(null);
    const defaultWorker =
      filterWorkerIndex() !== "all"
        ? filterWorkerIndex()
        : workers()[0]
          ? String(workers()[0]!.workerIndex)
          : "";
    setAbsenceWorkerIndex(defaultWorker);
    const defaultDate = year() === currentYear ? todayIso() : `${year()}-01-15`;
    setAbsenceFromDate(defaultDate);
    setAbsenceToDate(defaultDate);
    setAbsenceDescription("");
    setAbsenceModalType(type);
  };

  const handleSaveAbsence = async (e: Event) => {
    e.preventDefault();
    const type = absenceModalType();
    if (!type) return;
    const wIdx = Number(absenceWorkerIndex());
    if (!Number.isInteger(wIdx)) {
      setFeedback({ type: "error", text: "Selecciona un empleado." });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await props.adminClient.closures.createWorkerAbsence.mutate({
        type,
        workerIndex: wIdx,
        fromDate: absenceFromDate(),
        toDate: absenceToDate(),
        description: absenceDescription().trim() || undefined,
      });
      setAbsenceModalType(null);
      setFeedback({
        type: "success",
        text: type === "holiday" ? "Vacaciones registradas." : "Baja registrada.",
      });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "No se pudo guardar el registro.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAction = async () => {
    const action = confirmAction();
    if (!action) return;

    setBusy(true);
    setFeedback(null);
    try {
      if (action.kind === "approve" || action.kind === "reject") {
        const status = action.kind === "approve" ? "accepted" : "rejected";
        const res = await props.adminClient.closures.updateStatus.mutate({
          id: action.closure.id,
          status,
        });
        setFeedback({
          type: "success",
          text:
            status === "accepted"
              ? `Solicitud aprobada${res.emailSent ? " y correo enviado al empleado" : ""}.`
              : `Solicitud rechazada${res.emailSent ? " y correo enviado al empleado" : ""}.`,
        });
      } else if (action.kind === "deleteClosure") {
        await props.adminClient.closures.delete.mutate({ id: action.closure.id });
        setFeedback({ type: "success", text: "Registro eliminado." });
      } else if (action.kind === "deleteEntry") {
        await props.adminClient.workerHolidays.delete.mutate({ id: action.entry.id });
        setFeedback({ type: "success", text: "Movimiento de vacaciones eliminado." });
      }
      setConfirmAction(null);
      triggerReload();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al ejecutar la acción.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      {/* Top toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div class="flex flex-wrap items-center gap-3">
          <label class="flex items-center gap-2 text-xs font-medium text-stone-700">
            Año
            <select
              aria-label="Año de vacaciones"
              value={year()}
              onChange={(e) => setYear(Number(e.currentTarget.value))}
              class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900"
            >
              <For each={availableYears()}>{(y) => <option value={y}>{y}</option>}</For>
            </select>
          </label>

          <Show when={props.focusedWorkerIndex !== null}>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              Filtrado por empleado #{props.focusedWorkerIndex}
              <button
                type="button"
                onClick={() => {
                  setFilterWorkerIndex("all");
                  props.onClearFocusedWorker?.();
                }}
                class="cursor-pointer font-bold hover:text-emerald-950"
              >
                ×
              </button>
            </span>
          </Show>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateAllocationModal([])}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499522]"
          >
            + Añadir días
          </button>
          <button
            type="button"
            onClick={openInitYearModal}
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Inicializar año
          </button>
          <button
            type="button"
            onClick={() => openAbsenceModal("holiday")}
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
          >
            + Vacaciones
          </button>
          <button
            type="button"
            onClick={() => openAbsenceModal("exception")}
            class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
          >
            + Baja
          </button>
          <button
            type="button"
            onClick={() => setShowTimeline(true)}
            class="cursor-pointer rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
          >
            Calendario Vacaciones
          </button>
        </div>
      </div>

      <Show when={feedback()}>
        {(msg) => (
          <div
            role="status"
            class={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              msg().type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg().text}
          </div>
        )}
      </Show>

      {/* Legacy import banner */}
      <Show when={summaryData()?.hasLegacyImportCandidates}>
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3">
          <div>
            <p class="text-xs font-semibold text-sky-950">
              No hay cuotas configuradas en {year()}
            </p>
            <p class="mt-0.5 text-[11px] text-sky-800">
              Se detectaron cuotas legacy en el perfil de los empleados. Puedes importarlas una sola
              vez al libro de vacaciones.
            </p>
          </div>
          <button
            type="button"
            disabled={busy()}
            onClick={handleImportLegacy}
            class="cursor-pointer rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50"
          >
            Importar cuotas legacy
          </button>
        </div>
      </Show>

      {/* Pending requests banner */}
      <Show when={pendingRequests().length > 0}>
        <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-semibold uppercase tracking-wide text-amber-900">
              Pendientes de aprobar ({pendingRequests().length})
            </h2>
          </div>
          <div class="mt-3 divide-y divide-amber-200/70">
            <For each={pendingRequests()}>
              {(req) => (
                <div class="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div class="text-xs">
                    <span class="font-semibold text-stone-900">
                      {req.workerLabel ?? `Empleado #${req.workerIndex}`}
                    </span>
                    <span class="mx-2 text-stone-400">·</span>
                    <span class="text-stone-700">
                      {formatIsoToEs(req.fromDate)} – {formatIsoToEs(req.toDate)}
                    </span>
                    <span class="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                      {req.daysCount} d. naturales
                    </span>
                    <Show when={req.description && req.description !== req.workerLabel}>
                      <span class="ml-2 text-stone-500">({req.description})</span>
                    </Show>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ kind: "approve", closure: req })}
                      class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-xs font-semibold text-white hover:bg-[#499522]"
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ kind: "reject", closure: req })}
                      class="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>

      {/* Worker Holiday Balance Summary Table */}
      <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        <div class="border-b border-stone-100 px-5 py-3.5">
          <h2 class="text-sm font-semibold text-stone-900">
            Resumen de vacaciones · {year()}
          </h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Saldo calculado desde el libro de movimientos (FEFO por caducidad).
          </p>
        </div>

        <div class="overflow-x-auto">
          <Show
            when={!summaryData.loading}
            fallback={
              <p class="p-6 text-center text-xs text-stone-500">Cargando resumen de vacaciones…</p>
            }
          >
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  <th class="px-4 py-2.5">Empleado</th>
                  <th class="px-3 py-2.5 text-right">Asignados</th>
                  <th class="px-3 py-2.5 text-right">Usados</th>
                  <th class="px-3 py-2.5 text-right">Pendientes</th>
                  <th class="px-3 py-2.5 text-right">Caducados</th>
                  <th class="px-3 py-2.5 text-right">Disponibles</th>
                  <th class="px-3 py-2.5">Alertas</th>
                  <th class="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                <For each={workers()}>
                  {(worker) => {
                    const isFocused = () => props.focusedWorkerIndex === worker.workerIndex;
                    return (
                      <tr class={isFocused() ? "bg-emerald-50/50" : "hover:bg-stone-50/70"}>
                        <td class="px-4 py-3">
                          <div class="font-semibold text-stone-900">{worker.workerLabel}</div>
                          <div class="text-[11px] text-stone-500">{worker.workerFullName}</div>
                        </td>
                        <td class="px-3 py-3 text-right font-medium text-stone-800">
                          {formatDays(worker.allocatedDays)}
                        </td>
                        <td class="px-3 py-3 text-right text-stone-700">
                          {formatDays(worker.usedDays)}
                        </td>
                        <td class="px-3 py-3 text-right text-amber-700">
                          {formatDays(worker.pendingDays)}
                        </td>
                        <td class="px-3 py-3 text-right text-rose-600">
                          {formatDays(worker.expiredDays)}
                        </td>
                        <td class="px-3 py-3 text-right">
                          <span
                            class={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                              worker.availableDays < 0
                                ? "bg-rose-100 text-rose-800"
                                : worker.availableDays === 0
                                  ? "bg-stone-100 text-stone-600"
                                  : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {formatDays(worker.availableDays)}
                          </span>
                        </td>
                        <td class="px-3 py-3">
                          <Show
                            when={worker.expiringSoonDays > 0}
                            fallback={<span class="text-stone-400">—</span>}
                          >
                            <span class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              {formatDays(worker.expiringSoonDays)} d. caducan{" "}
                              {worker.nextExpiryDate ? formatIsoToEs(worker.nextExpiryDate) : ""}
                            </span>
                          </Show>
                        </td>
                        <td class="px-4 py-3 text-right">
                          <div class="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openCreateAllocationModal([worker.workerIndex])}
                              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                            >
                              + Días
                            </button>
                            <button
                              type="button"
                              onClick={() => setLedgerWorkerIndex(worker.workerIndex)}
                              class="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                            >
                              Movimientos ({worker.entries.length})
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </div>

      {/* Registry of Vacaciones y Bajas */}
      <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
          <div>
            <h2 class="text-sm font-semibold text-stone-900">
              Registro de Vacaciones y Bajas ({filteredWorkerClosures().length})
            </h2>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por empleado"
              value={filterWorkerIndex()}
              onChange={(e) => setFilterWorkerIndex(e.currentTarget.value)}
              class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            >
              <option value="all">Todos los empleados</option>
              <For each={workers()}>
                {(w) => <option value={String(w.workerIndex)}>{w.workerLabel}</option>}
              </For>
            </select>

            <select
              aria-label="Filtrar por tipo"
              value={filterType()}
              onChange={(e) =>
                setFilterType(e.currentTarget.value as "all" | "holiday" | "exception")
              }
              class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            >
              <option value="all">Todos los tipos</option>
              <option value="holiday">Vacaciones</option>
              <option value="exception">Bajas</option>
            </select>

            <select
              aria-label="Filtrar por estado"
              value={filterStatus()}
              onChange={(e) =>
                setFilterStatus(
                  e.currentTarget.value as "all" | "accepted" | "pending" | "rejected",
                )
              }
              class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            >
              <option value="all">Todos los estados</option>
              <option value="accepted">Aprobada</option>
              <option value="pending">Pendiente</option>
              <option value="rejected">Rechazada</option>
            </select>

            <input
              type="search"
              placeholder="Buscar…"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              class="w-40 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs text-stone-800 placeholder:text-stone-400"
            />
          </div>
        </div>

        <div class="overflow-x-auto">
          <Show
            when={filteredWorkerClosures().length > 0}
            fallback={
              <p class="p-6 text-center text-xs text-stone-500">
                No hay vacaciones ni bajas registradas con los filtros seleccionados.
              </p>
            }
          >
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  <th class="px-4 py-2.5">Empleado</th>
                  <th class="px-3 py-2.5">Tipo</th>
                  <th class="px-3 py-2.5">Descripción</th>
                  <th class="px-3 py-2.5">Periodo</th>
                  <th class="px-3 py-2.5 text-right">Días nat.</th>
                  <th class="px-3 py-2.5">Estado</th>
                  <th class="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                <For each={filteredWorkerClosures()}>
                  {(item) => (
                    <tr class="hover:bg-stone-50/70">
                      <td class="px-4 py-2.5 font-semibold text-stone-900">
                        {item.workerLabel ?? `Empleado #${item.workerIndex}`}
                      </td>
                      <td class="px-3 py-2.5">
                        <span
                          class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.type === "holiday"
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {item.type === "holiday" ? "Vacaciones" : "Baja"}
                        </span>
                      </td>
                      <td class="px-3 py-2.5 text-stone-700">{item.description}</td>
                      <td class="px-3 py-2.5 text-stone-700">
                        {formatIsoToEs(item.fromDate)}
                        <Show when={item.toDate !== item.fromDate}>
                          {" "}
                          – {formatIsoToEs(item.toDate)}
                        </Show>
                      </td>
                      <td class="px-3 py-2.5 text-right font-medium text-stone-700">
                        {item.daysCount}
                      </td>
                      <td class="px-3 py-2.5">
                        <span
                          class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.status === "accepted"
                              ? "bg-emerald-100 text-emerald-800"
                              : item.status === "pending"
                                ? "bg-amber-100 text-amber-900"
                                : item.status === "rejected"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {item.status === "accepted"
                            ? "Aprobada"
                            : item.status === "pending"
                              ? "Pendiente"
                              : item.status === "rejected"
                                ? "Rechazada"
                                : "—"}
                        </span>
                      </td>
                      <td class="px-4 py-2.5 text-right">
                        <div class="inline-flex items-center gap-1.5">
                          <Show when={item.type === "holiday" && item.status === "pending"}>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ kind: "approve", closure: item })}
                              class="cursor-pointer rounded-lg bg-[#56ab29] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#499522]"
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ kind: "reject", closure: item })}
                              class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Rechazar
                            </button>
                          </Show>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ kind: "deleteClosure", closure: item })
                            }
                            class="cursor-pointer rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </div>

      {/* Worker Ledger Drawer / Modal */}
      <Show when={activeLedgerWorker()}>
        {(worker) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Movimientos de ${worker().workerLabel}`}
            class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLedgerWorkerIndex(null);
            }}
          >
            <div class="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
              <div class="flex items-center justify-between border-b border-stone-100 px-5 py-4">
                <div>
                  <h3 class="text-base font-semibold text-stone-900">
                    Movimientos de {worker().workerLabel} · {year()}
                  </h3>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Asignados: {formatDays(worker().allocatedDays)} · Usados:{" "}
                    {formatDays(worker().usedDays)} · Caducados: {formatDays(worker().expiredDays)}{" "}
                    · Disponibles: <strong>{formatDays(worker().availableDays)}</strong>
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreateAllocationModal([worker().workerIndex])}
                    class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#499522]"
                  >
                    + Añadir movimiento
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerWorkerIndex(null)}
                    class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div class="flex-1 overflow-y-auto p-5">
                <Show
                  when={worker().entries.length > 0}
                  fallback={
                    <p class="py-8 text-center text-xs text-stone-500">
                      Sin movimientos registrados en {year()}.
                    </p>
                  }
                >
                  <div class="space-y-2.5">
                    <For each={worker().entries}>
                      {(entry) => {
                        const statusMeta = ENTRY_STATUS_META[entry.status];
                        return (
                          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/40 p-3.5">
                            <div class="space-y-1">
                              <div class="flex flex-wrap items-center gap-2">
                                <span
                                  class={`text-sm font-bold ${
                                    entry.days >= 0 ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {entry.days > 0 ? `+${formatDays(entry.days)}` : formatDays(entry.days)}{" "}
                                  días
                                </span>
                                <span class="rounded-full bg-stone-200/70 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                                  {CATEGORY_LABELS[entry.category]}
                                </span>
                                <span
                                  class={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <div class="text-xs font-medium text-stone-800">
                                {entry.description}
                              </div>
                              <div class="flex flex-wrap gap-3 text-[11px] text-stone-500">
                                <span>
                                  Caducidad:{" "}
                                  {entry.expiresAt ? formatIsoToEs(entry.expiresAt) : "Sin caducidad"}
                                </span>
                                <Show when={entry.days > 0}>
                                  <span>Consumidos: {formatDays(entry.consumedDays)}</span>
                                  <span>Restantes: {formatDays(entry.remainingDays)}</span>
                                  <Show when={entry.expiredDays > 0}>
                                    <span class="text-rose-600">
                                      Caducados: {formatDays(entry.expiredDays)}
                                    </span>
                                  </Show>
                                </Show>
                              </div>
                            </div>

                            <div class="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openEditAllocationModal(worker().workerIndex, entry)
                                }
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    kind: "deleteEntry",
                                    entry,
                                    workerLabel: worker().workerLabel,
                                  })
                                }
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>
            </div>
          </div>
        )}
      </Show>

      {/* Add / Edit Allocation Modal */}
      <Show when={allocationModalMode()}>
        {(mode) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              mode().kind === "create"
                ? "Añadir días de vacaciones"
                : "Editar movimiento de vacaciones"
            }
            class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAllocationModalMode(null);
            }}
          >
            <form
              onSubmit={handleSaveAllocation}
              class="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
            >
              <h3 class="text-base font-semibold text-stone-900">
                {mode().kind === "create"
                  ? `Añadir días de vacaciones (${year()})`
                  : "Editar movimiento de vacaciones"}
              </h3>

              <div class="mt-4 space-y-3.5">
                <Show when={mode().kind === "create"}>
                  <div>
                    <div class="mb-1.5 flex items-center justify-between">
                      <span class="text-xs font-medium text-stone-700">Empleados</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAllocWorkerIndexes(
                            allocWorkerIndexes().length === workers().length
                              ? []
                              : workers().map((w) => w.workerIndex),
                          )
                        }
                        class="cursor-pointer text-[11px] font-medium text-[#36671b] hover:underline"
                      >
                        {allocWorkerIndexes().length === workers().length
                          ? "Deseleccionar todos"
                          : "Seleccionar todos"}
                      </button>
                    </div>
                    <div class="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-stone-200 p-2">
                      <For each={workers()}>
                        {(w) => {
                          const selected = () => allocWorkerIndexes().includes(w.workerIndex);
                          return (
                            <button
                              type="button"
                              onClick={() => toggleAllocWorker(w.workerIndex)}
                              class={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                selected()
                                  ? "border-[#56ab29] bg-emerald-50 text-emerald-900"
                                  : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                              }`}
                            >
                              {w.workerLabel}
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                <div class="grid grid-cols-2 gap-3">
                  <label class="block text-xs font-medium text-stone-700">
                    Categoría
                    <select
                      aria-label="Categoría"
                      value={allocCategory()}
                      onChange={(e) =>
                        handleCategoryChange(e.currentTarget.value as WorkerHolidayCategory)
                      }
                      class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                    >
                      <option value="annual">Cuota anual</option>
                      <option value="carryover">Remanente</option>
                      <option value="extra">Extra</option>
                      <option value="adjustment">Ajuste</option>
                    </select>
                  </label>

                  <label class="block text-xs font-medium text-stone-700">
                    Días (permite 0.5 y negativos)
                    <input
                      type="number"
                      step="0.5"
                      required
                      aria-label="Días"
                      value={allocDays()}
                      onInput={(e) => setAllocDays(e.currentTarget.value)}
                      class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                    />
                  </label>
                </div>

                <label class="block text-xs font-medium text-stone-700">
                  Fecha de caducidad (opcional)
                  <input
                    type="date"
                    aria-label="Fecha de caducidad"
                    value={allocExpiresAt()}
                    onInput={(e) => setAllocExpiresAt(e.currentTarget.value)}
                    class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                  />
                </label>

                <label class="block text-xs font-medium text-stone-700">
                  Descripción
                  <input
                    type="text"
                    required
                    maxLength={200}
                    aria-label="Descripción del movimiento"
                    value={allocDescription()}
                    onInput={(e) => setAllocDescription(e.currentTarget.value)}
                    placeholder="Ej. Cuota anual 2026"
                    class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                  />
                </label>
              </div>

              <div class="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAllocationModalMode(null)}
                  class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy()}
                  class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499522] disabled:opacity-50"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        )}
      </Show>

      {/* Initialize Year Modal */}
      <Show when={showInitYearModal()}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inicializar año de vacaciones"
          class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowInitYearModal(false);
          }}
        >
          <form
            onSubmit={handleInitializeYear}
            class="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
          >
            <h3 class="text-base font-semibold text-stone-900">
              Inicializar año {year()}
            </h3>
            <p class="mt-1 text-xs text-stone-500">
              Copia las cuotas anuales del año origen para los empleados activos que aún no tengan
              movimientos en {year()}.
            </p>

            <div class="mt-4 space-y-3.5">
              <label class="block text-xs font-medium text-stone-700">
                Año origen
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  required
                  aria-label="Año origen"
                  value={initFromYear()}
                  onInput={(e) => setInitFromYear(Number(e.currentTarget.value))}
                  class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                />
              </label>

              <label class="flex items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={initIncludeCarryover()}
                  onChange={(e) => setInitIncludeCarryover(e.currentTarget.checked)}
                />
                Arrastrar días sobrantes como remanente (carryover)
              </label>

              <Show when={initIncludeCarryover()}>
                <label class="block text-xs font-medium text-stone-700">
                  Caducidad del remanente
                  <input
                    type="date"
                    aria-label="Caducidad del remanente"
                    value={initCarryoverExpiresAt()}
                    onInput={(e) => setInitCarryoverExpiresAt(e.currentTarget.value)}
                    class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                  />
                </label>
              </Show>
            </div>

            <div class="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInitYearModal(false)}
                class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499522] disabled:opacity-50"
              >
                Inicializar
              </button>
            </div>
          </form>
        </div>
      </Show>

      {/* Add Holiday / Baja Modal */}
      <Show when={absenceModalType()}>
        {(type) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={type() === "holiday" ? "Nuevas vacaciones" : "Nueva baja"}
            class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAbsenceModalType(null);
            }}
          >
            <form
              onSubmit={handleSaveAbsence}
              class="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
            >
              <h3 class="text-base font-semibold text-stone-900">
                {type() === "holiday" ? "Registrar vacaciones" : "Registrar baja"}
              </h3>

              <div class="mt-4 space-y-3.5">
                <label class="block text-xs font-medium text-stone-700">
                  Empleado
                  <select
                    required
                    aria-label="Empleado"
                    value={absenceWorkerIndex()}
                    onChange={(e) => setAbsenceWorkerIndex(e.currentTarget.value)}
                    class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
                  >
                    <For each={workers()}>
                      {(w) => <option value={String(w.workerIndex)}>{w.workerLabel}</option>}
                    </For>
                  </select>
                </label>

                <div class="grid grid-cols-2 gap-3">
                  <label class="block text-xs font-medium text-stone-700">
                    Desde
                    <input
                      type="date"
                      required
                      aria-label="Desde"
                      value={absenceFromDate()}
                      onInput={(e) => {
                        const val = e.currentTarget.value;
                        setAbsenceFromDate(val);
                        if (absenceToDate() < val) setAbsenceToDate(val);
                      }}
                      class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                    />
                  </label>

                  <label class="block text-xs font-medium text-stone-700">
                    Hasta
                    <input
                      type="date"
                      required
                      aria-label="Hasta"
                      value={absenceToDate()}
                      onInput={(e) => setAbsenceToDate(e.currentTarget.value)}
                      class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                    />
                  </label>
                </div>

                <label class="block text-xs font-medium text-stone-700">
                  Descripción (opcional)
                  <input
                    type="text"
                    maxLength={160}
                    aria-label="Descripción"
                    value={absenceDescription()}
                    onInput={(e) => setAbsenceDescription(e.currentTarget.value)}
                    placeholder={
                      type() === "holiday" ? "Ej. Vacaciones verano" : "Ej. Baja médica"
                    }
                    class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                  />
                </label>
              </div>

              <div class="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAbsenceModalType(null)}
                  class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy()}
                  class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499522] disabled:opacity-50"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        )}
      </Show>

      {/* Confirmation Modal */}
      <Show when={confirmAction()}>
        {(action) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar acción"
            class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setConfirmAction(null);
            }}
          >
            <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
              <h3 class="text-base font-semibold text-stone-900">
                {action().kind === "approve"
                  ? "Aprobar vacaciones"
                  : action().kind === "reject"
                    ? "Rechazar vacaciones"
                    : "Confirmar eliminación"}
              </h3>
              <p class="mt-2 text-xs text-stone-600">
                {action().kind === "approve"
                  ? `¿Confirmas aprobar las vacaciones de ${(action() as { kind: "approve"; closure: AdminClosureItem }).closure.workerLabel ?? "este empleado"}? Se enviará un correo de aviso si tiene email configurado.`
                  : action().kind === "reject"
                    ? `¿Confirmas rechazar la solicitud de ${(action() as { kind: "reject"; closure: AdminClosureItem }).closure.workerLabel ?? "este empleado"}? Se enviará un correo de aviso si tiene email configurado.`
                    : action().kind === "deleteClosure"
                      ? `¿Eliminar el registro "${(action() as { kind: "deleteClosure"; closure: AdminClosureItem }).closure.description}"?`
                      : `¿Eliminar el movimiento "${(action() as { kind: "deleteEntry"; entry: AdminHolidayEntryBalance; workerLabel: string }).entry.description}" de ${(action() as { kind: "deleteEntry"; entry: AdminHolidayEntryBalance; workerLabel: string }).workerLabel}?`}
              </p>

              <div class="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy()}
                  onClick={handleConfirmAction}
                  class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                    action().kind === "approve"
                      ? "bg-[#56ab29] hover:bg-[#499522]"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>

      {/* Timeline Modal */}
      <Show when={showTimeline()}>
        <HolidayTimelineModal
          year={year()}
          workers={workers()}
          closures={allClosures()}
          onClose={() => setShowTimeline(false)}
        />
      </Show>
    </div>
  );
}
