import type { AdminClientPortfolioOutput } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatEur, formatInt } from "../../estadisticas/statsFormatters";

interface ClientPortfolioSummaryProps {
  summary: AdminClientPortfolioOutput["summary"];
  hasLoaded: boolean;
}

export function ClientPortfolioSummary(props: ClientPortfolioSummaryProps) {
  const needsBackfill = () =>
    props.hasLoaded &&
    props.summary.totalClients > 0 &&
    props.summary.withStatsCount < Math.max(10, Math.floor(props.summary.totalClients * 0.1));

  return (
    <>
      {/* Backfill hint if stats are not yet populated across the portfolio */}
      <Show when={needsBackfill()}>
        <div class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Estadísticas históricas pendientes de backfill:</strong> solo{" "}
          <strong>{formatInt(props.summary.withStatsCount)}</strong> de{" "}
          <strong>{formatInt(props.summary.totalClients)}</strong> perfiles tienen stats calculadas.
          Ejecuta{" "}
          <code class="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px]">
            pnpm db:backfill:client-stats
          </code>{" "}
          para poblar el histórico completo.
        </div>
      </Show>

      {/* 4 Portfolio KPIs */}
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Cartera Total
          </div>
          <div class="mt-2 text-2xl font-bold text-stone-950">
            {formatInt(props.summary.totalClients)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            {formatInt(props.summary.newsletterSubscribedCount)} suscritas a newsletter
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Gasto Medio Anual
          </div>
          <div class="mt-2 text-2xl font-bold text-[#36671b]">
            {formatEur(props.summary.avgYearlySpent)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            Histórico medio: {formatEur(props.summary.avgTotalSpent)}
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Cadencia Media
          </div>
          <div class="mt-2 text-2xl font-bold text-stone-950">
            {props.summary.avgDaysBetweenVisits !== null
              ? `${String(props.summary.avgDaysBetweenVisits).replace(".", ",")} d`
              : "—"}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            Media de {props.summary.avgVisitsYear.toFixed(1).replace(".", ",")} visitas/año
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Perfiles con Stats
          </div>
          <div class="mt-2 text-2xl font-bold text-stone-950">
            {formatInt(props.summary.withStatsCount)}
          </div>
          <div class="mt-1 text-xs text-stone-500">Actualizado cada noche a las 22:00</div>
        </div>
      </div>
    </>
  );
}
