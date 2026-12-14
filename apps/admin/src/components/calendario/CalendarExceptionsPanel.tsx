import type {
  AdminCalendarDetail,
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  diffIsoDays,
  formatDecimalHour,
  formatLongDateEs,
  resolveNormalShiftForDate,
  timestampToMadridIso,
  todayIsoMadrid,
  type CalendarWeek,
} from "./calendarUtils";

export interface CalendarExceptionsPanelProps {
  calendarFromDate: string;
  weeks: CalendarWeek[];
  exceptions: AdminCalendarDetail["exceptions"];
  centers: AdminSettingsCenterSummary[];
  workers: AdminCalendarWorkerOption[];
  saving: boolean;
  onDelete: (ex: AdminCalendarDetail["exceptions"][number]) => void;
}

const TL_START = 9;
const TL_END = 21;
const TL_SPAN = TL_END - TL_START;
const AXIS_HOURS = [9, 12, 15, 18, 21] as const;

function barBounds(from: number, to: number): { left: string; width: string } {
  const leftPct = Math.max(0, ((from - TL_START) / TL_SPAN) * 100);
  const widthPct = Math.min(100 - leftPct, Math.max(4, ((to - from) / TL_SPAN) * 100));
  return { left: `${leftPct}%`, width: `${widthPct}%` };
}

function relativeDayLabel(dateIso: string, todayIso: string): string | null {
  const diff = diffIsoDays(todayIso, dateIso);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff > 1 && diff <= 14) return `En ${diff} días`;
  return null;
}

function exceptionKey(ex: AdminCalendarDetail["exceptions"][number]): string {
  return `${ex.timestamp}-${ex.workerIndex}-${ex.centerIndex}-${ex.from}-${ex.to}`;
}

function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  const raw = new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return yearMonth;
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 15, 12, 0, 0));
  const ny = d.getUTCFullYear();
  const nm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${ny}-${nm}`;
}

interface MonthGridCell {
  iso: string;
  dayNumber: number;
  inMonth: boolean;
  dayOfWeek: number; // 0=Sun..6=Sat
}

function buildMonthGrid(yearMonth: string, includeWeekends: boolean): MonthGridCell[] {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m) return [];
  const firstOfMonth = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
  const lastOfMonth = new Date(Date.UTC(y, m, 0, 12, 0, 0));

  // Monday = 0 .. Sunday = 6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const endOffset = 6 - ((lastOfMonth.getUTCDay() + 6) % 7);

  const startDate = new Date(firstOfMonth.getTime() - startOffset * 86_400_000);
  const endDate = new Date(lastOfMonth.getTime() + endOffset * 86_400_000);

  const cells: MonthGridCell[] = [];
  for (let t = startDate.getTime(); t <= endDate.getTime(); t += 86_400_000) {
    const d = new Date(t);
    const dow = d.getUTCDay();
    if (!includeWeekends && (dow === 0 || dow === 6)) continue;
    const cy = d.getUTCFullYear();
    const cm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const cd = String(d.getUTCDate()).padStart(2, "0");
    cells.push({
      iso: `${cy}-${cm}-${cd}`,
      dayNumber: d.getUTCDate(),
      inMonth: cy === y && d.getUTCMonth() === m - 1,
      dayOfWeek: dow,
    });
  }
  return cells;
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

  const filteredExceptions = createMemo(() => {
    const cFilter = filterCenter();
    const wQuery = filterWorker().trim().toLowerCase();
    return props.exceptions.filter((ex) => {
      if (cFilter !== "all") {
        const c = centerMap().get(ex.centerIndex);
        if (c?.id !== cFilter) return false;
      }
      if (wQuery) {
        const w = workerMap().get(ex.workerIndex);
        const name = `${w?.label ?? ""} ${w?.fullName ?? ""}`.toLowerCase();
        if (!name.includes(wQuery)) return false;
      }
      return true;
    });
  });

  const exceptionsByDate = createMemo(() => {
    const map = new Map<string, AdminCalendarDetail["exceptions"]>();
    for (const ex of filteredExceptions()) {
      const iso = timestampToMadridIso(ex.timestamp);
      const list = map.get(iso) ?? [];
      list.push(ex);
      map.set(iso, list);
    }
    return map;
  });

  const monthsWithExceptions = createMemo(() => {
    const counts = new Map<string, number>();
    for (const ex of filteredExceptions()) {
      const ym = timestampToMadridIso(ex.timestamp).slice(0, 7);
      counts.set(ym, (counts.get(ym) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, count]) => ({ ym, count, label: formatMonthLabel(ym) }));
  });

  createEffect(() => {
    const list = monthsWithExceptions();
    if (!monthInitialized() && list.length > 0) {
      setActiveMonth(list[0]!.ym);
      setMonthInitialized(true);
    }
  });

  const hasWeekendExceptionInMonth = createMemo(() => {
    const ym = activeMonth();
    for (const [iso] of exceptionsByDate().entries()) {
      if (!iso.startsWith(ym)) continue;
      const [y, m, d] = iso.split("-").map(Number);
      if (!y || !m || !d) continue;
      const dow = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
      if (dow === 0 || dow === 6) return true;
    }
    return false;
  });

  const gridCells = createMemo(() => buildMonthGrid(activeMonth(), hasWeekendExceptionInMonth()));

  const dayHeaders = createMemo(() =>
    hasWeekendExceptionInMonth()
      ? ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
      : ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"],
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

  return (
    <div class="space-y-3">
      {/* Top toolbar: month nav + filters */}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-2xs">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={() => setActiveMonth((m) => shiftYearMonth(m, -1))}
            class="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
          >
            ‹
          </button>
          <h3 class="min-w-36 text-center text-sm font-bold text-stone-900">
            {formatMonthLabel(activeMonth())}
          </h3>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => setActiveMonth((m) => shiftYearMonth(m, 1))}
            class="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
          >
            ›
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar excepciones por centro"
            value={filterCenter()}
            onChange={(e) => setFilterCenter(e.currentTarget.value)}
            class="rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-800"
          >
            <option value="all">Todos los centros</option>
            <For each={props.centers}>{(c) => <option value={c.id}>{c.label}</option>}</For>
          </select>

          <input
            type="text"
            value={filterWorker()}
            onInput={(e) => setFilterWorker(e.currentTarget.value)}
            placeholder="Buscar empleada..."
            class="w-40 rounded-xl border border-stone-300 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Quick month jump pills */}
      <Show when={monthsWithExceptions().length > 0}>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] font-medium text-stone-500">Meses con cambios:</span>
          <For each={monthsWithExceptions()}>
            {(m) => (
              <button
                type="button"
                onClick={() => setActiveMonth(m.ym)}
                class={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  activeMonth() === m.ym
                    ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                    : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {m.label} ({m.count})
              </button>
            )}
          </For>
        </div>
      </Show>

      {/* Monthly calendar grid */}
      <section class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
        <div
          class={`grid border-b border-stone-200 bg-stone-50/80 text-center text-[11px] font-semibold tracking-wide text-stone-500 uppercase ${
            hasWeekendExceptionInMonth() ? "grid-cols-7" : "grid-cols-5"
          }`}
        >
          <For each={dayHeaders()}>{(day) => <div class="py-2">{day}</div>}</For>
        </div>

        <div
          class={`grid divide-x divide-y divide-stone-100 ${
            hasWeekendExceptionInMonth() ? "grid-cols-7" : "grid-cols-5"
          }`}
        >
          <For each={gridCells()}>
            {(cell) => {
              const items = () => exceptionsByDate().get(cell.iso) ?? [];
              const isToday = () => cell.iso === todayIso;
              return (
                <div
                  class={`min-h-24 p-2 transition ${
                    !cell.inMonth
                      ? "bg-stone-50/70 text-stone-300"
                      : items().length > 0
                        ? "bg-white hover:bg-[#f8fcf6]"
                        : "bg-white"
                  }`}
                >
                  <div class="mb-1.5 flex items-center justify-between">
                    <span
                      class={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday()
                          ? "bg-[#56ab29] text-white"
                          : cell.inMonth
                            ? "text-stone-700"
                            : "text-stone-300"
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    <Show when={items().length > 0}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDateIso(cell.iso);
                          setConfirmKey(null);
                        }}
                        class="cursor-pointer rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-bold text-[#36671b] hover:bg-[#56ab29] hover:text-white"
                      >
                        {items().length}
                      </button>
                    </Show>
                  </div>

                  <div class="space-y-1">
                    <For each={items()}>
                      {(ex) => {
                        const worker = () => workerMap().get(ex.workerIndex);
                        const center = () => centerMap().get(ex.centerIndex);
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDateIso(cell.iso);
                              setConfirmKey(null);
                            }}
                            class="flex w-full cursor-pointer items-center justify-between gap-1 rounded-lg border border-stone-200 bg-stone-50/90 px-1.5 py-1 text-left text-[11px] transition hover:border-[#56ab29] hover:bg-[#f2f9ee]"
                          >
                            <span class="flex min-w-0 items-center gap-1">
                              <span
                                class="h-2 w-2 shrink-0 rounded-full"
                                style={{ "background-color": center()?.color || "#56ab29" }}
                              />
                              <span class="truncate font-semibold text-stone-900">
                                {worker()?.label ?? `#${ex.workerIndex}`}
                              </span>
                            </span>
                            <span class="shrink-0 font-mono text-[10px] text-stone-500">
                              {formatDecimalHour(ex.from)}–{formatDecimalHour(ex.to)}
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
      </section>

      {/* Day detail popup modal with visual Habitual -> Excepcion comparison */}
      <Show when={selectedDateIso()}>
        {(dateIso) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Excepciones del ${formatLongDateEs(dateIso())}`}
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedDateIso(null);
                setConfirmKey(null);
              }
            }}
          >
            <div class="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl">
              <div class="flex items-start justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <div class="flex items-center gap-2">
                    <h4 class="text-base font-bold text-stone-900">
                      {formatLongDateEs(dateIso())}
                    </h4>
                    <Show when={relativeDayLabel(dateIso(), todayIso)}>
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
                  onClick={() => {
                    setSelectedDateIso(null);
                    setConfirmKey(null);
                  }}
                  class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
                >
                  ✕
                </button>
              </div>

              <div class="mt-4 space-y-4">
                <For each={selectedDayExceptions()}>
                  {(ex) => {
                    const key = () => exceptionKey(ex);
                    const worker = () => workerMap().get(ex.workerIndex);
                    const exCenter = () => centerMap().get(ex.centerIndex);
                    const normal = createMemo(() =>
                      resolveNormalShiftForDate(
                        props.calendarFromDate,
                        props.weeks,
                        ex.timestamp,
                        ex.workerIndex,
                      ),
                    );
                    const normalSummary = createMemo(() => {
                      const slots = normal().slots;
                      if (slots.length === 0) return "Día libre (sin turno habitual)";
                      return slots
                        .map((s) => {
                          const c =
                            centerMap().get(s.centerIndex)?.label ?? `Centro #${s.centerIndex}`;
                          return `${formatDecimalHour(s.from)}–${formatDecimalHour(s.to)} (${c})`;
                        })
                        .join(", ");
                    });
                    const centerChanged = createMemo(() => {
                      const slots = normal().slots;
                      return (
                        slots.length > 0 && slots.every((s) => s.centerIndex !== ex.centerIndex)
                      );
                    });
                    const isConfirming = () => confirmKey() === key();
                    const exBounds = () => barBounds(ex.from, ex.to);

                    return (
                      <div class="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/40 p-3.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="text-sm font-bold text-stone-900">
                                {worker()?.label ||
                                  worker()?.fullName ||
                                  `Empleada #${ex.workerIndex}`}
                              </span>
                              <span class="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
                                <span
                                  class="h-2 w-2 rounded-full"
                                  style={{ "background-color": exCenter()?.color || "#56ab29" }}
                                />
                                {exCenter()?.label ?? `Centro #${ex.centerIndex}`}
                              </span>
                              <Show when={centerChanged()}>
                                <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Cambio de centro
                                </span>
                              </Show>
                            </div>
                            <div class="mt-1 text-xs text-stone-600">
                              <span>Habitual: {normalSummary()}</span>
                              <span class="mx-1.5 text-stone-300">→</span>
                              <strong class="text-[#36671b]">
                                {formatDecimalHour(ex.from)}–{formatDecimalHour(ex.to)}
                              </strong>
                            </div>
                          </div>

                          <Show when={!isConfirming()}>
                            <button
                              type="button"
                              disabled={props.saving}
                              onClick={() => setConfirmKey(key())}
                              class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Quitar
                            </button>
                          </Show>
                        </div>

                        {/* Visual 09:00-21:00 bar */}
                        <div class="rounded-lg border border-stone-200/80 bg-white px-2.5 py-2">
                          <div class="mb-1 flex justify-between font-mono text-[9px] text-stone-400">
                            <For each={AXIS_HOURS}>
                              {(h) => <span>{String(h).padStart(2, "0")}:00</span>}
                            </For>
                          </div>
                          <div class="relative h-4 rounded bg-stone-100">
                            <Show
                              when={normal().slots.length > 0}
                              fallback={
                                <span class="absolute inset-0 flex items-center justify-center text-[9px] text-stone-400">
                                  Sin turno habitual
                                </span>
                              }
                            >
                              <For each={normal().slots}>
                                {(slot) => {
                                  const b = barBounds(slot.from, slot.to);
                                  return (
                                    <div
                                      style={{ left: b.left, width: b.width }}
                                      class="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden rounded border border-dashed border-stone-400 bg-stone-200/90 font-mono text-[9px] font-medium text-stone-600"
                                    >
                                      {formatDecimalHour(slot.from)}–{formatDecimalHour(slot.to)}
                                    </div>
                                  );
                                }}
                              </For>
                            </Show>
                          </div>
                          <div class="relative mt-1 h-5 rounded bg-stone-100">
                            <div
                              style={{ left: exBounds().left, width: exBounds().width }}
                              class="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden rounded bg-[#56ab29] font-mono text-[10px] font-semibold text-white"
                            >
                              {formatDecimalHour(ex.from)}–{formatDecimalHour(ex.to)}
                            </div>
                          </div>
                        </div>

                        <Show when={isConfirming()}>
                          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                            <span>
                              Volverá a: <strong>{normalSummary()}</strong>.
                            </span>
                            <div class="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmKey(null)}
                                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={props.saving}
                                onClick={() => {
                                  setConfirmKey(null);
                                  props.onDelete(ex);
                                }}
                                class="cursor-pointer rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                Confirmar y quitar
                              </button>
                            </div>
                          </div>
                        </Show>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
