import type { AdminDemandHeatmapCell, AdminDemandHeatmapResponse } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "./StatsColumnTooltip";
import { formatEurWhole, formatInt, formatPct } from "./statsFormatters";

interface DemandHeatmapTabProps {
  data: AdminDemandHeatmapResponse | null;
  loading: boolean;
  workers: Array<{ id: string; label: string; fullName: string }>;
  treatments: Array<{ id: string; title: string; type: string }>;
  selectedWorkerIds: string[];
  selectedTreatmentIds: string[];
  onChangeWorkerIds: (ids: string[]) => void;
  onChangeTreatmentIds: (ids: string[]) => void;
}

const DAY_SHORT: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

const DAY_FULL: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

function getHeatColor(ratio: number): { bg: string; text: string } {
  if (ratio <= 0) return { bg: "#fafaf9", text: "#a8a29e" };
  if (ratio < 0.2) return { bg: "#eaf6e2", text: "#2d5717" };
  if (ratio < 0.4) return { bg: "#c5e8ae", text: "#224510" };
  if (ratio < 0.65) return { bg: "#87cc5d", text: "#143007" };
  if (ratio < 0.85) return { bg: "#56ab29", text: "#ffffff" };
  return { bg: "#2e6912", text: "#ffffff" };
}

export function DemandHeatmapTab(props: DemandHeatmapTabProps) {
  const [metric, setMetric] = createSignal<"count" | "hours">("count");
  const [hoveredCell, setHoveredCell] = createSignal<AdminDemandHeatmapCell | null>(null);
  const [treatmentSearch, setTreatmentSearch] = createSignal("");
  const [showTreatmentPicker, setShowTreatmentPicker] = createSignal(false);

  const cellLookup = createMemo(() => {
    const map = new Map<string, AdminDemandHeatmapCell>();
    for (const c of props.data?.cells ?? []) {
      map.set(`${c.dayOfWeek}:${c.hour}`, c);
    }
    return map;
  });

  const maxCellValue = createMemo(() => {
    const m = metric();
    const cells = props.data?.cells ?? [];
    return Math.max(1, ...cells.map((c) => (m === "count" ? c.count : c.hours)));
  });

  const maxDayValue = createMemo(() => {
    const m = metric();
    return Math.max(
      1,
      ...(props.data?.byDay ?? []).map((d) => (m === "count" ? d.count : d.hours)),
    );
  });

  const maxHourValue = createMemo(() => {
    const m = metric();
    return Math.max(
      1,
      ...(props.data?.byHour ?? []).map((h) => (m === "count" ? h.count : h.hours)),
    );
  });

  const filteredTreatments = createMemo(() => {
    const q = treatmentSearch().trim().toLowerCase();
    if (!q) return props.treatments.slice(0, 40);
    return props.treatments
      .filter((t) => t.title.toLowerCase().includes(q) || t.type.toLowerCase().includes(q))
      .slice(0, 40);
  });

  const toggleWorker = (id: string) => {
    const current = props.selectedWorkerIds;
    if (current.includes(id)) {
      props.onChangeWorkerIds(current.filter((w) => w !== id));
    } else {
      props.onChangeWorkerIds([...current, id]);
    }
  };

  const toggleTreatment = (id: string) => {
    const current = props.selectedTreatmentIds;
    if (current.includes(id)) {
      props.onChangeTreatmentIds(current.filter((t) => t !== id));
    } else {
      props.onChangeTreatmentIds([...current, id]);
    }
  };

  const selectedTreatmentObjects = createMemo(() => {
    const set = new Set(props.selectedTreatmentIds);
    return props.treatments.filter((t) => set.has(t.id));
  });

  const activeDays = createMemo(() => {
    const byDay = props.data?.byDay ?? [];
    const hasWeekend = byDay.some((d) => d.dayOfWeek >= 6 && d.count > 0);
    return hasWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
  });

  return (
    <div class="space-y-5">
      {/* Smart Insights Strip */}
      <Show when={props.data}>
        {(hm) => (
          <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div class="rounded-2xl border border-[#56ab29]/30 bg-gradient-to-br from-[#f5faf2] to-white p-4 shadow-2xs">
              <div class="text-[11px] font-semibold tracking-wide text-[#36671b] uppercase">
                Hora Punta
              </div>
              <Show
                when={hm().insights.peakSlot}
                fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
              >
                {(peak) => (
                  <>
                    <div class="mt-1 text-lg font-bold text-stone-950">
                      {peak().dayLabel} · {String(peak().hour).padStart(2, "0")}:00–
                      {String(peak().hour + 1).padStart(2, "0")}:00
                    </div>
                    <div class="mt-0.5 text-xs text-stone-600">
                      {formatInt(peak().count)} citas ({formatPct(peak().sharePct)} del total)
                    </div>
                  </>
                )}
              </Show>
            </div>

            <div class="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/70 to-white p-4 shadow-2xs">
              <div class="text-[11px] font-semibold tracking-wide text-sky-700 uppercase">
                Franja Valle (Oportunidad Promo)
              </div>
              <Show
                when={hm().insights.quietestActiveSlot}
                fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
              >
                {(quiet) => (
                  <>
                    <div class="mt-1 text-lg font-bold text-stone-950">
                      {quiet().dayLabel} · {String(quiet().hour).padStart(2, "0")}:00–
                      {String(quiet().hour + 1).padStart(2, "0")}:00
                    </div>
                    <div class="mt-0.5 text-xs text-stone-600">
                      Solo {formatInt(quiet().count)} citas ({formatPct(quiet().sharePct)}) · ideal
                      para promos flash
                    </div>
                  </>
                )}
              </Show>
            </div>

            <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
              <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                Día Más Fuerte
              </div>
              <Show
                when={hm().insights.busiestDay}
                fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
              >
                {(day) => (
                  <>
                    <div class="mt-1 text-lg font-bold text-stone-950">{day().dayLabel}</div>
                    <div class="mt-0.5 text-xs text-stone-600">
                      {formatInt(day().count)} citas · {day().hours.toFixed(1).replace(".", ",")} h
                      ({formatPct(day().sharePct)})
                    </div>
                  </>
                )}
              </Show>
            </div>
          </div>
        )}
      </Show>

      {/* Filter Bar (Workers & Treatments multi-select) */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-semibold text-stone-700">Empleadas:</span>
            <button
              type="button"
              onClick={() => props.onChangeWorkerIds([])}
              class={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition ${
                props.selectedWorkerIds.length === 0
                  ? "bg-[#111111] text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              Todas
            </button>
            <For each={props.workers}>
              {(w) => {
                const active = () => props.selectedWorkerIds.includes(w.id);
                return (
                  <button
                    type="button"
                    onClick={() => toggleWorker(w.id)}
                    class={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition ${
                      active()
                        ? "bg-[#56ab29] text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {w.label}
                  </button>
                );
              }}
            </For>
          </div>

          <div class="inline-flex rounded-xl border border-stone-200 bg-stone-100/70 p-0.5">
            <button
              type="button"
              onClick={() => setMetric("count")}
              class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                metric() === "count"
                  ? "bg-[#111111] text-white shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Nº Citas
            </button>
            <button
              type="button"
              onClick={() => setMetric("hours")}
              class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                metric() === "hours"
                  ? "bg-[#111111] text-white shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Horas
            </button>
          </div>
        </div>

        {/* Treatment filter row */}
        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <span class="text-xs font-semibold text-stone-700">Tratamientos:</span>
          <div class="relative">
            <button
              type="button"
              onClick={() => setShowTreatmentPicker((v) => !v)}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
            >
              {props.selectedTreatmentIds.length === 0
                ? "Filtrar tratamientos..."
                : `${props.selectedTreatmentIds.length} seleccionados`}
            </button>
            <Show when={showTreatmentPicker()}>
              <div class="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-xl border border-stone-200 bg-white p-2 shadow-xl">
                <input
                  type="text"
                  value={treatmentSearch()}
                  onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
                  placeholder="Buscar tratamiento o categoría..."
                  class="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:bg-white focus:outline-none"
                />
                <div class="mt-2 max-h-56 space-y-0.5 overflow-y-auto">
                  <For each={filteredTreatments()}>
                    {(t) => {
                      const checked = () => props.selectedTreatmentIds.includes(t.id);
                      return (
                        <button
                          type="button"
                          onClick={() => toggleTreatment(t.id)}
                          class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                            checked()
                              ? "bg-[#f2f9ee] font-semibold text-[#2d5717]"
                              : "text-stone-700 hover:bg-stone-50"
                          }`}
                        >
                          <span class="truncate">{t.title}</span>
                          <span class="shrink-0 text-[10px] text-stone-400">{t.type}</span>
                        </button>
                      );
                    }}
                  </For>
                </div>
                <div class="mt-2 flex justify-between border-t border-stone-100 pt-2">
                  <button
                    type="button"
                    onClick={() => props.onChangeTreatmentIds([])}
                    class="cursor-pointer text-[11px] font-medium text-stone-500 hover:text-stone-900"
                  >
                    Limpiar
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTreatmentPicker(false)}
                    class="cursor-pointer rounded-md bg-[#111111] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Listo
                  </button>
                </div>
              </div>
            </Show>
          </div>

          <For each={selectedTreatmentObjects()}>
            {(t) => (
              <span class="inline-flex items-center gap-1 rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-medium text-[#2d5717]">
                {t.title}
                <button
                  type="button"
                  aria-label={`Quitar ${t.title}`}
                  onClick={() => toggleTreatment(t.id)}
                  class="ml-0.5 cursor-pointer text-[#2d5717]/70 hover:text-[#2d5717]"
                >
                  ×
                </button>
              </span>
            )}
          </For>
        </div>
      </section>

      {/* Heatmap Matrix */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">Mapa de Calor · Día × Hora</h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Intensidad de demanda por franja horaria (hora de Madrid).
            </p>
          </div>

          <Show
            when={hoveredCell()}
            fallback={
              <div class="flex items-center gap-1.5 text-[11px] text-stone-500">
                <span>Menos</span>
                <span class="h-3 w-4 rounded-xs bg-[#fafaf9] ring-1 ring-stone-200" />
                <span class="h-3 w-4 rounded-xs bg-[#eaf6e2]" />
                <span class="h-3 w-4 rounded-xs bg-[#c5e8ae]" />
                <span class="h-3 w-4 rounded-xs bg-[#87cc5d]" />
                <span class="h-3 w-4 rounded-xs bg-[#56ab29]" />
                <span class="h-3 w-4 rounded-xs bg-[#2e6912]" />
                <span>Más</span>
              </div>
            }
          >
            {(cell) => (
              <div class="rounded-xl border border-[#56ab29]/30 bg-[#f5faf2] px-3 py-1.5 text-xs text-stone-800">
                <strong>{DAY_FULL[cell().dayOfWeek]}</strong> ·{" "}
                {String(cell().hour).padStart(2, "0")}:00–{String(cell().hour + 1).padStart(2, "0")}
                :00 · <strong>{formatInt(cell().count)} citas</strong> ({formatPct(cell().sharePct)}
                ) · {cell().hours.toFixed(1).replace(".", ",")} h · ~
                {formatEurWhole(cell().estimatedRevenueEur)}
              </div>
            )}
          </Show>
        </div>

        <Show
          when={!props.loading && props.data}
          fallback={
            <div class="flex h-56 items-center justify-center text-xs text-stone-500">
              Calculando mapa de demanda...
            </div>
          }
        >
          {(hm) => (
            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[640px] border-separate border-spacing-1">
                <thead>
                  <tr>
                    <th class="w-20 px-2 py-1 text-left text-[11px] font-semibold text-stone-500">
                      <span class="inline-flex items-center">
                        Día
                        <StatsColumnTooltip text="Día de la semana. Cada celda muestra la demanda acumulada en esa franja horaria." />
                      </span>
                    </th>
                    <For each={hm().hours}>
                      {(hour) => (
                        <th
                          class={`px-1 py-1 text-center text-[11px] font-semibold ${
                            hoveredCell()?.hour === hour ? "text-[#36671b]" : "text-stone-500"
                          }`}
                        >
                          {String(hour).padStart(2, "0")}h
                        </th>
                      )}
                    </For>
                    <th class="w-24 px-2 py-1 text-right text-[11px] font-semibold text-stone-500">
                      <span class="inline-flex items-center justify-end">
                        Total
                        <StatsColumnTooltip text="Suma total de citas u horas de cabina registradas en ese día de la semana." />
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <For each={activeDays()}>
                    {(day) => {
                      const daySummary = () => hm().byDay.find((d) => d.dayOfWeek === day);
                      const dayVal = () =>
                        metric() === "count"
                          ? (daySummary()?.count ?? 0)
                          : (daySummary()?.hours ?? 0);
                      return (
                        <tr>
                          <td
                            class={`px-2 py-1 text-xs font-semibold ${
                              hoveredCell()?.dayOfWeek === day ? "text-[#36671b]" : "text-stone-700"
                            }`}
                          >
                            {DAY_SHORT[day]}
                          </td>
                          <For each={hm().hours}>
                            {(hour) => {
                              const cell = () => cellLookup().get(`${day}:${hour}`);
                              const val = () =>
                                metric() === "count" ? (cell()?.count ?? 0) : (cell()?.hours ?? 0);
                              const colors = () => getHeatColor(val() / maxCellValue());
                              return (
                                <td class="p-0">
                                  <div
                                    onMouseEnter={() => setHoveredCell(cell() ?? null)}
                                    onMouseLeave={() => setHoveredCell(null)}
                                    style={{
                                      "background-color": colors().bg,
                                      color: colors().text,
                                    }}
                                    class="flex h-10 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold transition hover:ring-2 hover:ring-[#111111]/40"
                                  >
                                    {val() > 0
                                      ? metric() === "count"
                                        ? val()
                                        : `${val().toFixed(0)}h`
                                      : ""}
                                  </div>
                                </td>
                              );
                            }}
                          </For>
                          <td class="px-2 py-1">
                            <div class="flex items-center justify-end gap-2">
                              <div class="h-2 w-12 overflow-hidden rounded-full bg-stone-100">
                                <div
                                  class="h-full rounded-full bg-[#111111]"
                                  style={{ width: `${(dayVal() / maxDayValue()) * 100}%` }}
                                />
                              </div>
                              <span class="w-9 text-right text-xs font-semibold text-stone-800">
                                {metric() === "count"
                                  ? formatInt(dayVal())
                                  : `${dayVal().toFixed(0)}h`}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    }}
                  </For>

                  {/* Hourly totals footer row */}
                  <tr>
                    <td class="px-2 pt-2 text-[11px] font-semibold text-stone-400">Total</td>
                    <For each={hm().byHour}>
                      {(h) => {
                        const val = () => (metric() === "count" ? h.count : h.hours);
                        const heightPct = () => Math.max(8, (val() / maxHourValue()) * 100);
                        return (
                          <td class="px-1 pt-2 align-bottom">
                            <div class="flex flex-col items-center gap-1">
                              <div class="flex h-8 w-4 items-end justify-center">
                                <div
                                  class="w-full rounded-t-xs bg-stone-300"
                                  style={{ height: `${val() > 0 ? heightPct() : 0}%` }}
                                />
                              </div>
                              <span class="text-[10px] font-medium text-stone-500">
                                {val() > 0
                                  ? metric() === "count"
                                    ? val()
                                    : `${val().toFixed(0)}h`
                                  : "0"}
                              </span>
                            </div>
                          </td>
                        );
                      }}
                    </For>
                    <td class="px-2 pt-2 text-right text-xs font-bold text-stone-900">
                      {metric() === "count"
                        ? formatInt(hm().totalBookings)
                        : `${hm().totalHours.toFixed(0)}h`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Show>
      </section>
    </div>
  );
}
