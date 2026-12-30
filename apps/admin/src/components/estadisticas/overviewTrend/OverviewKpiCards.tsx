import { formatSpanishNumber, type AdminStatisticsKpis } from "@in-and-out/domain";
import { Show } from "solid-js";
import { StatsColumnTooltip } from "../StatsColumnTooltip";
import { formatDelta, formatEur, formatEurWhole, formatInt, formatPct } from "../statsFormatters";

interface OverviewKpiCardsProps {
  kpis: AdminStatisticsKpis;
}

function deltaToneClass(value: number | null): string {
  if (value === null) return "bg-stone-100 text-stone-500";
  if (value > 0) return "bg-emerald-50 text-emerald-700 border border-emerald-200/80";
  if (value < 0) return "bg-rose-50 text-rose-700 border border-rose-200/80";
  return "bg-stone-100 text-stone-600";
}

function inlineDeltaToneClass(value: number | null): string {
  if (value === null || value === 0) return "text-stone-500";
  return value > 0 ? "text-emerald-700" : "text-rose-700";
}

function formatHoursOne(hours: number): string {
  return `${formatSpanishNumber(hours, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
}

function formatDecimalTwo(value: number): string {
  return formatSpanishNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatSignedPts(pts: number | null): string {
  if (pts === null || !Number.isFinite(pts)) return "Sin ref.";
  const formatted = formatSpanishNumber(Math.abs(pts), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  if (pts > 0) return `+${formatted} pts`;
  if (pts < 0) return `-${formatted} pts`;
  return `0,0 pts`;
}

function DeltaBadge(props: { delta: number | null; suffix?: string }) {
  return (
    <span
      class={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${deltaToneClass(props.delta)}`}
    >
      {formatDelta(props.delta)}
      <Show when={props.suffix}>
        <span class="ml-1 font-normal opacity-75">{props.suffix}</span>
      </Show>
    </span>
  );
}

function DeltaPtsBadge(props: { pts: number | null }) {
  return (
    <span
      class={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${deltaToneClass(props.pts)}`}
    >
      {formatSignedPts(props.pts)}
    </span>
  );
}

function formatSignedDiffEur(diffEur: number): string {
  if (diffEur > 0) return `+${formatEurWhole(diffEur)} más`;
  if (diffEur < 0) return `${formatEurWhole(Math.abs(diffEur))} menos`;
  return "Sin variación";
}

function RevenueAndCapacityRow(props: { kpis: AdminStatisticsKpis }) {
  const kpis = () => props.kpis;
  const hasShiftComparison = () => kpis().teamShiftHours > 0 || kpis().previousTeamShiftHours > 0;

  return (
    <>
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Ingresos
          </span>
          <DeltaBadge delta={kpis().revenueDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatEurWhole(kpis().revenueEur)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          {formatInt(kpis().salesCount)} cobros · ant. {formatEurWhole(kpis().previousRevenueEur)}
        </div>
        <Show when={kpis().normalizedRevenueDiffEur !== null}>
          <div class="mt-1 text-[11px] text-stone-500">
            A igualdad de horas:{" "}
            <span class={`font-semibold ${inlineDeltaToneClass(kpis().normalizedRevenueDiffEur)}`}>
              {formatSignedDiffEur(kpis().normalizedRevenueDiffEur ?? 0)}
            </span>
            <Show when={kpis().revenuePerShiftHourDeltaPct !== null}>
              {" "}
              ({formatDelta(kpis().revenuePerShiftHourDeltaPct)})
            </Show>
          </div>
        </Show>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Facturación / Hora
            <StatsColumnTooltip text="Ingresos de centros físicos (excluyendo Tienda Online) divididos entre las horas de turno del equipo. Permite comparar periodos con distinta plantilla." />
          </span>
          <DeltaBadge delta={kpis().revenuePerShiftHourDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          <Show when={kpis().revenuePerShiftHourEur !== null} fallback="—">
            {formatEur(kpis().revenuePerShiftHourEur ?? 0)}
            <span class="ml-0.5 text-sm font-medium text-stone-500">/h</span>
          </Show>
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show
            when={kpis().previousRevenuePerShiftHourEur !== null}
            fallback="Centros físicos · sin ref. anterior"
          >
            Centros físicos · ant. {formatEur(kpis().previousRevenuePerShiftHourEur ?? 0)}/h
          </Show>
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Ocupación y Turnos
            <StatsColumnTooltip text="Porcentaje de horas de turno cubiertas con citas en cabina (fichajes reales o calendario previsto si faltan registros) y variación total de horas del equipo." />
          </span>
          <DeltaPtsBadge pts={kpis().occupancyDeltaPts} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          <Show when={kpis().occupancyRatePct !== null} fallback="—">
            {formatPct(kpis().occupancyRatePct ?? 0)}
          </Show>
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show
            when={kpis().teamShiftHours > 0}
            fallback={`${formatHoursOne(kpis().bookedHours)} en cabina`}
          >
            {formatHoursOne(kpis().bookedHours)} / {formatHoursOne(kpis().teamShiftHours)} turno
          </Show>
        </div>
        <Show when={hasShiftComparison()}>
          <div class="mt-1 text-[11px] text-stone-500">
            Ant. {formatHoursOne(kpis().previousTeamShiftHours)}
            <Show when={kpis().teamShiftHoursDeltaPct !== null}>
              {" "}
              <span class="font-medium text-stone-700">
                ({formatDelta(kpis().teamShiftHoursDeltaPct)} h)
              </span>
            </Show>
          </div>
        </Show>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Citas Realizadas
          </span>
          <DeltaBadge delta={kpis().appointmentsDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatInt(kpis().appointmentsCount)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          {formatHoursOne(kpis().bookedHours)} en cabina · ant.{" "}
          {formatInt(kpis().previousAppointmentsCount)}
        </div>
        <Show when={kpis().appointmentsPerShiftHour !== null}>
          <div class="mt-1 text-[11px] text-stone-500">
            {formatDecimalTwo(kpis().appointmentsPerShiftHour ?? 0)} citas/h turno
            <Show when={kpis().appointmentsPerShiftHourDeltaPct !== null}>
              {" · "}
              <span
                class={`font-semibold ${inlineDeltaToneClass(kpis().appointmentsPerShiftHourDeltaPct)}`}
              >
                {formatDelta(kpis().appointmentsPerShiftHourDeltaPct)}
              </span>
            </Show>
          </div>
        </Show>
      </div>
    </>
  );
}

function CommercialAndClientsRow(props: { kpis: AdminStatisticsKpis }) {
  const kpis = () => props.kpis;

  return (
    <>
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Ticket Medio
          </span>
          <DeltaBadge delta={kpis().avgTicketDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatEur(kpis().avgTicketEur)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          Anterior: {formatEur(kpis().previousAvgTicketEur)}
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Reserva Online
          </span>
          <span class="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
            Web
          </span>
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatPct(kpis().onlineBookingRatePct)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show
            when={kpis().previousOnlineBookingRatePct !== null}
            fallback="Sin datos periodo ant."
          >
            Anterior: {formatPct(kpis().previousOnlineBookingRatePct ?? 0)}
          </Show>
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Clientas Únicas
          </span>
          <DeltaBadge delta={kpis().uniqueClientsDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatInt(kpis().uniqueClients)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          {formatPct(kpis().returningClientRatePct)} recurrentes · +
          {formatInt(kpis().newClientsCount)} nuevas
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Antelación Media
          </span>
          <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
            Agenda
          </span>
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          <Show when={kpis().avgLeadTimeDays !== null} fallback="—">
            {kpis().avgLeadTimeDays?.toFixed(1).replace(".", ",")} días
          </Show>
        </div>
        <div class="mt-1 text-xs text-stone-500">Entre reserva y cita</div>
      </div>
    </>
  );
}

export function OverviewKpiCards(props: OverviewKpiCardsProps) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <RevenueAndCapacityRow kpis={props.kpis} />
      <CommercialAndClientsRow kpis={props.kpis} />
    </div>
  );
}
