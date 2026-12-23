import type { AdminDemandHeatmapResponse } from "@in-and-out/domain";
import { createSignal } from "solid-js";
import { DemandHeatmapFilters } from "./demandHeatmap/DemandHeatmapFilters";
import { DemandHeatmapInsightsStrip } from "./demandHeatmap/DemandHeatmapInsightsStrip";
import { DemandHeatmapMatrix } from "./demandHeatmap/DemandHeatmapMatrix";
import type { DemandHeatmapMetric } from "./demandHeatmap/demandHeatmapScale";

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

export function DemandHeatmapTab(props: DemandHeatmapTabProps) {
  const [metric, setMetric] = createSignal<DemandHeatmapMetric>("count");

  return (
    <div class="space-y-5">
      <DemandHeatmapInsightsStrip heatmap={props.data} />

      <DemandHeatmapFilters
        workers={props.workers}
        treatments={props.treatments}
        selectedWorkerIds={props.selectedWorkerIds}
        selectedTreatmentIds={props.selectedTreatmentIds}
        metric={metric()}
        onChangeWorkerIds={props.onChangeWorkerIds}
        onChangeTreatmentIds={props.onChangeTreatmentIds}
        onChangeMetric={setMetric}
      />

      <DemandHeatmapMatrix heatmap={props.data} loading={props.loading} metric={metric()} />
    </div>
  );
}
