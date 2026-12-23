import { formatSpanishPercent, type AdminWorktimeKpis } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { MetricTooltip } from "./MetricTooltip";
import { formatEur, formatHours, occupancyBarColor } from "./worktimeReport";

export interface WorktimeKpiGridProps {
  kpis: AdminWorktimeKpis;
}

function DeltaBadge(props: { value: number | null; suffix: string }) {
  const isPositive = () => (props.value ?? 0) >= 0;
  return (
    <Show when={props.value !== null}>
      <span
        class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          isPositive() ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
        }`}
      >
        {isPositive() ? `+${props.value}` : props.value}
        {props.suffix}
      </span>
    </Show>
  );
}

export function WorktimeKpiSkeleton() {
  return (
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
  );
}

export function WorktimeKpiGrid(props: WorktimeKpiGridProps) {
  return (
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {/* KPI 1: Occupancy */}
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Ocupación en cabina
            <MetricTooltip text="Porcentaje de horas trabajadas dedicadas a citas en cabina (horas de citas ÷ horas trabajadas). Comparado con el periodo anterior en puntos porcentuales." />
          </span>
          <DeltaBadge value={props.kpis.occupancyDeltaPts} suffix=" pts" />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          {formatSpanishPercent(props.kpis.occupancyRate, 1)}
        </div>
        <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
          <div
            class={`h-full rounded-full ${occupancyBarColor(props.kpis.occupancyRate)}`}
            style={{
              width: `${Math.min(100, Math.max(0, props.kpis.occupancyRate))}%`,
            }}
          />
        </div>
        <p class="mt-1.5 text-[11px] text-stone-500">Horas de cita sobre horas trabajadas</p>
      </div>

      {/* KPI 2: Revenue / worker hour */}
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Facturación / hora
            <MetricTooltip text="Ingresos positivos de caja divididos entre el total de horas trabajadas por el equipo en el periodo seleccionado." />
          </span>
          <DeltaBadge value={props.kpis.eurPerWorkerHourDeltaPct} suffix="%" />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          {formatEur(props.kpis.eurPerWorkerHour)}
          <span class="text-xs font-medium text-stone-400"> /h</span>
        </div>
        <p class="mt-3 text-[11px] text-stone-500">
          Facturación periodo:{" "}
          <strong class="text-stone-800">{formatEur(props.kpis.revenueEur)}</strong>
        </p>
      </div>

      {/* KPI 3: Hours worked & alerts */}
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Horas trabajadas
          <MetricTooltip text="Total de horas fichadas y confirmadas frente a las horas planificadas en el calendario (descontando vacaciones, bajas, festivos y pausas)." />
        </span>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          {formatHours(props.kpis.totalWorkedHours)}
        </div>
        <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="text-stone-500">Plan: {formatHours(props.kpis.totalPlannedHours)}</span>
          <Show when={props.kpis.pendingDays > 0}>
            <span class="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
              {props.kpis.pendingDays} pend.
            </span>
          </Show>
          <Show when={props.kpis.overtimeDays > 0}>
            <span class="rounded-full bg-orange-100 px-2 py-0.5 font-semibold text-orange-800">
              {props.kpis.overtimeDays} días &gt;8h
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
          <DeltaBadge value={props.kpis.appointmentsDeltaPct} suffix="%" />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          {props.kpis.totalAppointments}
        </div>
        <p class="mt-3 text-[11px] text-stone-500">
          {props.kpis.uniqueClients} clientas únicas · media {props.kpis.avgAppointmentMinutes} min
        </p>
      </div>
    </div>
  );
}
