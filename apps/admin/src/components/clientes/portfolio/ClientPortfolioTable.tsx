import type { AdminClientPortfolioOutput } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEur, formatShortDateMs } from "../../estadisticas/statsFormatters";

type ClientPortfolioRowItem = AdminClientPortfolioOutput["rows"][number];

interface ClientPortfolioTableProps {
  rows: ReadonlyArray<ClientPortfolioRowItem>;
  loading: boolean;
  hasLoaded: boolean;
}

function ClientPortfolioRow(props: { row: ClientPortfolioRowItem }) {
  const fullName = () =>
    `${props.row.name} ${props.row.surname}`.trim() || props.row.email || "Sin nombre";

  return (
    <tr class="hover:bg-stone-50/70">
      <td class="px-3 py-3">
        <div class="flex items-center gap-1.5">
          <span class="font-semibold text-stone-900">{fullName()}</span>
          <Show when={props.row.wantsNewsletter}>
            <span
              title="Suscrita a newsletter"
              class="rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-medium text-[#2d5717]"
            >
              NL
            </span>
          </Show>
        </div>
        <div class="text-[11px] text-stone-500">
          {[props.row.email, props.row.tel].filter(Boolean).join(" · ") || "—"}
        </div>
      </td>
      <td class="px-3 py-3">
        <div class="font-semibold text-stone-900">{formatEur(props.row.totalSpentYear)}</div>
        <div class="text-[11px] text-stone-500">Total: {formatEur(props.row.totalSpent)}</div>
      </td>
      <td class="px-3 py-3">
        <div class="font-medium text-stone-900">
          {props.row.visitsCountYear} año · {props.row.visitsCount} total
        </div>
        <div class="text-[11px] text-stone-500">
          {props.row.avgDaysBetweenVisits !== null
            ? `Cada ${String(props.row.avgDaysBetweenVisits).replace(".", ",")} días`
            : "Cadencia: —"}
        </div>
      </td>
      <td class="px-3 py-3 text-[11px] text-stone-700">
        <div>Última: {props.row.lastVisited ? formatShortDateMs(props.row.lastVisited) : "—"}</div>
        <div class="text-stone-400">
          Primera: {props.row.firstVisited ? formatShortDateMs(props.row.firstVisited) : "—"}
        </div>
      </td>
      <td class="px-3 py-3 text-[11px] text-stone-600">
        <div class="flex flex-wrap gap-1">
          <Show when={props.row.favoriteCenterLabel}>
            <span class="rounded-md bg-sky-50 px-1.5 py-0.5 font-medium text-sky-800">
              {props.row.favoriteCenterLabel}
            </span>
          </Show>
          <Show when={props.row.favoriteWorkerName}>
            <span class="rounded-md bg-stone-100 px-1.5 py-0.5 font-medium text-stone-700">
              {props.row.favoriteWorkerName}
            </span>
          </Show>
        </div>
        <Show when={props.row.favoriteTreatmentTitle}>
          <div
            class="mt-1 max-w-[220px] truncate text-stone-500"
            title={props.row.favoriteTreatmentTitle ?? undefined}
          >
            {props.row.favoriteTreatmentTitle}
          </div>
        </Show>
      </td>
    </tr>
  );
}

export function ClientPortfolioTable(props: ClientPortfolioTableProps) {
  return (
    <Show
      when={!props.loading || props.hasLoaded}
      fallback={<p class="py-8 text-center text-xs text-stone-500">Cargando cartera...</p>}
    >
      <Show
        when={props.rows.length > 0}
        fallback={
          <p class="py-8 text-center text-xs text-stone-500">
            No se encontraron clientas con estos filtros.
          </p>
        }
      >
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-stone-200 text-xs">
            <thead class="bg-stone-50 text-left text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              <tr>
                <th class="px-3 py-2.5">Clienta</th>
                <th class="px-3 py-2.5">Gasto (año / total)</th>
                <th class="px-3 py-2.5">Visitas / Cadencia</th>
                <th class="px-3 py-2.5">Última / Primera visita</th>
                <th class="px-3 py-2.5">Preferencias</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.rows}>{(row) => <ClientPortfolioRow row={row} />}</For>
            </tbody>
          </table>
        </div>
      </Show>
    </Show>
  );
}
