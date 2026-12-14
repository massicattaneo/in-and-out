import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { AddWorkerToCenterModal } from "../components/calendario/AddWorkerToCenterModal";
import { CalendarCoverageView } from "../components/calendario/CalendarCoverageView";
import { CalendarExceptionsPanel } from "../components/calendario/CalendarExceptionsPanel";
import { CalendarMatrixView } from "../components/calendario/CalendarMatrixView";
import {
  cloneWeeksDeep,
  cloneWeekWithFreshTimestamps,
  computeFrequentShiftPresets,
  createEmptyWeek,
  formatIsoDateEs,
  todayIsoMadrid,
  WEEKDAYS,
  type CalendarWeek,
} from "../components/calendario/calendarUtils";
import {
  ShiftEditorModal,
  type ShiftEditorTarget,
} from "../components/calendario/ShiftEditorModal";

export interface CalendarioPageProps {
  adminClient: AdminApiClient;
}

type ActiveTab = { kind: "week"; index: number } | { kind: "exceptions" };

export function CalendarioPage(props: CalendarioPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [calendars, setCalendars] = createSignal<AdminCalendarDetail[]>([]);
  const [centers, setCenters] = createSignal<AdminSettingsCenterSummary[]>([]);
  const [workers, setWorkers] = createSignal<AdminCalendarWorkerOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);

  const [weeks, setWeeks] = createSignal<CalendarWeek[]>([]);
  const [undoStack, setUndoStack] = createSignal<CalendarWeek[][]>([]);
  const [isDirty, setIsDirty] = createSignal(false);

  const [activeTab, setActiveTab] = createSignal<ActiveTab>({ kind: "week", index: 0 });
  const [selectedCenterTab, setSelectedCenterTab] = createSignal<string>("all");
  const [viewMode, setViewMode] = createSignal<"table" | "coverage">("table");
  const [highlightDiff, setHighlightDiff] = createSignal(true);
  const [workerFilter, setWorkerFilter] = createSignal("");

  const [shiftEditorTarget, setShiftEditorTarget] = createSignal<ShiftEditorTarget | null>(null);
  const [addWorkerTarget, setAddWorkerTarget] = createSignal<{
    center: AdminSettingsCenterSummary;
    existingWorkerIndexes: Set<number>;
  } | null>(null);

  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);
  const [reorderingCenterId, setReorderingCenterId] = createSignal<string | null>(null);
  const [confirmDelete, setConfirmDelete] = createSignal(false);

  const [dateModalMode, setDateModalMode] = createSignal<"create" | "edit" | null>(null);
  const [modalFromDate, setModalFromDate] = createSignal(todayIsoMadrid());
  const [modalToDate, setModalToDate] = createSignal(todayIsoMadrid());
  const [copyFromCurrent, setCopyFromCurrent] = createSignal(true);

  const nowMs = Date.now();

  const selectedCalendar = createMemo(() => calendars().find((c) => c.id === selectedId()) ?? null);
  const activeWorkers = createMemo(() => workers().filter((w) => !w.deleted));

  const activeCalendar = createMemo(
    () => calendars().find((c) => c.from <= nowMs && c.to >= nowMs) ?? null,
  );

  const currentAndUpcomingCalendars = createMemo(() => calendars().filter((c) => c.to >= nowMs));
  const historicalCalendars = createMemo(() => calendars().filter((c) => c.to < nowMs));

  const selectedStatus = createMemo<"active" | "upcoming" | "historical" | null>(() => {
    const cal = selectedCalendar();
    if (!cal) return null;
    if (cal.to < nowMs) return "historical";
    if (cal.from > nowMs) return "upcoming";
    return "active";
  });

  const frequentPresets = createMemo(() => computeFrequentShiftPresets(weeks()));

  const futureExceptions = createMemo(() => {
    const cal = selectedCalendar();
    if (!cal) return [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const threshold = todayStart.getTime();
    return [...cal.exceptions]
      .filter((e) => e.timestamp >= threshold)
      .sort((a, b) => a.timestamp - b.timestamp);
  });

  const selectCalendar = (cal: AdminCalendarDetail) => {
    setSelectedId(cal.id);
    setWeeks(cloneWeeksDeep(cal.weeks));
    setUndoStack([]);
    setIsDirty(false);
    setActiveTab({ kind: "week", index: 0 });
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.calendars.list.query();
      setCalendars(res.calendars);
      setCenters(res.centers);
      setWorkers(res.workers);
      if (res.centers.length > 0 && selectedCenterTab() === "all") {
        setSelectedCenterTab(res.centers[0]!.id);
      }
      const currentId = selectedId();
      const target =
        res.calendars.find((c) => c.id === currentId) ??
        res.calendars.find((c) => c.from <= nowMs && c.to >= nowMs) ??
        res.calendars[0] ??
        null;
      if (target) {
        selectCalendar(target);
      } else {
        setSelectedId(null);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los calendarios.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const mutateWeeks = (updater: (prev: CalendarWeek[]) => CalendarWeek[]) => {
    const snapshot = cloneWeeksDeep(weeks());
    setUndoStack((prev) => [...prev.slice(-19), snapshot]);
    setWeeks((prev) => updater(prev));
    setIsDirty(true);
    setSaveSuccess(null);
  };

  const handleUndo = () => {
    const stack = undoStack();
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1]!;
    const nextStack = stack.slice(0, -1);
    setUndoStack(nextStack);
    setWeeks(previous);
    setIsDirty(nextStack.length > 0);
    setSaveSuccess(null);
  };

  const activeWeekIndex = () => {
    const tab = activeTab();
    return tab.kind === "week" ? tab.index : -1;
  };

  const upsertSlotForDays = (
    weekIndex: number,
    centerIndex: number,
    workerIndex: number,
    days: number[],
    from: number,
    to: number,
  ) => {
    const daySet = new Set(days);
    let seedOffset = 0;
    const baseSeed = Date.now();
    mutateWeeks((prev) =>
      prev.map((week, idx) => {
        if (idx !== weekIndex) return week;
        const nextDays = week.days.map((daySlots, dIdx) => {
          if (!daySet.has(dIdx)) return daySlots;
          const filtered = daySlots.filter(
            (s) => !(s.centerIndex === centerIndex && s.workerIndex === workerIndex),
          );
          return [
            ...filtered,
            {
              centerIndex,
              workerIndex,
              from,
              to,
              created: baseSeed + seedOffset++,
            },
          ];
        }) as CalendarWeek["days"];
        return { ...week, days: nextDays };
      }),
    );
  };

  const removeSlotForDays = (
    weekIndex: number,
    centerIndex: number,
    workerIndex: number,
    days: number[],
  ) => {
    const daySet = new Set(days);
    mutateWeeks((prev) =>
      prev.map((week, idx) => {
        if (idx !== weekIndex) return week;
        const nextDays = week.days.map((daySlots, dIdx) =>
          daySet.has(dIdx)
            ? daySlots.filter(
                (s) => !(s.centerIndex === centerIndex && s.workerIndex === workerIndex),
              )
            : daySlots,
        ) as CalendarWeek["days"];
        return { ...week, days: nextDays };
      }),
    );
  };

  const handleAddWeek = () => {
    const nextIdx = weeks().length;
    mutateWeeks((prev) => [...prev, createEmptyWeek(Date.now() + nextIdx)]);
    setActiveTab({ kind: "week", index: nextIdx });
  };

  const handleDuplicateCurrentWeek = () => {
    const idx = activeWeekIndex();
    const current = weeks()[idx];
    if (!current) return;
    const copy = cloneWeekWithFreshTimestamps(current, Date.now());
    const nextIdx = weeks().length;
    mutateWeeks((prev) => [...prev, copy]);
    setActiveTab({ kind: "week", index: nextIdx });
  };

  const handleDeleteCurrentWeek = () => {
    const idx = activeWeekIndex();
    if (idx < 0 || idx >= weeks().length) return;
    mutateWeeks((prev) => prev.filter((_, i) => i !== idx));
    setActiveTab({ kind: "week", index: Math.max(0, idx - 1) });
  };

  const handleReorderWorkers = async (centerId: LegacyCenterId, workerOrder: string[]) => {
    const previousCenters = centers();
    setCenters((prev) => prev.map((c) => (c.id === centerId ? { ...c, workerOrder } : c)));
    setReorderingCenterId(centerId);
    setSaveError(null);
    try {
      const updated = await props.adminClient.calendars.updateWorkerOrder.mutate({
        centerId,
        workerOrder,
      });
      setCenters((prev) =>
        prev.map((c) =>
          c.id === updated.centerId ? { ...c, workerOrder: updated.workerOrder } : c,
        ),
      );
      setSaveSuccess("Orden de empleadas actualizado.");
    } catch (error) {
      setCenters(previousCenters);
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar el orden de las empleadas.",
      );
    } finally {
      setReorderingCenterId(null);
    }
  };

  const handleSaveWeeks = async () => {
    const cal = selectedCalendar();
    if (!cal) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const updated = await props.adminClient.calendars.update.mutate({
        id: cal.id,
        weeks: weeks(),
      });
      setCalendars((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setWeeks(cloneWeeksDeep(updated.weeks));
      setUndoStack([]);
      setIsDirty(false);
      setSaveSuccess("Cambios guardados correctamente.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudieron guardar los turnos.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteException = async (
    exceptionToRemove: AdminCalendarDetail["exceptions"][number],
  ) => {
    const cal = selectedCalendar();
    if (!cal) return;
    setSaving(true);
    setSaveError(null);
    try {
      const nextExceptions = cal.exceptions.filter(
        (e) =>
          !(
            e.timestamp === exceptionToRemove.timestamp &&
            e.workerIndex === exceptionToRemove.workerIndex &&
            e.centerIndex === exceptionToRemove.centerIndex &&
            e.from === exceptionToRemove.from &&
            e.to === exceptionToRemove.to
          ),
      );
      const updated = await props.adminClient.calendars.update.mutate({
        id: cal.id,
        exceptions: nextExceptions,
      });
      setCalendars((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setSaveSuccess("Excepción eliminada.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar la excepción.");
    } finally {
      setSaving(false);
    }
  };

  const handleDateModalSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const mode = dateModalMode();
    if (!mode) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      if (mode === "create") {
        const current = selectedCalendar();
        if (current && copyFromCurrent()) {
          const res = await props.adminClient.calendars.clone.mutate({
            id: current.id,
            changeDate: modalFromDate(),
          });
          setCalendars((prev) =>
            [res.created, ...prev.map((c) => (c.id === res.closed.id ? res.closed : c))].sort(
              (a, b) => b.from - a.from,
            ),
          );
          selectCalendar(res.created);
          setDateModalMode(null);
          setSaveSuccess("Nuevo horario creado a partir del actual.");
        } else {
          const created = await props.adminClient.calendars.create.mutate({
            fromDate: modalFromDate(),
            toDate: modalToDate(),
          });
          setCalendars((prev) => [created, ...prev].sort((a, b) => b.from - a.from));
          selectCalendar(created);
          setDateModalMode(null);
          setSaveSuccess("Horario creado correctamente.");
        }
      } else {
        const cal = selectedCalendar();
        if (!cal) return;
        const updated = await props.adminClient.calendars.update.mutate({
          id: cal.id,
          fromDate: modalFromDate(),
          toDate: modalToDate(),
        });
        setCalendars((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)).sort((a, b) => b.from - a.from),
        );
        selectCalendar(updated);
        setDateModalMode(null);
        setSaveSuccess("Fechas actualizadas correctamente.");
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudieron guardar las fechas.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCalendar = async () => {
    const cal = selectedCalendar();
    if (!cal) return;
    setSaving(true);
    setSaveError(null);
    try {
      await props.adminClient.calendars.delete.mutate({ id: cal.id });
      const remaining = calendars().filter((c) => c.id !== cal.id);
      setCalendars(remaining);
      setConfirmDelete(false);
      if (remaining[0]) {
        selectCalendar(remaining[0]);
      } else {
        setSelectedId(null);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar el horario.");
    } finally {
      setSaving(false);
    }
  };

  const currentWeek = createMemo(() => {
    const idx = activeWeekIndex();
    return idx >= 0 ? (weeks()[idx] ?? null) : null;
  });

  const visibleCenters = createMemo(() => {
    const tab = selectedCenterTab();
    if (tab === "all") return centers();
    const matched = centers().filter((c) => c.id === tab);
    return matched.length > 0 ? matched : centers();
  });

  const workerCountForCenterInCurrentWeek = (centerIndex: number): number => {
    const w = currentWeek();
    if (!w) return 0;
    const set = new Set<number>();
    for (const { day } of WEEKDAYS) {
      for (const slot of w.days[day] ?? []) {
        if (slot.centerIndex === centerIndex) set.add(slot.workerIndex);
      }
    }
    return set.size;
  };

  return (
    <div class="h-full overflow-y-auto bg-[#eeeeee] p-4 md:p-6">
      <div class="mx-auto max-w-7xl space-y-4">
        {/* Top bar: calendar selector + global actions */}
        <header class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-base font-bold text-stone-900">Calendario</h1>

            <Show when={!loading() && calendars().length > 0}>
              <select
                aria-label="Seleccionar horario"
                value={selectedId() ?? ""}
                onChange={(e) => {
                  const found = calendars().find((c) => c.id === e.currentTarget.value);
                  if (found) selectCalendar(found);
                }}
                class="rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
              >
                <Show when={currentAndUpcomingCalendars().length > 0}>
                  <optgroup label="Activos y próximos">
                    <For each={currentAndUpcomingCalendars()}>
                      {(cal) => (
                        <option value={cal.id}>
                          {cal.from <= nowMs ? "● Activo · " : "Próximo · "}
                          {formatIsoDateEs(cal.fromDate)} – {formatIsoDateEs(cal.toDate)} (
                          {cal.weeks.length} sem.)
                        </option>
                      )}
                    </For>
                  </optgroup>
                </Show>
                <Show when={historicalCalendars().length > 0}>
                  <optgroup label={`Histórico (${historicalCalendars().length})`}>
                    <For each={historicalCalendars()}>
                      {(cal) => (
                        <option value={cal.id}>
                          {formatIsoDateEs(cal.fromDate)} – {formatIsoDateEs(cal.toDate)} (
                          {cal.weeks.length} sem.)
                        </option>
                      )}
                    </For>
                  </optgroup>
                </Show>
              </select>
            </Show>

            <Show when={selectedStatus() === "active"}>
              <span class="rounded-full bg-[#56ab29]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b]">
                Activo
              </span>
            </Show>
            <Show when={selectedStatus() === "upcoming"}>
              <span class="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
                Próximo
              </span>
            </Show>
            <Show when={selectedStatus() === "historical"}>
              <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Histórico
              </span>
            </Show>

            <button
              type="button"
              onClick={() => {
                const today = todayIsoMadrid();
                setModalFromDate(today);
                setModalToDate(today);
                setCopyFromCurrent(Boolean(selectedCalendar()));
                setDateModalMode("create");
              }}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50"
            >
              + Nuevo horario
            </button>
          </div>

          <Show when={selectedCalendar()}>
            {(cal) => (
              <div class="flex flex-wrap items-center gap-2">
                <Show when={isDirty()}>
                  <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    Cambios sin guardar
                  </span>
                </Show>

                <button
                  type="button"
                  disabled={undoStack().length === 0}
                  onClick={handleUndo}
                  class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Deshacer
                </button>

                <button
                  type="button"
                  disabled={saving() || !isDirty()}
                  onClick={() => void handleSaveWeeks()}
                  class={`cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    isDirty()
                      ? "bg-[#56ab29] ring-2 ring-[#56ab29]/30 hover:bg-[#499322]"
                      : "bg-[#56ab29]"
                  }`}
                >
                  {saving() ? "Guardando..." : "Guardar cambios"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModalFromDate(cal().fromDate);
                    setModalToDate(cal().toDate);
                    setDateModalMode("edit");
                  }}
                  class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Fechas
                </button>

                <Show
                  when={confirmDelete()}
                  fallback={
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Eliminar
                    </button>
                  }
                >
                  <button
                    type="button"
                    disabled={saving()}
                    onClick={() => void handleDeleteCalendar()}
                    class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
                  >
                    Cancelar
                  </button>
                </Show>
              </div>
            )}
          </Show>
        </header>

        {/* Historical notice banner */}
        <Show when={selectedStatus() === "historical" && activeCalendar()}>
          {(active) => (
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <span>
                Estás consultando un <strong>horario histórico</strong>.
              </span>
              <button
                type="button"
                onClick={() => selectCalendar(active())}
                class="cursor-pointer rounded-lg bg-amber-900 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Volver al activo
              </button>
            </div>
          )}
        </Show>

        <Show when={loadError()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
            >
              <div class="font-semibold">{err()}</div>
              <button
                type="button"
                onClick={() => void loadData()}
                class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-3 py-1.5 font-medium text-white"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show when={saveError()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
            >
              {err()}
            </div>
          )}
        </Show>

        <Show when={saveSuccess()}>
          {(msg) => (
            <div
              role="status"
              class="rounded-xl border border-[#56ab29]/30 bg-[#f2f9ee] px-4 py-2.5 text-xs font-medium text-[#36671b]"
            >
              {msg()}
            </div>
          )}
        </Show>

        <Show
          when={!loading()}
          fallback={
            <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
              Cargando calendario...
            </div>
          }
        >
          <Show
            when={selectedCalendar()}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                <p>No hay horarios creados todavía.</p>
                <button
                  type="button"
                  onClick={() => {
                    const today = todayIsoMadrid();
                    setModalFromDate(today);
                    setModalToDate(today);
                    setDateModalMode("create");
                  }}
                  class="mt-3 cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
                >
                  + Crear primer horario
                </button>
              </div>
            }
          >
            {/* Week tabs + view switch toolbar */}
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 shadow-2xs">
              <div
                role="tablist"
                aria-label="Semanas del horario"
                class="flex flex-wrap items-center gap-1.5"
              >
                <For each={weeks()}>
                  {(_, idx) => {
                    const isSelected = () =>
                      activeTab().kind === "week" &&
                      (activeTab() as { kind: "week"; index: number }).index === idx();
                    return (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isSelected()}
                        onClick={() => setActiveTab({ kind: "week", index: idx() })}
                        class={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                          isSelected()
                            ? "bg-[#111111] text-white shadow-2xs"
                            : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                        }`}
                      >
                        Semana {idx() + 1}
                      </button>
                    );
                  }}
                </For>

                <button
                  type="button"
                  onClick={handleAddWeek}
                  class="cursor-pointer rounded-xl border border-dashed border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600 transition hover:border-[#56ab29] hover:text-[#36671b]"
                >
                  + Semana
                </button>

                <span aria-hidden="true" class="mx-1 h-4 w-px bg-stone-200" />

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab().kind === "exceptions"}
                  onClick={() => setActiveTab({ kind: "exceptions" })}
                  class={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab().kind === "exceptions"
                      ? "bg-[#111111] text-white shadow-2xs"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  Excepciones ({futureExceptions().length})
                </button>
              </div>

              <Show when={activeTab().kind === "week" && currentWeek()}>
                <div class="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={workerFilter()}
                    onInput={(e) => setWorkerFilter(e.currentTarget.value)}
                    placeholder="Filtrar empleada..."
                    class="w-36 rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />

                  <Show when={activeWeekIndex() > 0 && viewMode() === "table"}>
                    <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-[11px] font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={highlightDiff()}
                        onChange={(e) => setHighlightDiff(e.currentTarget.checked)}
                        class="h-3.5 w-3.5 accent-amber-600"
                      />
                      Cambios vs S1
                    </label>
                  </Show>

                  <div class="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      class={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                        viewMode() === "table"
                          ? "bg-white text-stone-900 shadow-2xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      Tabla
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("coverage")}
                      class={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                        viewMode() === "coverage"
                          ? "bg-white text-stone-900 shadow-2xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      Cobertura
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleDuplicateCurrentWeek}
                    class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteCurrentWeek}
                    class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                  >
                    Quitar semana
                  </button>
                </div>
              </Show>
            </div>

            {/* Active tab content */}
            <Show
              when={activeTab().kind === "week"}
              fallback={
                <CalendarExceptionsPanel
                  calendarFromDate={selectedCalendar()?.fromDate ?? todayIsoMadrid()}
                  weeks={weeks()}
                  exceptions={futureExceptions()}
                  centers={centers()}
                  workers={workers()}
                  saving={saving()}
                  onDelete={(ex) => void handleDeleteException(ex)}
                />
              }
            >
              <Show
                when={currentWeek()}
                fallback={
                  <div class="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500">
                    Este horario no tiene semanas todavía. Pulsa <strong>+ Semana</strong> para
                    añadir la primera.
                  </div>
                }
              >
                {(week) => (
                  <div class="space-y-3">
                    {/* Center tabs */}
                    <Show when={centers().length > 1}>
                      <div
                        role="tablist"
                        aria-label="Filtrar por centro"
                        class="flex flex-wrap items-center gap-1.5"
                      >
                        <For each={centers()}>
                          {(center) => {
                            const isSelected = () => selectedCenterTab() === center.id;
                            const count = () => workerCountForCenterInCurrentWeek(center.index);
                            return (
                              <button
                                type="button"
                                role="tab"
                                aria-selected={isSelected()}
                                onClick={() => setSelectedCenterTab(center.id)}
                                class={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                                  isSelected()
                                    ? "border-[#56ab29] bg-white text-stone-950 shadow-2xs ring-1 ring-[#56ab29]/30"
                                    : "border-stone-200 bg-white/70 text-stone-600 hover:bg-white hover:text-stone-900"
                                }`}
                              >
                                <span
                                  class="h-2.5 w-2.5 rounded-full border border-black/10"
                                  style={{ "background-color": center.color || "#56ab29" }}
                                />
                                <span>{center.label}</span>
                                <span
                                  class={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    isSelected()
                                      ? "bg-[#f2f9ee] text-[#36671b]"
                                      : "bg-stone-100 text-stone-500"
                                  }`}
                                >
                                  {count()}
                                </span>
                              </button>
                            );
                          }}
                        </For>

                        <button
                          type="button"
                          role="tab"
                          aria-selected={selectedCenterTab() === "all"}
                          onClick={() => setSelectedCenterTab("all")}
                          class={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                            selectedCenterTab() === "all"
                              ? "border-[#111111] bg-[#111111] text-white shadow-2xs"
                              : "border-stone-200 bg-white/70 text-stone-600 hover:bg-white hover:text-stone-900"
                          }`}
                        >
                          Todos
                        </button>
                      </div>
                    </Show>

                    <Show
                      when={viewMode() === "table"}
                      fallback={
                        <CalendarCoverageView
                          week={week()}
                          centers={visibleCenters()}
                          workers={workers()}
                          onEditCell={setShiftEditorTarget}
                        />
                      }
                    >
                      <CalendarMatrixView
                        week={week()}
                        baseWeek={activeWeekIndex() > 0 ? weeks()[0] : undefined}
                        highlightDiff={highlightDiff() && activeWeekIndex() > 0}
                        centers={visibleCenters()}
                        allCenters={centers()}
                        workers={workers()}
                        workerFilter={workerFilter()}
                        onEditCell={setShiftEditorTarget}
                        onOpenAddWorker={(center, existingWorkerIndexes) =>
                          setAddWorkerTarget({ center, existingWorkerIndexes })
                        }
                        onRemoveWorkerFromCenter={(centerIndex, workerIndex) =>
                          removeSlotForDays(
                            activeWeekIndex(),
                            centerIndex,
                            workerIndex,
                            [0, 1, 2, 3, 4, 5, 6],
                          )
                        }
                        onReorderWorkers={(centerId, workerOrder) =>
                          void handleReorderWorkers(centerId, workerOrder)
                        }
                        reorderingCenterId={reorderingCenterId()}
                      />
                    </Show>
                  </div>
                )}
              </Show>
            </Show>
          </Show>
        </Show>

        {/* Inline shift editor modal */}
        <Show when={shiftEditorTarget()}>
          {(target) => (
            <ShiftEditorModal
              target={target()}
              presets={frequentPresets()}
              onSaveDay={(from, to) => {
                upsertSlotForDays(
                  activeWeekIndex(),
                  target().centerIndex,
                  target().workerIndex,
                  [target().day],
                  from,
                  to,
                );
                setShiftEditorTarget(null);
              }}
              onApplyAllWeekdays={(from, to) => {
                upsertSlotForDays(
                  activeWeekIndex(),
                  target().centerIndex,
                  target().workerIndex,
                  WEEKDAYS.map((d) => d.day),
                  from,
                  to,
                );
                setShiftEditorTarget(null);
              }}
              onRemoveDay={() => {
                removeSlotForDays(activeWeekIndex(), target().centerIndex, target().workerIndex, [
                  target().day,
                ]);
                setShiftEditorTarget(null);
              }}
              onRemoveAllWeekdays={() => {
                removeSlotForDays(
                  activeWeekIndex(),
                  target().centerIndex,
                  target().workerIndex,
                  WEEKDAYS.map((d) => d.day),
                );
                setShiftEditorTarget(null);
              }}
              onClose={() => setShiftEditorTarget(null)}
            />
          )}
        </Show>

        {/* Add worker to center modal */}
        <Show when={addWorkerTarget()}>
          {(target) => (
            <AddWorkerToCenterModal
              centerLabel={target().center.label}
              workers={activeWorkers()}
              existingWorkerIndexes={target().existingWorkerIndexes}
              presets={frequentPresets()}
              onAdd={(workerIndex, days, from, to) => {
                upsertSlotForDays(
                  activeWeekIndex(),
                  target().center.index,
                  workerIndex,
                  days,
                  from,
                  to,
                );
                setAddWorkerTarget(null);
              }}
              onClose={() => setAddWorkerTarget(null)}
            />
          )}
        </Show>

        {/* Create / Edit dates modal */}
        <Show when={dateModalMode()}>
          {(mode) => {
            const isCloningFlow = () =>
              mode() === "create" && Boolean(selectedCalendar()) && copyFromCurrent();
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={mode() === "create" ? "Nuevo horario" : "Modificar fechas"}
                class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setDateModalMode(null);
                }}
              >
                <form
                  onSubmit={(e) => void handleDateModalSubmit(e)}
                  class="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
                >
                  <div>
                    <h3 class="text-base font-bold text-stone-900">
                      {mode() === "create" ? "Nuevo horario" : "Modificar fechas del horario"}
                    </h3>
                    <Show when={mode() === "create"}>
                      <p class="mt-1 text-xs leading-relaxed text-stone-600">
                        <Show
                          when={isCloningFlow()}
                          fallback="Se creará un horario vacío sin turnos asignados entre las fechas seleccionadas."
                        >
                          El horario actual (
                          <strong>
                            {formatIsoDateEs(selectedCalendar()!.fromDate)} –{" "}
                            {formatIsoDateEs(selectedCalendar()!.toDate)}
                          </strong>
                          ) se cerrará automáticamente el día anterior a la fecha de inicio. El
                          nuevo horario copiará todos los turnos con las semanas rotadas
                          automáticamente y heredará las excepciones futuras a partir de esa fecha.
                        </Show>
                      </p>
                    </Show>
                  </div>

                  <Show when={mode() === "create" && selectedCalendar()}>
                    <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-xs text-stone-800">
                      <input
                        type="checkbox"
                        checked={copyFromCurrent()}
                        onChange={(e) => setCopyFromCurrent(e.currentTarget.checked)}
                        class="mt-0.5 h-4 w-4 accent-[#56ab29]"
                      />
                      <span>
                        <strong class="block font-semibold text-stone-900">
                          Copiar turnos del horario actual (recomendado)
                        </strong>
                        <span class="text-stone-500">
                          Desmárcalo solo si quieres crear un horario completamente vacío desde
                          cero.
                        </span>
                      </span>
                    </label>
                  </Show>

                  <Show
                    when={isCloningFlow()}
                    fallback={
                      <div class="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            for="cal-modal-from"
                            class="block text-xs font-semibold text-stone-600 uppercase"
                          >
                            Desde
                          </label>
                          <input
                            id="cal-modal-from"
                            type="date"
                            required
                            value={modalFromDate()}
                            onInput={(e) => setModalFromDate(e.currentTarget.value)}
                            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label
                            for="cal-modal-to"
                            class="block text-xs font-semibold text-stone-600 uppercase"
                          >
                            Hasta
                          </label>
                          <input
                            id="cal-modal-to"
                            type="date"
                            required
                            value={modalToDate()}
                            onInput={(e) => setModalToDate(e.currentTarget.value)}
                            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    }
                  >
                    <div>
                      <label
                        for="cal-modal-from"
                        class="block text-xs font-semibold text-stone-600 uppercase"
                      >
                        Fecha de inicio del nuevo horario
                      </label>
                      <input
                        id="cal-modal-from"
                        type="date"
                        required
                        value={modalFromDate()}
                        onInput={(e) => setModalFromDate(e.currentTarget.value)}
                        class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </Show>

                  <div class="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDateModalMode(null)}
                      class="cursor-pointer rounded-xl border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={saving()}
                      class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
                    >
                      {saving()
                        ? "Guardando..."
                        : mode() === "create"
                          ? "Crear horario"
                          : "Guardar fechas"}
                    </button>
                  </div>
                </form>
              </div>
            );
          }}
        </Show>
      </div>
    </div>
  );
}
