import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDemandHeatmapResponse,
  AdminStatisticsOverviewResponse,
  LegacyCenterId,
} from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { DemandHeatmapTab } from "../components/estadisticas/DemandHeatmapTab";
import { OverviewTrendTab } from "../components/estadisticas/OverviewTrendTab";
import { ServicesCatalogTab } from "../components/estadisticas/ServicesCatalogTab";
import { TeamRankingTab } from "../components/estadisticas/TeamRankingTab";
import {
  getPresetDateRange,
  type StatsPeriodPreset,
} from "../components/estadisticas/statsFormatters";
import {
  EstadisticasFilterHeader,
  readStringParam,
  resolveStatisticsPeriod,
  VALID_TABS,
  type EstadisticasTab,
} from "./estadisticas/EstadisticasFilterHeader";

interface EstadisticasPageProps {
  adminClient: AdminApiClient;
}

interface EstadisticasContentAreaProps {
  activeTab: EstadisticasTab;
  overview: AdminStatisticsOverviewResponse | null;
  loadingOverview: boolean;
  overviewError: string | null;
  heatmap: AdminDemandHeatmapResponse | null;
  loadingHeatmap: boolean;
  heatmapError: string | null;
  heatmapWorkerIds: string[];
  heatmapTreatmentIds: string[];
  onChangeWorkerIds: (ids: string[]) => void;
  onChangeTreatmentIds: (ids: string[]) => void;
}

function EstadisticasContentArea(props: EstadisticasContentAreaProps) {
  return (
    <div class="min-h-0 flex-1 overflow-y-auto p-5">
      <div class="mx-auto max-w-7xl space-y-5">
        <Show when={props.overviewError}>
          {(err) => (
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {err()}
            </div>
          )}
        </Show>

        <Show when={props.heatmapError && props.activeTab === "heatmap"}>
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            {props.heatmapError}
          </div>
        </Show>

        <Show
          when={!props.loadingOverview || props.overview !== null}
          fallback={
            <div class="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white text-xs text-stone-500">
              Analizando datos del negocio...
            </div>
          }
        >
          <Show when={props.overview}>
            {(data) => (
              <div class={props.loadingOverview ? "opacity-60 transition-opacity" : ""}>
                <Show when={props.activeTab === "overview"}>
                  <OverviewTrendTab data={data()} hasWorkerFilter={false} />
                </Show>

                <Show when={props.activeTab === "team"}>
                  <TeamRankingTab data={data()} />
                </Show>

                <Show when={props.activeTab === "heatmap"}>
                  <DemandHeatmapTab
                    data={props.heatmap}
                    loading={props.loadingHeatmap}
                    workers={data().filters.workers}
                    treatments={data().filters.treatments}
                    selectedWorkerIds={props.heatmapWorkerIds}
                    selectedTreatmentIds={props.heatmapTreatmentIds}
                    onChangeWorkerIds={props.onChangeWorkerIds}
                    onChangeTreatmentIds={props.onChangeTreatmentIds}
                  />
                </Show>

                <Show when={props.activeTab === "services"}>
                  <ServicesCatalogTab data={data()} />
                </Show>
              </div>
            )}
          </Show>
        </Show>
      </div>
    </div>
  );
}

export function EstadisticasPage(props: EstadisticasPageProps) {
  const [searchParams, setSearchParams] = useSearchParams<{
    preset?: string;
    from?: string;
    to?: string;
    center?: string;
    tab?: string;
  }>();

  const defaultRange = getPresetDateRange("thisMonth");

  const resolvedPeriod = createMemo(() =>
    resolveStatisticsPeriod(
      { preset: searchParams.preset, from: searchParams.from, to: searchParams.to },
      defaultRange,
    ),
  );

  const activePreset = () => resolvedPeriod().preset;
  const fromDate = () => resolvedPeriod().fromDate;
  const toDate = () => resolvedPeriod().toDate;
  const centerId = (): LegacyCenterId | "" =>
    readStringParam(searchParams.center) as LegacyCenterId | "";
  const activeTab = (): EstadisticasTab => {
    const raw = readStringParam(searchParams.tab) as EstadisticasTab;
    return VALID_TABS.has(raw) ? raw : "overview";
  };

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
    setSearchParams({ preset, from: range.fromDate, to: range.toDate }, { replace: true });
  };

  // Load overview whenever global filters change
  createEffect(() => {
    const from = fromDate();
    const to = toDate();
    const center = centerId() || undefined;
    if (!from || !to || from > to) return;

    const seq = ++overviewSeq;
    setLoadingOverview(true);
    setOverviewError(null);

    void props.adminClient.statistics.overview
      .query({ fromDate: from, toDate: to, centerId: center })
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
    const wIds = heatmapWorkerIds().length > 0 ? heatmapWorkerIds() : undefined;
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
      <EstadisticasFilterHeader
        activePreset={activePreset()}
        activeTab={activeTab()}
        fromDate={fromDate()}
        toDate={toDate()}
        centerId={centerId()}
        centers={overview()?.filters.centers ?? []}
        onSelectPreset={applyPreset}
        onFromDateInput={(nextFrom) =>
          setSearchParams(
            { preset: undefined, from: nextFrom || undefined, to: toDate() },
            { replace: true },
          )
        }
        onToDateInput={(nextTo) =>
          setSearchParams(
            { preset: undefined, from: fromDate(), to: nextTo || undefined },
            { replace: true },
          )
        }
        onCenterChange={(center) =>
          setSearchParams({ center: center || undefined }, { replace: true })
        }
        onSelectTab={(tab) =>
          setSearchParams({ tab: tab === "overview" ? undefined : tab }, { replace: true })
        }
      />

      <EstadisticasContentArea
        activeTab={activeTab()}
        overview={overview()}
        loadingOverview={loadingOverview()}
        overviewError={overviewError()}
        heatmap={heatmap()}
        loadingHeatmap={loadingHeatmap()}
        heatmapError={heatmapError()}
        heatmapWorkerIds={heatmapWorkerIds()}
        heatmapTreatmentIds={heatmapTreatmentIds()}
        onChangeWorkerIds={setHeatmapWorkerIds}
        onChangeTreatmentIds={setHeatmapTreatmentIds}
      />
    </div>
  );
}
