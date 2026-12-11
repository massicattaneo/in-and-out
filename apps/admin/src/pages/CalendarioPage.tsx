import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";

export interface CalendarioPageProps {
  adminClient: AdminApiClient;
}

type CalendarWeek = AdminCalendarDetail["weeks"][number];
type CalendarSlot = CalendarWeek["days"][number][number];

const WORKING_HOURS: number[] = [];
for (let h = 9; h <= 21; h += 0.25) {
  WORKING_HOURS.push(h);
}

const WEEKDAYS = [
  { day: 1, label: "Lunes" },
  { day: 2, label: "Martes" },
  { day: 3, label: "Miércoles" },
  { day: 4, label: "Jueves" },
  { day: 5, label: "Viernes" },
] as const;

function formatDecimalHour(value: number): string {
  const hours = Math.floor(value);
  const mins = Math.round((value - hours) * 60);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function formatIsoDateEs(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatTimestampEs(ts: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ts));
}

function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function createEmptyWeek(seed: number): CalendarWeek {
  return {
    created: seed,
    days: [[], [], [], [], [], [], []],
  };
}

function cloneWeekWithFreshTimestamps(week: CalendarWeek, baseSeed: number): CalendarWeek {
  let offset = 1;
  const cloneSlots = (slots: CalendarSlot[]): CalendarSlot[] =>
    slots.map((slot) => ({
      ...slot,
      created: baseSeed + offset++,
    }));

  return {
    created: baseSeed,
    days: [
      cloneSlots(week.days[0]),
      cloneSlots(week.days[1]),
      cloneSlots(week.days[2]),
      cloneSlots(week.days[3]),
      cloneSlots(week.days[4]),
      cloneSlots(week.days[5]),
      cloneSlots(week.days[6]),
    ],
  };
}

export function CalendarioPage(props: CalendarioPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [calendars, setCalendars] = createSignal<AdminCalendarDetail[]>([]);
  const [centers, setCenters] = createSignal<AdminSettingsCenterSummary[]>([]);
  const [workers, setWorkers] = createSignal<AdminCalendarWorkerOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const [weeks, setWeeks] = createSignal<CalendarWeek[]>([]);
  const [expandedWeekIdx, setExpandedWeekIdx] = createSignal<number>(0);
  const [clipboardWeek, setClipboardWeek] = createSignal<CalendarWeek | null>(null);

  const [slotFrom, setSlotFrom] = createSignal<number>(9.5);
  const [slotTo, setSlotTo] = createSignal<number>(18);
  const [activeWorkerIndex, setActiveWorkerIndex] = createSignal<number | null>(null);
  const [draggedWorkerIndex, setDraggedWorkerIndex] = createSignal<number | null>(null);

  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);
  const [confirmDelete, setConfirmDelete] = createSignal(false);

  const [dateModalMode, setDateModalMode] = createSignal<"create" | "edit" | null>(null);
  const [modalFromDate, setModalFromDate] = createSignal(todayIsoMadrid());
  const [modalToDate, setModalToDate] = createSignal(todayIsoMadrid());

  const [cloneModalOpen, setCloneModalOpen] = createSignal(false);
  const [cloneChangeDate, setCloneChangeDate] = createSignal(todayIsoMadrid());

  const selectedCalendar = createMemo(
    () => calendars().find((c) => c.id === selectedId()) ?? null,
  );
  const activeWorkers = createMemo(() => workers().filter((w) => !w.deleted));

  const filteredCalendars = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return calendars();
    return calendars().filter(
      (c) =>
        `${formatIsoDateEs(c.fromDate)} - ${formatIsoDateEs(c.toDate)}`
          .toLowerCase()
          .includes(q) ||
        c.fromDate.includes(q) ||
        c.toDate.includes(q),
    );
  });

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
    setWeeks(
      cal.weeks.map((w) => ({
        created: w.created,
        days: [
          [...w.days[0]],
          [...w.days[1]],
          [...w.days[2]],
          [...w.days[3]],
          [...w.days[4]],
          [...w.days[5]],
          [...w.days[6]],
        ],
      })),
    );
    setExpandedWeekIdx(0);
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
      const currentId = selectedId();
      const target =
        res.calendars.find((c) => c.id === currentId) ?? res.calendars[0] ?? null;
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

  const assignWorkerToCell = (weekIndex: number, day: number, centerIndex: number, workerIndex: number) => {
    const from = slotFrom();
    const to = slotTo();
    if (to <= from) {
      setSaveError("La hora de fin debe ser posterior a la hora de inicio.");
      return;
    }
    setSaveError(null);
    setWeeks((prev) =>
      prev.map((week, idx) => {
        if (idx !== weekIndex) return week;
        const nextDays = week.days.map((daySlots, dIdx) =>
          dIdx === day
            ? [
                ...daySlots,
                {
                  centerIndex,
                  workerIndex,
                  from,
                  to,
                  created: Date.now() + Math.floor(Math.random() * 1000),
                },
              ]
            : daySlots,
        ) as CalendarWeek["days"];
        return { ...week, days: nextDays };
      }),
    );
  };

  const removeSlot = (weekIndex: number, day: number, slotCreated: number) => {
    setWeeks((prev) =>
      prev.map((week, idx) => {
        if (idx !== weekIndex) return week;
        const nextDays = week.days.map((daySlots, dIdx) =>
          dIdx === day ? daySlots.filter((s) => s.created !== slotCreated) : daySlots,
        ) as CalendarWeek["days"];
        return { ...week, days: nextDays };
      }),
    );
  };

  const handleAddWeek = () => {
    const nextIdx = weeks().length;
    setWeeks((prev) => [...prev, createEmptyWeek(Date.now() + nextIdx)]);
    setExpandedWeekIdx(nextIdx);
  };

  const handlePasteWeek = (targetIndex: number) => {
    const clip = clipboardWeek();
    if (!clip) return;
    const fresh = cloneWeekWithFreshTimestamps(clip, Date.now());
    setWeeks((prev) => prev.map((w, idx) => (idx === targetIndex ? fresh : w)));
  };

  const handleDeleteWeek = (targetIndex: number) => {
    setWeeks((prev) => prev.filter((_, idx) => idx !== targetIndex));
    setExpandedWeekIdx(0);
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
      selectCalendar(updated);
      setSaveSuccess("Cambios guardados correctamente.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudieron guardar los turnos.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteException = async (exceptionToRemove: AdminCalendarDetail["exceptions"][number]) => {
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
      selectCalendar(updated);
      setSaveSuccess("Excepción eliminada.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar la excepción.",
      );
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
        const created = await props.adminClient.calendars.create.mutate({
          fromDate: modalFromDate(),
          toDate: modalToDate(),
        });
        setCalendars((prev) => [created, ...prev].sort((a, b) => b.from - a.from));
        selectCalendar(created);
        setDateModalMode(null);
        setSaveSuccess("Horario creado correctamente.");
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
      setSaveError(
        error instanceof Error ? error.message : "No se pudieron guardar las fechas.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCloneSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const cal = selectedCalendar();
    if (!cal) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const res = await props.adminClient.calendars.clone.mutate({
        id: cal.id,
        changeDate: cloneChangeDate(),
      });
      setCalendars((prev) =>
        [res.created, ...prev.map((c) => (c.id === res.closed.id ? res.closed : c))].sort(
          (a, b) => b.from - a.from,
        ),
      );
      selectCalendar(res.created);
      setCloneModalOpen(false);
      setSaveSuccess("Horario clonado correctamente.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo clonar el horario.",
      );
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
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar el horario.",
      );
    } finally {
      setSaving(false);
    }
  };

  const nowMs = Date.now();

  return (
    <CatalogMasterDetailLayout
      hasSelection={Boolean(selectedCalendar())}
      onClearSelection={() => setSelectedId(null)}
      sidebarWidthClass="lg:w-72 xl:w-80"
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Calendario</h1>
              <button
                type="button"
                onClick={() => {
                  const today = todayIsoMadrid();
                  setModalFromDate(today);
                  setModalToDate(today);
                  setDateModalMode("create");
                }}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nuevo
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Filtrar por fecha..."
              class="mt-3 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <Show when={loadError()}>
              {(err) => (
                <div class="m-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <div>{err()}</div>
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </Show>

            <Show
              when={!loading()}
              fallback={<p class="p-4 text-xs text-stone-500">Cargando calendarios...</p>}
            >
              <div class="space-y-1">
                <For each={filteredCalendars()}>
                  {(cal) => {
                    const isSelected = () => selectedId() === cal.id;
                    const isActive = () => cal.from <= nowMs && cal.to >= nowMs;
                    return (
                      <button
                        type="button"
                        onClick={() => selectCalendar(cal)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold">
                            {formatIsoDateEs(cal.fromDate)} – {formatIsoDateEs(cal.toDate)}
                          </div>
                          <div class="mt-0.5 text-[11px] text-stone-500">
                            {cal.weeks.length} semana{cal.weeks.length === 1 ? "" : "s"}
                          </div>
                        </div>
                        <Show when={isActive()}>
                          <span class="shrink-0 rounded-full bg-[#56ab29]/15 px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                            Activo
                          </span>
                        </Show>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>
      }
      emptyState={
        <div class="flex h-full flex-col items-center justify-center gap-3 p-8 text-sm text-stone-500">
          <p>Selecciona un horario o crea uno nuevo.</p>
          <button
            type="button"
            onClick={() => {
              const today = todayIsoMadrid();
              setModalFromDate(today);
              setModalToDate(today);
              setDateModalMode("create");
            }}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
          >
            + Añadir horario
          </button>
        </div>
      }
      detail={
        <Show when={selectedCalendar()}>
          {(cal) => (
            <div class="space-y-4 p-4 md:p-5">
              {/* Header & primary actions */}
              <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                <div>
                  <h2 class="text-base font-bold text-stone-900">
                    Horario: {formatIsoDateEs(cal().fromDate)} – {formatIsoDateEs(cal().toDate)}
                  </h2>
                  <p class="text-xs text-stone-500">
                    Arrastra un empleado o selecciónalo para asignarlo a cualquier día y centro.
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving()}
                    onClick={() => void handleSaveWeeks()}
                    class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
                  >
                    {saving() ? "Guardando..." : "Guardar cambios"}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddWeek}
                    class="cursor-pointer rounded-xl bg-[#111111] px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                  >
                    + Añadir semana
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalFromDate(cal().fromDate);
                      setModalToDate(cal().toDate);
                      setDateModalMode("edit");
                    }}
                    class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Modificar fechas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCloneChangeDate(todayIsoMadrid());
                      setCloneModalOpen(true);
                    }}
                    class="cursor-pointer rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    Clonar horario
                  </button>

                  <Show
                    when={confirmDelete()}
                    fallback={
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Eliminar
                      </button>
                    }
                  >
                    <button
                      type="button"
                      disabled={saving()}
                      onClick={() => void handleDeleteCalendar()}
                      class="cursor-pointer rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Confirmar eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-700"
                    >
                      Cancelar
                    </button>
                  </Show>
                </div>
              </div>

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

              {/* Shift time selector + worker chips */}
              <section class="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="text-xs font-semibold tracking-wide text-stone-600 uppercase">
                    Franja horaria:
                  </span>
                  <select
                    aria-label="Hora inicio turno"
                    value={slotFrom()}
                    onChange={(e) => setSlotFrom(Number(e.currentTarget.value))}
                    class="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-900"
                  >
                    <For each={WORKING_HOURS}>
                      {(h) => <option value={h}>{formatDecimalHour(h)}</option>}
                    </For>
                  </select>
                  <span class="text-xs text-stone-400">a</span>
                  <select
                    aria-label="Hora fin turno"
                    value={slotTo()}
                    onChange={(e) => setSlotTo(Number(e.currentTarget.value))}
                    class="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-900"
                  >
                    <For each={WORKING_HOURS}>
                      {(h) => <option value={h}>{formatDecimalHour(h)}</option>}
                    </For>
                  </select>
                </div>

                <div class="mt-3 flex flex-wrap gap-1.5">
                  <For each={activeWorkers()}>
                    {(worker) => {
                      const isSelected = () => activeWorkerIndex() === worker.index;
                      return (
                        <button
                          type="button"
                          draggable
                          onDragStart={() => setDraggedWorkerIndex(worker.index)}
                          onDragEnd={() => setDraggedWorkerIndex(null)}
                          onClick={() =>
                            setActiveWorkerIndex((prev) =>
                              prev === worker.index ? null : worker.index,
                            )
                          }
                          class={`cursor-grab rounded-full border px-3 py-1 text-xs font-medium transition active:cursor-grabbing ${
                            isSelected()
                              ? "border-[#56ab29] bg-[#56ab29] text-white shadow-2xs"
                              : "border-stone-300 bg-stone-50 text-stone-800 hover:border-stone-400 hover:bg-stone-100"
                          }`}
                        >
                          {worker.label}
                        </button>
                      );
                    }}
                  </For>
                </div>
              </section>

              {/* Weeks accordion */}
              <div class="space-y-3">
                <Show
                  when={weeks().length > 0}
                  fallback={
                    <div class="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-xs text-stone-500">
                      Este calendario no tiene semanas todavía. Pulsa <strong>+ Añadir semana</strong>.
                    </div>
                  }
                >
                  <For each={weeks()}>
                    {(week, weekIdx) => {
                      const isOpen = () => expandedWeekIdx() === weekIdx();
                      return (
                        <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
                          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50 px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedWeekIdx((prev) => (prev === weekIdx() ? -1 : weekIdx()))
                              }
                              class="cursor-pointer text-sm font-bold text-stone-900"
                            >
                              {isOpen() ? "▾" : "▸"} SEMANA {weekIdx() + 1}
                            </button>

                            <div class="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setClipboardWeek(week)}
                                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                              >
                                Copiar
                              </button>
                              <button
                                type="button"
                                disabled={!clipboardWeek()}
                                onClick={() => handlePasteWeek(weekIdx())}
                                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                              >
                                Pegar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWeek(weekIdx())}
                                class="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                              >
                                Eliminar semana
                              </button>
                            </div>
                          </div>

                          <Show when={isOpen()}>
                            <div class="overflow-x-auto p-3">
                              <div class="min-w-[700px] space-y-2">
                                <For each={centers()}>
                                  {(center) => (
                                    <div class="grid grid-cols-[110px_repeat(5,minmax(120px,1fr))] gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-2">
                                      <div class="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                                        <span
                                          class="h-2.5 w-2.5 shrink-0 rounded-full"
                                          style={{ "background-color": center.color || "#56ab29" }}
                                        />
                                        <span class="truncate">{center.label}</span>
                                      </div>

                                      <For each={WEEKDAYS}>
                                        {({ day, label: dayLabel }) => {
                                          const cellSlots = () =>
                                            (week.days[day] ?? []).filter(
                                              (s) => s.centerIndex === center.index,
                                            );
                                          return (
                                            <div
                                              onDragOver={(e) => e.preventDefault()}
                                              onDrop={(e) => {
                                                e.preventDefault();
                                                const wIdx = draggedWorkerIndex();
                                                if (wIdx !== null) {
                                                  assignWorkerToCell(weekIdx(), day, center.index, wIdx);
                                                }
                                              }}
                                              class="rounded-lg border border-dashed border-stone-300 bg-white p-1.5"
                                            >
                                              <div class="mb-1 flex items-center justify-between gap-1 border-b border-stone-100 pb-1">
                                                <span class="text-[11px] font-semibold text-stone-600">
                                                  {dayLabel}
                                                </span>
                                                <Show when={activeWorkerIndex() !== null}>
                                                  <button
                                                    type="button"
                                                    aria-label={`Asignar a ${center.label} ${dayLabel}`}
                                                    onClick={() => {
                                                      const wIdx = activeWorkerIndex();
                                                      if (wIdx !== null) {
                                                        assignWorkerToCell(
                                                          weekIdx(),
                                                          day,
                                                          center.index,
                                                          wIdx,
                                                        );
                                                      }
                                                    }}
                                                    class="cursor-pointer rounded bg-[#56ab29]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#36671b] hover:bg-[#56ab29] hover:text-white"
                                                  >
                                                    +
                                                  </button>
                                                </Show>
                                              </div>

                                              <div class="space-y-1">
                                                <For each={cellSlots()}>
                                                  {(slot) => {
                                                    const worker = () =>
                                                      workers().find(
                                                        (w) => w.index === slot.workerIndex,
                                                      );
                                                    return (
                                                      <button
                                                        type="button"
                                                        title="Pulsa para quitar turno"
                                                        onClick={() =>
                                                          removeSlot(weekIdx(), day, slot.created)
                                                        }
                                                        class="flex w-full cursor-pointer items-center justify-between gap-1 rounded bg-stone-100 px-1.5 py-1 text-left text-[11px] text-stone-800 transition hover:bg-rose-100 hover:text-rose-800"
                                                      >
                                                        <span class="truncate font-medium">
                                                          {worker()?.label ?? `#${slot.workerIndex}`}
                                                        </span>
                                                        <span class="shrink-0 font-mono text-[10px] text-stone-500">
                                                          {formatDecimalHour(slot.from)}–
                                                          {formatDecimalHour(slot.to)}
                                                        </span>
                                                      </button>
                                                    );
                                                  }}
                                                </For>
                                              </div>
                                            </div>
                                          );
                                        }}
                                      </For>
                                    </div>
                                  )}
                                </For>
                              </div>
                            </div>
                          </Show>
                        </section>
                      );
                    }}
                  </For>
                </Show>
              </div>

              {/* Future exceptions */}
              <Show when={futureExceptions().length > 0}>
                <section class="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <h3 class="text-sm font-semibold text-stone-900">Excepciones futuras</h3>
                  <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <For each={futureExceptions()}>
                      {(ex) => {
                        const worker = () => workers().find((w) => w.index === ex.workerIndex);
                        const center = () => centers().find((c) => c.index === ex.centerIndex);
                        return (
                          <div class="flex items-start justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                            <div class="min-w-0 text-xs">
                              <div class="font-semibold text-stone-900">
                                {formatTimestampEs(ex.timestamp)}
                              </div>
                              <div class="truncate text-stone-700">
                                {worker()?.fullName || worker()?.label || `Empleado #${ex.workerIndex}`}
                              </div>
                              <div class="text-[11px] text-stone-500">
                                {center()?.label ?? `Centro #${ex.centerIndex}`} ·{" "}
                                {formatDecimalHour(ex.from)}–{formatDecimalHour(ex.to)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteException(ex)}
                              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Quitar
                            </button>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </section>
              </Show>

              {/* Create / Edit dates modal */}
              <Show when={dateModalMode()}>
                {(mode) => (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={mode() === "create" ? "Nuevo horario" : "Modificar fechas"}
                    class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                  >
                    <form
                      onSubmit={(e) => void handleDateModalSubmit(e)}
                      class="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
                    >
                      <h3 class="text-base font-bold text-stone-900">
                        {mode() === "create" ? "Añadir horario" : "Modificar fechas del horario"}
                      </h3>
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
                          class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
                        >
                          {saving() ? "Guardando..." : "Guardar"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </Show>

              {/* Clone calendar modal */}
              <Show when={cloneModalOpen()}>
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Clonar horario"
                  class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                >
                  <form
                    onSubmit={(e) => void handleCloneSubmit(e)}
                    class="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
                  >
                    <h3 class="text-base font-bold text-stone-900">Clonar horario</h3>
                    <p class="text-xs text-stone-500">
                      El horario actual se cerrará el día anterior a la fecha de cambio y se creará
                      un nuevo horario con las semanas rotadas automáticamente.
                    </p>
                    <div>
                      <label
                        for="cal-clone-date"
                        class="block text-xs font-semibold text-stone-600 uppercase"
                      >
                        Fecha de cambio
                      </label>
                      <input
                        id="cal-clone-date"
                        type="date"
                        required
                        value={cloneChangeDate()}
                        onInput={(e) => setCloneChangeDate(e.currentTarget.value)}
                        class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div class="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setCloneModalOpen(false)}
                        class="cursor-pointer rounded-xl border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={saving()}
                        class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
                      >
                        {saving() ? "Clonando..." : "Clonar"}
                      </button>
                    </div>
                  </form>
                </div>
              </Show>
            </div>
          )}
        </Show>
      }
    />
  );
}
