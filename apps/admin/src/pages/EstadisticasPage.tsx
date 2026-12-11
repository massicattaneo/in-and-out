import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDemandHeatmapResponse,
  AdminStatisticsOverviewResponse,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { ClientsRetentionTab } from "../components/estadisticas/ClientsRetentionTab";
import { DemandHeatmapTab } from "../components/estadisticas/DemandHeatmapTab";
import { OverviewTrendTab } from "../components/estadisticas/OverviewTrendTab";
import { ServicesCatalogTab } from "../components/estadisticas/ServicesCatalogTab";
import {
  getPresetDateRange,
  type StatsPeriodPreset,
} from "../components/estadisticas/statsFormatters";

interface EstadisticasPageProps {
  adminClient: AdminApiClient;
}

type EstadisticasTab = "overview" | "heatmap" | "services" | "clients";

const PRESETS: Array<{ id: StatsPeriodPreset; label: string }> = [
  { id: "30d", label: "30 días" },
  { id: "thisMonth", label: "Este mes" },
  { id: "90d", label: "90 días" },
  { id: "ytd", label: "Este año" },
  { id: "12m", label: "12 meses" },
];

const TABS: Array<{ id: EstadisticasTab; label: string }> = [
  { id: "overview", label: "Resumen y Tendencias" },
  { id: "heatmap", label: "Mapa de Demanda" },
  { id: "services", label: "Servicios y Catálogo" },
  { id: "clients", label: "Clientas y Fidelización" },
];

export function EstadisticasPage(props: EstadisticasPageProps) {
  const initialRange = getPresetDateRange("30d");
  const [activePreset, setActivePreset] = createSignal<StatsPeriodPreset | "custom">("30d");
  const [fromDate, setFromDate] = createSignal(initialRange.fromDate);
  const [toDate, setToDate] = createSignal(initialRange.toDate);
  const [centerId, setCenterId] = createSignal<LegacyCenterId | "">("");
  const [workerId, setWorkerId] = createSignal<string>("");
  const [activeTab, setActiveTab] = createSignal<EstadisticasTab>("overview");

  const [overview, setOverview] = createSignal<AdminStatisticsOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = createSignal(true);
  const [overviewError, setOverviewError] = createSignal<string | null>(null);

  const [heatmap, setHeatmap] = createSignal<AdminDemandHeatmapResponse | null>(null);
  const [loadingHeatmap, setLoadingHeatmap] = createSignal(false);
  const [heatmapError, setHeatmapError] = createSignal<string | null>(null);
  const [heatmapWorkerIds, setHeatmapWorkerIds] = createSignal<string[]>([]);
  const [heatmapTreatmentIds, setHeatmapTreatmentIds] = createSignal<string[]>([]);

  let overviewSeq = 0;
  let heatmapSeq = 0;

  const applyPreset = (preset: StatsPeriodPreset) => {
    const range = getPresetDateRange(preset);
    setActivePreset(preset);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
  };

  // Load overview whenever global filters change
  createEffect(() => {
    const from = fromDate();
    const to = toDate();
    const center = centerId() || undefined;
    const worker = workerId() || undefined;
    if (!from || !to || from > to) return;

    const seq = ++overviewSeq;
    setLoadingOverview(true);
    setOverviewError(null);

    void props.adminClient.statistics.overview
      .query({ fromDate: from, toDate: to, centerId: center, workerId: worker })
      .then((res) => {
        if (seq !== overviewSeq) return;
        setOverview(res);
      })
      .catch((err) => {
        if (seq !== overviewSeq) return;
        setOverviewError(
          err instanceof Error ? err.message : "No se pudieron cargar las estadísticas.",
        );
      })
      .finally(() => {
        if (seq === overviewSeq) setLoadingOverview(false);
      });
  });

  // Load demand heatmap when on heatmap tab or its filters change
  createEffect(() => {
    if (activeTab() !== "heatmap") return;
    const from = fromDate();
    const to = toDate();
    const center = centerId() || undefined;
    const globalWorker = workerId();
    const wIds =
      heatmapWorkerIds().length > 0
        ? heatmapWorkerIds()
        : globalWorker
          ? [globalWorker]
          : undefined;
    const tIds = heatmapTreatmentIds().length > 0 ? heatmapTreatmentIds() : undefined;
    if (!from || !to || from > to) return;

    const seq = ++heatmapSeq;
    setLoadingHeatmap(true);
    setHeatmapError(null);

    void props.adminClient.statistics.demandHeatmap
      .query({
        fromDate: from,
        toDate: to,
        centerId: center,
        workerIds: wIds,
        treatmentIds: tIds,
      })
      .then((res) => {
        if (seq !== heatmapSeq) return;
        setHeatmap(res);
      })
      .catch((err) => {
        if (seq !== heatmapSeq) return;
        setHeatmapError(
          err instanceof Error ? err.message : "No se pudo cargar el mapa de demanda.",
        );
      })
      .finally(() => {
        if (seq === heatmapSeq) setLoadingHeatmap(false);
      });
  });

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[#eeeeee]">
      {/* Sticky Header & Global Filter Bar */}
      <div class="shrink-0 border-b border-stone-200/90 bg-white px-5 py-4 shadow-2xs">
        <div class="mx-auto max-w-7xl space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-lg font-bold tracking-tight text-stone-950">Estadísticas</h1>
              <p class="text-xs text-stone-500">
                Inteligencia de negocio · comparativa automática frente al periodo anterior
              </p>
            </div>

            {/* Period Presets */}
            <div class="flex flex-wrap items-center gap-1.5">
              <For each={PRESETS}>
                {(preset) => (
                  <button
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    class={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      activePreset() === preset.id
                        ? "bg-[#111111] text-white shadow-2xs"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {preset.label}
                  </button>
                )}
              </For>
            </div>
          </div>

          {/* Date Range + Center + Worker Filters + Tabs */}
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <div class="flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-1.5 text-xs text-stone-600">
                <span class="font-medium">Desde</span>
                <input
                  type="date"
                  aria-label="Fecha desde"
                  value={fromDate()}
                  onInput={(e) => {
                    setActivePreset("custom");
                    setFromDate(e.currentTarget.value);
                  }}
                  class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                />
              </label>

              <label class="flex items-center gap-1.5 text-xs text-stone-600">
                <span class="font-medium">Hasta</span>
                <input
                  type="date"
                  aria-label="Fecha hasta"
                  value={toDate()}
                  onInput={(e) => {
                    setActivePreset("custom");
                    setToDate(e.currentTarget.value);
                  }}
                  class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                />
              </label>

              <select
                aria-label="Filtrar por centro"
                value={centerId()}
                onChange={(e) => setCenterId(e.currentTarget.value as LegacyCenterId | "")}
                class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
              >
                <option value="">Todos los centros</option>
                <For each={overview()?.filters.centers ?? []}>
                  {(c) => <option value={c.id}>{c.label}</option>}
                </For>
              </select>

              <select
                aria-label="Filtrar por empleada"
                value={workerId()}
                onChange={(e) => setWorkerId(e.currentTarget.value)}
                class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
              >
                <option value="">Todo el equipo</option>
                <For each={overview()?.filters.workers ?? []}>
                  {(w) => <option value={w.id}>{w.label}</option>}
                </For>
              </select>
            </div>

            <div class="flex flex-wrap gap-1" role="tablist" aria-label="Secciones de estadísticas">
              <For each={TABS}>
                {(tab) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab() === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeTab() === tab.id
                        ? "bg-[#56ab29] text-white shadow-2xs"
                        : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                )}
              </For>
            </div>
          </div>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div class="min-h-0 flex-1 overflow-y-auto p-5">
        <div class="mx-auto max-w-7xl space-y-5">
          <Show when={overviewError()}>
            {(err) => (
              <div
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {err()}
              </div>
            )}
          </Show>

          <Show when={heatmapError() && activeTab() === "heatmap"}>
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {heatmapError()}
            </div>
          </Show>

          <Show
            when={!loadingOverview() || overview() !== null}
            fallback={
              <div class="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white text-xs text-stone-500">
                Analizando datos del negocio...
              </div>
            }
          >
            <Show when={overview()}>
              {(data) => (
                <div class={loadingOverview() ? "opacity-60 transition-opacity" : ""}>
                  <Show when={activeTab() === "overview"}>
                    <OverviewTrendTab data={data()} hasWorkerFilter={Boolean(workerId())} />
                  </Show>

                  <Show when={activeTab() === "heatmap"}>
                    <DemandHeatmapTab
                      data={heatmap()}
                      loading={loadingHeatmap()}
                      workers={data().filters.workers}
                      treatments={data().filters.treatments}
                      selectedWorkerIds={heatmapWorkerIds()}
                      selectedTreatmentIds={heatmapTreatmentIds()}
                      onChangeWorkerIds={setHeatmapWorkerIds}
                      onChangeTreatmentIds={setHeatmapTreatmentIds}
                    />
                  </Show>

                  <Show when={activeTab() === "services"}>
                    <ServicesCatalogTab data={data()} />
                  </Show>

                  <Show when={activeTab() === "clients"}>
                    <ClientsRetentionTab data={data()} />
                  </Show>
                </div>
              )}
            </Show>
          </Show>
        </div>
      </div>
    </div>
  );
}
