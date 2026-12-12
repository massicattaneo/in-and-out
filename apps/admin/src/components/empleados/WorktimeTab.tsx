import type { AdminApiClient } from "@in-and-out/api-client";
import {
  formatEur as formatDomainEur,
  formatSpanishNumber,
  formatSpanishPercent,
  type AdminWorktimeCenterOption,
  type AdminWorktimeWorkerContribution,
} from "@in-and-out/domain";
import { createEffect, createMemo, createResource, createSignal, For, Show } from "solid-js";

export interface WorktimeTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

type DatePreset = "this_month" | "prev_month" | "last_3_months" | "this_year" | "custom";
type WorkerSortKey =
  "hours" | "occupancyRate" | "appointmentsCount" | "hoursDelta" | "overtimeDays";

const DATE_PRESETS: ReadonlyArray<{ id: Exclude<DatePreset, "custom">; label: string }> = [
  { id: "this_month", label: "Este mes" },
  { id: "prev_month", label: "Mes anterior" },
  { id: "last_3_months", label: "Últimos 3 meses" },
  { id: "this_year", label: "Este año" },
];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function formatEur(value: number): string {
  return formatDomainEur(value, { decimals: "auto" });
}

function formatHours(value: number): string {
  return `${formatSpanishNumber(value, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} h`;
}

function computePresetRange(preset: Exclude<DatePreset, "custom">): {
  fromDate: string;
  toDate: string;
} {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === "this_month") {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "prev_month") {
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "last_3_months") {
    const start = new Date(y, m - 2, 1);
    const end = new Date(y, m + 1, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  return { fromDate: `${y}-01-01`, toDate: `${y}-12-31` };
}

function occupancyBarColor(rate: number): string {
  if (rate >= 75) return "bg-[#56ab29]";
  if (rate >= 50) return "bg-amber-400";
  return "bg-rose-500";
}

function occupancyBadgeColor(rate: number): string {
  if (rate >= 75) return "bg-emerald-50 text-emerald-800";
  if (rate >= 50) return "bg-amber-50 text-amber-800";
  return "bg-rose-50 text-rose-700";
}

function MetricTooltip(props: { text: string; align?: "left" | "center" | "right" }) {
  const alignClass = () =>
    props.align === "right"
      ? "right-0"
      : props.align === "center"
        ? "left-1/2 -translate-x-1/2"
        : "left-0";

  return (
    <span class="group relative ml-1 inline-flex align-middle" aria-label={props.text} tabIndex={0}>
      <span class="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-stone-300 bg-white text-[9px] leading-none font-bold text-stone-500 transition group-hover:border-stone-500 group-hover:text-stone-800">
        ?
      </span>
      <span
        role="tooltip"
        class={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-56 rounded-lg bg-stone-900 px-2.5 py-2 text-left text-[11px] leading-snug font-normal tracking-normal text-stone-100 normal-case shadow-lg group-hover:block group-focus:block ${alignClass()}`}
      >
        {props.text}
      </span>
    </span>
  );
}

export function WorktimeTab(props: WorktimeTabProps) {
  const initialRange = computePresetRange("this_month");
  const [preset, setPreset] = createSignal<DatePreset>("this_month");
  const [fromDate, setFromDate] = createSignal(initialRange.fromDate);
  const [toDate, setToDate] = createSignal(initialRange.toDate);
  const [centerIndex, setCenterIndex] = createSignal<string>("all");
  const [sortKey, setSortKey] = createSignal<WorkerSortKey>("occupancyRate");
  const [sortDir, setSortDir] = createSignal<"desc" | "asc">("desc");
  const [downloadingPdf, setDownloadingPdf] = createSignal(false);
  const [pdfError, setPdfError] = createSignal<string | null>(null);
  const [cachedCenters, setCachedCenters] = createSignal<AdminWorktimeCenterOption[]>([]);

  const isValidRange = createMemo(() => {
    const f = fromDate();
    const t = toDate();
    return /^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= f;
  });

  const parsedCenterIndex = createMemo(() =>
    centerIndex() === "all" ? undefined : Number(centerIndex()),
  );

  const [summaryData] = createResource(
    () =>
      isValidRange()
        ? {
            fromDate: fromDate(),
            toDate: toDate(),
            centerIndex: parsedCenterIndex(),
          }
        : false,
    async (params) => props.adminClient.hr.worktimeSummary.query(params),
  );

  // Keep select options stable across refetches so <select> never loses its selected value.
  createEffect(() => {
    const data = summaryData.latest;
    if (!data) return;
    if (data.centersList.length > 0) {
      setCachedCenters(data.centersList);
    }
  });

  const displaySummary = createMemo(() => summaryData.latest ?? summaryData());
  const isSummaryLoading = createMemo(() => summaryData.loading);

  const applyPreset = (next: Exclude<DatePreset, "custom">) => {
    setPreset(next);
    const range = computePresetRange(next);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
  };

  const toggleSort = (key: WorkerSortKey) => {
    if (sortKey() === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedWorkers = createMemo<AdminWorktimeWorkerContribution[]>(() => {
    const list = [...(displaySummary()?.workers ?? [])];
    const key = sortKey();
    const mult = sortDir() === "desc" ? -1 : 1;
    list.sort((a, b) => {
      const diff = (a[key] - b[key]) * mult;
      return diff !== 0 ? diff : a.workerIndex - b.workerIndex;
    });
    return list;
  });

  const handleDownloadPdf = async (specificWorkerIndex?: number) => {
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      const token = props.getBearerToken();
      const params = new URLSearchParams({
        from: fromDate(),
        to: toDate(),
      });
      const cIdx = parsedCenterIndex();
      if (cIdx !== undefined) params.set("centerIndex", String(cIdx));
      if (specificWorkerIndex !== undefined) {
        params.set("workerIndex", String(specificWorkerIndex));
      }

      const base = props.apiBaseUrl.replace(/\/+$/, "");
      const res = await fetch(`${base}/api/admin/worker-hour-book?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo descargar el PDF del Libro de Firmas.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `libro-firmas-${fromDate()}-${toDate()}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Error al descargar el PDF del Libro de Firmas.",
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const renderDeltaBadge = (value: number | null, suffix: string) => {
    if (value === null) return null;
    const positive = value >= 0;
    return (
      <span
        class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
        }`}
      >
        {positive ? `+${value}` : value}
        {suffix}
      </span>
    );
  };

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      {/* Period & Center Filter Bar */}
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="inline-flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
              <For each={DATE_PRESETS}>
                {(item) => {
                  const active = () => preset() === item.id;
                  return (
                    <button
                      type="button"
                      aria-pressed={active()}
                      onClick={() => applyPreset(item.id)}
                      class={
                        active()
                          ? "cursor-pointer rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900 shadow-xs transition"
                          : "cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:text-stone-900"
                      }
                    >
                      {item.label}
                    </button>
                  );
                }}
              </For>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                <span>Desde</span>
                <input
                  type="date"
                  aria-label="Fecha desde"
                  value={fromDate()}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    if (!val) return;
                    setPreset("custom");
                    setFromDate(val);
                    if (toDate() < val) setToDate(val);
                  }}
                  class="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                />
              </label>

              <label class="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                <span>Hasta</span>
                <input
                  type="date"
                  aria-label="Fecha hasta"
                  value={toDate()}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    if (!val) return;
                    setPreset("custom");
                    setToDate(val);
                  }}
                  class="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                />
              </label>

              <select
                aria-label="Filtrar por centro"
                value={centerIndex()}
                onChange={(e) => setCenterIndex(e.currentTarget.value)}
                class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-800"
              >
                <option value="all" selected={centerIndex() === "all"}>
                  Todos los centros
                </option>
                <For each={cachedCenters()}>
                  {(c) => (
                    <option value={String(c.index)} selected={centerIndex() === String(c.index)}>
                      {c.label}
                    </option>
                  )}
                </For>
              </select>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <Show when={isSummaryLoading()}>
              <span
                role="status"
                aria-live="polite"
                class="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-600"
              >
                <span class="h-2.5 w-2.5 animate-spin rounded-full border-2 border-stone-300 border-t-[#56ab29]" />
                Actualizando…
              </span>
            </Show>

            <button
              type="button"
              disabled={downloadingPdf() || !isValidRange()}
              onClick={() => void handleDownloadPdf()}
              class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {downloadingPdf() ? "Generando PDF…" : "Descargar PDF Libro Firmas"}
            </button>
          </div>
        </div>

        <Show when={!isValidRange()}>
          <p role="alert" class="mt-2 text-xs font-medium text-rose-600">
            La fecha final debe ser igual o posterior a la fecha inicial.
          </p>
        </Show>
      </div>

      <Show when={pdfError()}>
        {(err) => (
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
          >
            {err()}
          </div>
        )}
      </Show>

      {/* 4 KPI Summary Cards */}
      <Show
        when={displaySummary()}
        fallback={
          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <For each={[0, 1, 2, 3]}>
              {() => (
                <div class="h-28 animate-pulse rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
                  <div class="h-3 w-24 rounded bg-stone-200" />
                  <div class="mt-3 h-7 w-20 rounded bg-stone-200" />
                  <div class="mt-3 h-2.5 w-32 rounded bg-stone-100" />
                </div>
              )}
            </For>
          </div>
        }
      >
        {(summary) => (
          <div
            class={`flex flex-col gap-5 transition-opacity duration-150 ${
              isSummaryLoading() ? "opacity-55" : "opacity-100"
            }`}
          >
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {/* KPI 1: Occupancy */}
              <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                    Ocupación en cabina
                    <MetricTooltip text="Porcentaje de horas trabajadas dedicadas a citas en cabina (horas de citas ÷ horas trabajadas). Comparado con el periodo anterior en puntos porcentuales." />
                  </span>
                  {renderDeltaBadge(summary().kpis.occupancyDeltaPts, " pts")}
                </div>
                <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
                  {formatSpanishPercent(summary().kpis.occupancyRate, 1)}
                </div>
                <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    class={`h-full rounded-full ${occupancyBarColor(summary().kpis.occupancyRate)}`}
                    style={{
                      width: `${Math.min(100, Math.max(0, summary().kpis.occupancyRate))}%`,
                    }}
                  />
                </div>
                <p class="mt-1.5 text-[11px] text-stone-500">
                  Horas de cita sobre horas trabajadas
                </p>
              </div>

              {/* KPI 2: Revenue / worker hour */}
              <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                    Facturación / hora
                    <MetricTooltip text="Ingresos positivos de caja divididos entre el total de horas trabajadas por el equipo en el periodo seleccionado." />
                  </span>
                  {renderDeltaBadge(summary().kpis.eurPerWorkerHourDeltaPct, "%")}
                </div>
                <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
                  {formatEur(summary().kpis.eurPerWorkerHour)}
                  <span class="text-xs font-medium text-stone-400"> /h</span>
                </div>
                <p class="mt-3 text-[11px] text-stone-500">
                  Facturación periodo:{" "}
                  <strong class="text-stone-800">{formatEur(summary().kpis.revenueEur)}</strong>
                </p>
              </div>

              {/* KPI 3: Hours worked & alerts */}
              <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
                <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  Horas trabajadas
                  <MetricTooltip text="Total de horas fichadas y confirmadas frente a las horas planificadas en el calendario (descontando vacaciones, bajas, festivos y pausas)." />
                </span>
                <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
                  {formatHours(summary().kpis.totalWorkedHours)}
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span class="text-stone-500">
                    Plan: {formatHours(summary().kpis.totalPlannedHours)}
                  </span>
                  <Show when={summary().kpis.pendingDays > 0}>
                    <span class="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                      {summary().kpis.pendingDays} pend.
                    </span>
                  </Show>
                  <Show when={summary().kpis.overtimeDays > 0}>
                    <span class="rounded-full bg-orange-100 px-2 py-0.5 font-semibold text-orange-800">
                      {summary().kpis.overtimeDays} días &gt;8h
                    </span>
                  </Show>
                </div>
              </div>

              {/* KPI 4: Appointments */}
              <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                    Citas realizadas
                    <MetricTooltip
                      align="right"
                      text="Número total de citas atendidas en el periodo, clientas únicas atendidas y duración media por cita."
                    />
                  </span>
                  {renderDeltaBadge(summary().kpis.appointmentsDeltaPct, "%")}
                </div>
                <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
                  {summary().kpis.totalAppointments}
                </div>
                <p class="mt-3 text-[11px] text-stone-500">
                  {summary().kpis.uniqueClients} clientas únicas · media{" "}
                  {summary().kpis.avgAppointmentMinutes} min
                </p>
              </div>
            </div>

            {/* Worker Performance Table */}
            <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3.5">
                <div>
                  <h2 class="text-sm font-semibold text-stone-900">Rendimiento por empleada</h2>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Haz clic en las columnas para ordenar. Comparativa frente al periodo{" "}
                    {formatIsoToEs(summary().previousFromDate)} –{" "}
                    {formatIsoToEs(summary().previousToDate)}.
                  </p>
                </div>
              </div>

              <div class="overflow-x-auto">
                <Show
                  when={sortedWorkers().length > 0}
                  fallback={
                    <p class="p-6 text-center text-xs text-stone-500">
                      Sin datos de empleadas en el periodo seleccionado.
                    </p>
                  }
                >
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                        <th class="px-4 py-2.5">
                          Empleada
                          <MetricTooltip text="Nombre de la empleada y porcentaje que representan sus horas sobre el total del equipo." />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort("hours")}
                            class="cursor-pointer hover:text-stone-900"
                          >
                            Trabajadas / Plan.
                          </button>
                          <MetricTooltip
                            align="right"
                            text="Horas fichadas como trabajadas frente a las horas previstas según los turnos del calendario (descontando pausas, vacaciones, bajas y festivos)."
                          />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort("hoursDelta")}
                            class="cursor-pointer hover:text-stone-900"
                          >
                            Desv.
                          </button>
                          <MetricTooltip
                            align="right"
                            text="Desviación de horas (Trabajadas − Planificadas). Positivo (+) indica horas de más; negativo (−) indica horas de menos."
                          />
                        </th>
                        <th class="min-w-[160px] px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => toggleSort("occupancyRate")}
                            class="cursor-pointer hover:text-stone-900"
                          >
                            Ocupación cabina
                          </button>
                          <MetricTooltip
                            align="center"
                            text="Porcentaje del turno ocupado con citas reales (horas en citas ÷ horas trabajadas). Verde ≥75%, ámbar 50–74%, rojo <50%."
                          />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort("appointmentsCount")}
                            class="cursor-pointer hover:text-stone-900"
                          >
                            Citas
                          </button>
                          <MetricTooltip
                            align="right"
                            text="Total de citas realizadas en el periodo y duración media en minutos por cada cita."
                          />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort("overtimeDays")}
                            class="cursor-pointer hover:text-stone-900"
                          >
                            Extras (&gt;8h)
                          </button>
                          <MetricTooltip
                            align="right"
                            text="Días en los que la jornada superó las 8 horas y suma total de horas extra acumuladas por encima de 8h/día."
                          />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          Pend.
                          <MetricTooltip
                            align="right"
                            text="Días con registro horario todavía en estado «pendiente» de confirmar o firmar."
                          />
                        </th>
                        <th class="px-3 py-2.5 text-right">
                          Bajas
                          <MetricTooltip
                            align="right"
                            text="Días de baja médica o ausencia registrada (tipo baja) dentro del periodo seleccionado."
                          />
                        </th>
                        <th class="px-4 py-2.5 text-right">
                          Libro PDF
                          <MetricTooltip
                            align="right"
                            text="Descarga el PDF del Libro de Firmas (registro de jornada) individual de esta empleada para el periodo seleccionado."
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-stone-100">
                      <For each={sortedWorkers()}>
                        {(w) => (
                          <tr class="hover:bg-stone-50/70">
                            <td class="px-4 py-3">
                              <div class="flex items-center gap-1.5">
                                <span class="font-semibold text-stone-900">{w.workerLabel}</span>
                                <Show when={w.deleted}>
                                  <span class="rounded-full bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                    Inactiva
                                  </span>
                                </Show>
                              </div>
                              <div class="text-[11px] text-stone-500">
                                {formatSpanishPercent(w.percentage, 1)} del equipo
                              </div>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <div class="font-semibold text-stone-900">{formatHours(w.hours)}</div>
                              <div class="text-[11px] text-stone-400">
                                Plan: {formatHours(w.plannedHours)}
                              </div>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <span
                                class={`font-medium ${
                                  w.hoursDelta > 2
                                    ? "text-amber-700"
                                    : w.hoursDelta < -2
                                      ? "text-rose-600"
                                      : "text-stone-600"
                                }`}
                              >
                                {w.hoursDelta > 0
                                  ? `+${formatSpanishNumber(w.hoursDelta, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
                                  : formatSpanishNumber(w.hoursDelta, {
                                      minimumFractionDigits: 1,
                                      maximumFractionDigits: 1,
                                    })}{" "}
                                h
                              </span>
                            </td>
                            <td class="px-3 py-3">
                              <div class="flex items-center gap-2">
                                <div class="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                                  <div
                                    class={`h-full rounded-full ${occupancyBarColor(w.occupancyRate)}`}
                                    style={{
                                      width: `${Math.min(100, Math.max(0, w.occupancyRate))}%`,
                                    }}
                                  />
                                </div>
                                <span
                                  class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${occupancyBadgeColor(w.occupancyRate)}`}
                                >
                                  {formatSpanishPercent(w.occupancyRate, 0)}
                                </span>
                              </div>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <div class="font-medium text-stone-900">{w.appointmentsCount}</div>
                              <div class="text-[11px] text-stone-400">
                                {w.avgAppointmentMinutes > 0
                                  ? `${w.avgAppointmentMinutes}′ media`
                                  : "—"}
                              </div>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <Show
                                when={w.overtimeDays > 0}
                                fallback={<span class="text-stone-400">—</span>}
                              >
                                <span class="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-800">
                                  {w.overtimeDays}d (+
                                  {formatSpanishNumber(w.overtimeHours, {
                                    minimumFractionDigits: 1,
                                    maximumFractionDigits: 1,
                                  })}
                                  h)
                                </span>
                              </Show>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <Show
                                when={w.pendingDays > 0}
                                fallback={<span class="text-stone-400">0</span>}
                              >
                                <span class="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                                  {w.pendingDays}
                                </span>
                              </Show>
                            </td>
                            <td class="px-3 py-3 text-right">
                              <Show
                                when={w.sickLeaveDays > 0}
                                fallback={<span class="text-stone-400">0</span>}
                              >
                                <span class="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                                  {w.sickLeaveDays} d.
                                </span>
                              </Show>
                            </td>
                            <td class="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={downloadingPdf() || !isValidRange()}
                                onClick={() => void handleDownloadPdf(w.workerIndex)}
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                PDF
                              </button>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </Show>
              </div>
            </div>

            {/* Center Performance Cards */}
            <Show when={summary().centers.length > 0}>
              <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                <h2 class="text-sm font-semibold text-stone-900">Rendimiento por centro</h2>
                <p class="mt-0.5 text-xs text-stone-500">
                  Facturación de caja cruzada con horas de apertura, horas de equipo y ocupación en
                  cabina.
                </p>

                <div class="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  <For each={summary().centers}>
                    {(center) => (
                      <div class="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
                        <div class="flex items-center justify-between">
                          <h3 class="text-xs font-bold tracking-wide text-stone-900">
                            {center.centerLabel}
                          </h3>
                          <span
                            class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${occupancyBadgeColor(center.occupancyRate)}`}
                          >
                            {formatSpanishPercent(center.occupancyRate, 0)} ocup.
                          </span>
                        </div>

                        <div class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <div class="text-[11px] text-stone-500">Facturación</div>
                            <div class="font-bold text-stone-900">
                              {formatEur(center.revenueEur)}
                            </div>
                          </div>
                          <div>
                            <div class="text-[11px] text-stone-500">
                              €/h trabajada
                              <MetricTooltip text="Facturación del centro dividida entre la suma de horas trabajadas por todas las empleadas en ese centro." />
                            </div>
                            <div class="font-bold text-[#36671b]">
                              {formatEur(center.eurPerWorkerHour)}
                            </div>
                          </div>
                          <div>
                            <div class="text-[11px] text-stone-500">
                              €/h apertura
                              <MetricTooltip text="Facturación del centro dividida entre las horas totales que el centro estuvo abierto (desde la primera entrada hasta la última salida del día)." />
                            </div>
                            <div class="font-semibold text-stone-800">
                              {formatEur(center.eurPerOpenHour)}
                            </div>
                          </div>
                          <div>
                            <div class="text-[11px] text-stone-500">Horas equipo / citas</div>
                            <div class="font-semibold text-stone-800">
                              {formatHours(center.workerHours)} · {center.appointmentsCount}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}
