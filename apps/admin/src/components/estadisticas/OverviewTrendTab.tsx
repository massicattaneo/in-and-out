import type { AdminStatisticsOverviewResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { CentersBreakdownCard } from "./overviewTrend/CentersBreakdownCard";
import { OverviewKpiCards } from "./overviewTrend/OverviewKpiCards";
import { OverviewTrendChart } from "./overviewTrend/OverviewTrendChart";
import { PaymentMixCard } from "./overviewTrend/PaymentMixCard";

interface OverviewTrendTabProps {
  data: AdminStatisticsOverviewResponse;
  hasWorkerFilter: boolean;
}

export function OverviewTrendTab(props: OverviewTrendTabProps) {
  return (
    <div class="space-y-5">
      <Show when={props.hasWorkerFilter}>
        <div class="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
          <strong>Nota:</strong> El filtro de empleada aplica a{" "}
          <em>citas, horas, tratamientos y clientas</em>. Los ingresos de caja se registran por
          centro y muestran el total del centro seleccionado.
        </div>
      </Show>

      <OverviewKpiCards kpis={props.data.kpis} />

      <OverviewTrendChart
        timeline={props.data.timeline}
        granularity={props.data.period.granularity}
      />

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <CentersBreakdownCard centers={props.data.centersBreakdown} />
        <PaymentMixCard
          paymentMix={props.data.paymentMix}
          totalRevenueEur={props.data.kpis.revenueEur}
        />
      </div>
    </div>
  );
}
