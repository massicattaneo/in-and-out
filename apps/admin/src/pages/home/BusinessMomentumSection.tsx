import type {
  AdminDashboardOverviewResponse,
  AdminDashboardPeriodComparison,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { DeltaPill } from "./DeltaPill";
import { formatWholeEur } from "./homeFormatting";

export interface BusinessMomentumSectionProps {
  comparisons: AdminDashboardOverviewResponse["comparisons"];
}

function ComparisonCard(props: {
  title: string;
  comparison: AdminDashboardPeriodComparison;
  previousLabel: string;
}) {
  const pctElapsed = () =>
    Math.min(
      100,
      Math.round((props.comparison.elapsedDays / Math.max(1, props.comparison.totalDays)) * 100),
    );

  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">{props.title}</p>
            <p class="mt-0.5 text-[11px] text-stone-400">{props.comparison.label}</p>
          </div>
          <DeltaPill delta={props.comparison.deltaPct} />
        </div>

        <p class="mt-3 text-2xl font-semibold tracking-tight text-stone-900">
          {formatWholeEur(props.comparison.currentEur)}
        </p>

        <p class="mt-1 text-xs text-stone-500">
          {props.previousLabel}:{" "}
          <span class="font-medium text-stone-700">
            {formatWholeEur(props.comparison.previousEur)}
          </span>
        </p>
      </div>

      <div class="mt-4 space-y-2">
        <Show
          when={
            props.comparison.projectedEur !== null &&
            props.comparison.elapsedDays < props.comparison.totalDays
          }
        >
          <div class="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-1.5 text-xs">
            <span class="text-stone-500">Proyección cierre</span>
            <span class="font-semibold text-stone-900">
              ~{formatWholeEur(props.comparison.projectedEur ?? 0)}
            </span>
          </div>
        </Show>

        <div>
          <div class="flex items-center justify-between text-[11px] text-stone-400">
            <span>
              Día {props.comparison.elapsedDays} de {props.comparison.totalDays}
            </span>
            <span>{pctElapsed()}%</span>
          </div>
          <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              class="h-full rounded-full bg-stone-800 transition-all"
              style={{ width: `${pctElapsed()}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function BusinessMomentumSection(props: BusinessMomentumSectionProps) {
  return (
    <div class="space-y-2.5">
      <div class="flex items-center justify-between">
        <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
          Ritmo del Negocio (Comparativa Interanual)
        </h2>
        <A href="/estadisticas" class="text-xs font-medium text-stone-500 hover:text-stone-900">
          Ver analítica completa →
        </A>
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        <ComparisonCard
          title="Este Mes"
          comparison={props.comparisons.month}
          previousLabel="Mismo periodo año ant."
        />
        <ComparisonCard
          title="Este Trimestre"
          comparison={props.comparisons.quarter}
          previousLabel="Mismo periodo año ant."
        />
        <ComparisonCard
          title="Este Año (YTD)"
          comparison={props.comparisons.year}
          previousLabel="Mismo periodo año ant."
        />
      </div>
    </div>
  );
}
