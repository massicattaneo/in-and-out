import {
  computeVipThresholdsForPeriod,
  diffCalendarDays,
  type AdminStatisticsOverviewResponse,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatEur,
  formatEurWhole,
  formatInt,
  formatPct,
  formatShortDateMs,
} from "./statsFormatters";

interface ClientsRetentionTabProps {
  data: AdminStatisticsOverviewResponse;
}

type ClientsStats = AdminStatisticsOverviewResponse["clients"];

const SEGMENT_STYLES: Record<
  "vip" | "recurrent" | "new" | "at_risk",
  { bar: string; badge: string; desc: string }
> = {
  vip: {
    bar: "bg-[#111111]",
    badge: "bg-stone-900 text-white",
    desc: "≥1.000 € o 12+ visitas con ≥600 €",
  },
  recurrent: {
    bar: "bg-[#56ab29]",
    badge: "bg-[#f2f9ee] text-[#2d5717]",
    desc: "Clientas que repiten visita",
  },
  new: {
    bar: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700",
    desc: "Primera visita registrada",
  },
  at_risk: {
    bar: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800",
    desc: "Habituales sin venir 60–180 días",
  },
};

function RetentionKpiGrid(props: { clients: ClientsStats }) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Clientas Activas
        </div>
        <div class="mt-2 text-2xl font-bold text-stone-950">
          {formatInt(props.clients.activeCount)}
        </div>
        <div class="mt-1 text-xs text-stone-500">Con al menos 1 cita en el periodo</div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Nuevas Altas
        </div>
        <div class="mt-2 text-2xl font-bold text-stone-950">
          +{formatInt(props.clients.newCount)}
        </div>
        <div class="mt-1 text-xs text-stone-500">Registros nuevos en el periodo</div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Tasa de Repetición
        </div>
        <div class="mt-2 text-2xl font-bold text-[#36671b]">
          {formatPct(props.clients.returningRatePct)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          {formatInt(props.clients.returningCount)} clientas fidelizadas
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Frecuencia Media
        </div>
        <div class="mt-2 text-2xl font-bold text-stone-950">
          {props.clients.avgVisitsPerClient.toFixed(2).replace(".", ",")}
        </div>
        <div class="mt-1 text-xs text-stone-500">Citas por clienta activa</div>
      </div>
    </div>
  );
}

function formatVipThresholdDesc(fromDate: string, toDate: string): string {
  const periodDays = Math.max(1, diffCalendarDays(fromDate, toDate) + 1);
  const { spendOnlyEur, minVisits, spendWithVisitsEur } = computeVipThresholdsForPeriod(periodDays);
  return `≥${formatInt(spendOnlyEur)} € o ${minVisits}+ visitas con ≥${formatInt(spendWithVisitsEur)} €`;
}

function PortfolioSegmentationSection(props: {
  segments: ClientsStats["segments"];
  vipDesc: string;
}) {
  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <h2 class="text-sm font-semibold text-stone-950">Segmentación de Cartera</h2>
      <p class="mt-0.5 text-xs text-stone-500">
        Distribución entre clientas VIP, recurrentes, nuevas y habituales en riesgo de fuga.
      </p>

      <div class="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-stone-100">
        <For each={props.segments}>
          {(seg) => (
            <Show when={seg.sharePct > 0}>
              <div
                class={`h-full ${SEGMENT_STYLES[seg.id].bar}`}
                style={{ width: `${seg.sharePct}%` }}
                title={`${seg.label}: ${seg.count} (${formatPct(seg.sharePct)})`}
              />
            </Show>
          )}
        </For>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <For each={props.segments}>
          {(seg) => (
            <div class="rounded-xl border border-stone-200/80 bg-stone-50/50 p-3">
              <div class="flex items-center justify-between gap-2">
                <span
                  class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SEGMENT_STYLES[seg.id].badge}`}
                >
                  {seg.label}
                </span>
                <span class="text-xs font-semibold text-stone-500">{formatPct(seg.sharePct)}</span>
              </div>
              <div class="mt-2 text-xl font-bold text-stone-950">{formatInt(seg.count)}</div>
              <div class="mt-0.5 text-[11px] text-stone-500">
                {seg.id === "vip" ? props.vipDesc : SEGMENT_STYLES[seg.id].desc}
              </div>
            </div>
          )}
        </For>
      </div>
    </section>
  );
}

function TopClientsCard(props: { topClients: ClientsStats["topClients"] }) {
  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <h3 class="text-sm font-semibold text-stone-950">Top Clientas del Periodo</h3>
      <p class="mt-0.5 text-xs text-stone-500">
        Mayores contribuyentes por gasto total y número de visitas.
      </p>

      <div class="mt-4 space-y-2">
        <Show
          when={props.topClients.length > 0}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">
              Sin datos de clientas en este periodo.
            </p>
          }
        >
          <For each={props.topClients}>
            {(c, idx) => (
              <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2.5 text-xs">
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                      idx() < 3 ? "bg-[#111111] text-white" : "bg-stone-200/80 text-stone-700"
                    }`}
                  >
                    {idx() + 1}
                  </span>
                  <div class="min-w-0">
                    <div class="truncate font-semibold text-stone-900">{c.name}</div>
                    <div class="truncate text-[11px] text-stone-500">
                      {formatInt(c.visits)} visitas · Ticket {formatEur(c.avgTicketEur)}
                      <Show when={c.lastVisitMs > 0}>
                        {" "}
                        · Últ. {formatShortDateMs(c.lastVisitMs)}
                      </Show>
                    </div>
                  </div>
                </div>
                <div class="shrink-0 text-right">
                  <div class="font-bold text-stone-950">{formatEurWhole(c.spentEur)}</div>
                  <Show when={c.tel}>
                    <a
                      href={`tel:${c.tel}`}
                      class="text-[11px] font-medium text-[#36671b] hover:underline"
                    >
                      {c.tel}
                    </a>
                  </Show>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}

function AtRiskClientsCard(props: { atRiskClients: ClientsStats["atRiskClients"] }) {
  return (
    <section class="rounded-2xl border border-amber-200/90 bg-white p-5 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-stone-950">
            Clientas Habituales en Riesgo de Fuga
          </h3>
          <p class="mt-0.5 text-xs text-stone-500">
            Clientas con ≥2 visitas en el último año que llevan entre 60 y 180 días sin volver.
          </p>
        </div>
        <span class="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
          {formatInt(props.atRiskClients.length)}
        </span>
      </div>

      <div class="mt-4 space-y-2">
        <Show
          when={props.atRiskClients.length > 0}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">
              ¡Genial! No hay clientas habituales en riesgo en este momento.
            </p>
          }
        >
          <For each={props.atRiskClients}>
            {(c) => (
              <div class="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/40 px-3 py-2.5 text-xs">
                <div class="min-w-0">
                  <div class="truncate font-semibold text-stone-900">{c.name}</div>
                  <div class="mt-0.5 text-[11px] text-stone-600">
                    {formatInt(c.historicalVisits)} visitas previas · Última:{" "}
                    {formatShortDateMs(c.lastVisitMs)}
                  </div>
                  <div class="mt-1 flex flex-wrap gap-2 text-[11px]">
                    <Show when={c.tel}>
                      <a href={`tel:${c.tel}`} class="font-medium text-[#36671b] hover:underline">
                        {c.tel}
                      </a>
                    </Show>
                    <Show when={c.email}>
                      <a
                        href={`mailto:${c.email}`}
                        class="truncate text-stone-500 hover:text-stone-900 hover:underline"
                      >
                        {c.email}
                      </a>
                    </Show>
                  </div>
                </div>
                <span class="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                  Hace {c.daysSinceLastVisit} d
                </span>
              </div>
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}

export function ClientsRetentionTab(props: ClientsRetentionTabProps) {
  return (
    <div class="space-y-5">
      <RetentionKpiGrid clients={props.data.clients} />
      <PortfolioSegmentationSection
        segments={props.data.clients.segments}
        vipDesc={formatVipThresholdDesc(props.data.period.fromDate, props.data.period.toDate)}
      />
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TopClientsCard topClients={props.data.clients.topClients} />
        <AtRiskClientsCard atRiskClients={props.data.clients.atRiskClients} />
      </div>
    </div>
  );
}
