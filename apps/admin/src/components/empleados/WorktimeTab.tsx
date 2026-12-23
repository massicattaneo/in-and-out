import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminWorktimeCenterOption,
  AdminWorktimeWorkerContribution,
} from "@in-and-out/domain";
import { createEffect, createMemo, createResource, createSignal, Show } from "solid-js";
import { CenterPerformanceGrid } from "./worktime/CenterPerformanceGrid";
import { WorkerPerformanceTable } from "./worktime/WorkerPerformanceTable";
import { WorktimeFilterBar } from "./worktime/WorktimeFilterBar";
import { WorktimeKpiGrid, WorktimeKpiSkeleton } from "./worktime/WorktimeKpiGrid";
import {
  computePresetRange,
  downloadHourBookPdf,
  isValidIsoDateRange,
  sortWorkersByMetric,
  type DatePreset,
  type SortDirection,
  type WorkerSortKey,
} from "./worktime/worktimeReport";

export interface WorktimeTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function WorktimeTab(props: WorktimeTabProps) {
  const initialRange = computePresetRange("this_month");
  const [preset, setPreset] = createSignal<DatePreset>("this_month");
  const [fromDate, setFromDate] = createSignal(initialRange.fromDate);
  const [toDate, setToDate] = createSignal(initialRange.toDate);
  const [centerIndex, setCenterIndex] = createSignal<string>("all");
  const [sortKey, setSortKey] = createSignal<WorkerSortKey>("occupancyRate");
  const [sortDir, setSortDir] = createSignal<SortDirection>("desc");
  const [downloadingPdf, setDownloadingPdf] = createSignal(false);
  const [pdfError, setPdfError] = createSignal<string | null>(null);
  const [cachedCenters, setCachedCenters] = createSignal<AdminWorktimeCenterOption[]>([]);

  const isValidRange = createMemo(() => isValidIsoDateRange(fromDate(), toDate()));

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

  const handleFromDateChange = (val: string) => {
    if (!val) return;
    setPreset("custom");
    setFromDate(val);
    if (toDate() < val) setToDate(val);
  };

  const handleToDateChange = (val: string) => {
    if (!val) return;
    setPreset("custom");
    setToDate(val);
  };

  const toggleSort = (key: WorkerSortKey) => {
    if (sortKey() === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedWorkers = createMemo<AdminWorktimeWorkerContribution[]>(() =>
    sortWorkersByMetric(displaySummary()?.workers ?? [], sortKey(), sortDir()),
  );

  const handleDownloadPdf = async (specificWorkerIndex?: number) => {
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      await downloadHourBookPdf({
        apiBaseUrl: props.apiBaseUrl,
        fromDate: fromDate(),
        toDate: toDate(),
        centerIndex: parsedCenterIndex(),
        workerIndex: specificWorkerIndex,
      });
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Error al descargar el PDF del Libro de Firmas.",
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      <WorktimeFilterBar
        preset={preset()}
        fromDate={fromDate()}
        toDate={toDate()}
        centerIndex={centerIndex()}
        centers={cachedCenters()}
        isValidRange={isValidRange()}
        isLoading={isSummaryLoading()}
        downloadingPdf={downloadingPdf()}
        onApplyPreset={applyPreset}
        onFromDateChange={handleFromDateChange}
        onToDateChange={handleToDateChange}
        onCenterChange={setCenterIndex}
        onDownloadPdf={() => void handleDownloadPdf()}
      />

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

      <Show when={displaySummary()} fallback={<WorktimeKpiSkeleton />}>
        {(summary) => (
          <div
            class={`flex flex-col gap-5 transition-opacity duration-150 ${
              isSummaryLoading() ? "opacity-55" : "opacity-100"
            }`}
          >
            <WorktimeKpiGrid kpis={summary().kpis} />

            <WorkerPerformanceTable
              workers={sortedWorkers()}
              previousFromDate={summary().previousFromDate}
              previousToDate={summary().previousToDate}
              downloadingPdf={downloadingPdf()}
              isValidRange={isValidRange()}
              onToggleSort={toggleSort}
              onDownloadWorkerPdf={(workerIndex) => void handleDownloadPdf(workerIndex)}
            />

            <CenterPerformanceGrid centers={summary().centers} />
          </div>
        )}
      </Show>
    </div>
  );
}
