import type { AdminStatisticsKpis } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatDelta, formatEur, formatEurWhole, formatInt, formatPct } from "../statsFormatters";

interface OverviewKpiCardsProps {
  kpis: AdminStatisticsKpis;
}

function DeltaBadge(props: { delta: number | null; suffix?: string }) {
  const tone = () => {
    if (props.delta === null) return "bg-stone-100 text-stone-500";
    if (props.delta > 0) return "bg-emerald-50 text-emerald-700 border border-emerald-200/80";
    if (props.delta < 0) return "bg-rose-50 text-rose-700 border border-rose-200/80";
    return "bg-stone-100 text-stone-600";
  };
  return (
    <span
      class={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone()}`}
    >
      {formatDelta(props.delta)}
      <Show when={props.suffix}>
        <span class="ml-1 font-normal opacity-75">{props.suffix}</span>
      </Show>
    </span>
  );
}

export function OverviewKpiCards(props: OverviewKpiCardsProps) {
  const kpis = () => props.kpis;

  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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
      </div>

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
            Citas Realizadas
          </span>
          <DeltaBadge delta={kpis().appointmentsDeltaPct} />
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatInt(kpis().appointmentsCount)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          {kpis().bookedHours.toFixed(1).replace(".", ",")} h en cabina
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
    </div>
  );
}
