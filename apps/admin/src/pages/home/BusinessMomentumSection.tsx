import {
  formatSpanishNumber,
  formatSpanishSignedPercent,
  type AdminDashboardOverviewResponse,
  type AdminDashboardPeriodComparison,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { DeltaPill } from "./DeltaPill";
import { formatExactEur, formatWholeEur } from "./homeFormatting";

export interface BusinessMomentumSectionProps {
  comparisons: AdminDashboardOverviewResponse["comparisons"];
}

function formatCompactHours(hours: number): string {
  const decimals = Math.abs(hours) >= 100 ? 0 : 1;
  return `${formatSpanishNumber(hours, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} h`;
}

function formatNormalizedDiffLabel(diffEur: number): string {
  if (diffEur > 0) return `+${formatWholeEur(diffEur)} más`;
  if (diffEur < 0) return `${formatWholeEur(Math.abs(diffEur))} menos`;
  return "Sin variación";
}

function normalizedDiffToneClass(diffEur: number): string {
  if (diffEur > 0) return "text-emerald-700";
  if (diffEur < 0) return "text-rose-700";
  return "text-stone-700";
}

function buildHourlyTooltip(c: AdminDashboardPeriodComparison): string {
  if (c.currentEurPerHour === null || c.previousEurPerHour === null) {
    return "Comparativa en centros físicos ajustada a las horas trabajadas del equipo.";
  }
  return `Centros físicos: ${formatExactEur(c.currentEurPerHour)}/h este año vs ${formatExactEur(c.previousEurPerHour)}/h el año anterior.`;
}

function HourlyProductivityBox(props: { comparison: AdminDashboardPeriodComparison }) {
  const c = () => props.comparison;
  const hasHours = () => c().currentShiftHours > 0 || c().previousShiftHours > 0;

  return (
    <Show when={hasHours()}>
      <div
        class="mt-3 rounded-xl border border-stone-100 bg-stone-50/80 px-3 py-2"
        title={buildHourlyTooltip(c())}
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-medium text-stone-500">A igualdad de horas</span>
          <DeltaPill delta={c().eurPerHourDeltaPct} />
        </div>
        <div class="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
          <Show
            when={c().normalizedDiffEur !== null}
            fallback={<span class="text-stone-500">Sin ref. de horas ant.</span>}
          >
            <span
              class={`font-semibold tabular-nums ${normalizedDiffToneClass(c().normalizedDiffEur ?? 0)}`}
            >
              {formatNormalizedDiffLabel(c().normalizedDiffEur ?? 0)}
            </span>
          </Show>
          <span class="text-[11px] text-stone-500 tabular-nums">
            {formatCompactHours(c().currentShiftHours)} vs{" "}
            {formatCompactHours(c().previousShiftHours)}
            <Show when={c().shiftHoursDeltaPct !== null}>
              {" "}
              ({formatSpanishSignedPercent(c().shiftHoursDeltaPct ?? 0, 1)})
            </Show>
          </span>
        </div>
      </div>
    </Show>
  );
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

        <HourlyProductivityBox comparison={props.comparison} />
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
