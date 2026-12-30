import {
  formatSpanishNumber,
  type AdminStatisticsOverviewResponse,
  type AdminStatisticsWorkerRankingRow,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "./StatsColumnTooltip";
import { formatEur, formatEurWhole, formatInt, formatPct } from "./statsFormatters";
import {
  compareWorkerRows,
  computeTeamTotals,
  occupancyBadgeClass,
  rankBadgeClass,
  TEAM_SORTABLE_COLUMNS,
  type TeamSortKey,
  type TeamTotals,
} from "./teamRanking/teamRankingModel";

interface TeamRankingTabProps {
  data: AdminStatisticsOverviewResponse;
}

function formatHours(hours: number): string {
  return `${formatSpanishNumber(hours, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
}

function TeamSummaryKpis(props: { totals: TeamTotals }) {
  return (
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Empleadas Activas
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatInt(props.totals.count)}
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show when={props.totals.shiftHours > 0} fallback="Activas en el periodo seleccionado">
            {formatHours(props.totals.shiftHours)} de turno en el periodo
          </Show>
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Facturación Est. Equipo
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatEurWhole(props.totals.revenue)}
        </div>
        <div class="mt-1 text-xs text-stone-500">Valor catálogo de tratamientos realizados</div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          <Show when={props.totals.occupancyRatePct !== null} fallback="Citas y Horas Cabina">
            Ocupación Media
          </Show>
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          <Show
            when={props.totals.occupancyRatePct !== null}
            fallback={formatInt(props.totals.appointments)}
          >
            {formatPct(props.totals.occupancyRatePct ?? 0)}
          </Show>
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show
            when={props.totals.shiftHours > 0}
            fallback={`${formatHours(props.totals.bookedHours)} en cabina`}
          >
            {formatHours(props.totals.bookedHours)} cabina / {formatHours(props.totals.shiftHours)}{" "}
            turno
          </Show>
        </div>
      </div>

      <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          <Show when={props.totals.eurPerShiftHour !== null} fallback="Rendimiento Medio">
            Rendimiento / Hora Turno
          </Show>
        </div>
        <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
          {formatEur(props.totals.eurPerShiftHour ?? props.totals.eurPerHour)}
          <span class="ml-0.5 text-sm font-medium text-stone-500">/h</span>
        </div>
        <div class="mt-1 text-xs text-stone-500">
          <Show
            when={props.totals.eurPerShiftHour !== null}
            fallback="Facturación estimada por hora en cabina"
          >
            {formatEur(props.totals.eurPerHour)}/h en cabina
          </Show>
        </div>
      </div>
    </div>
  );
}

interface TeamRankingRowProps {
  worker: AdminStatisticsWorkerRankingRow;
  rank: number;
  maxRevenue: number;
  maxEurPerShiftHour: number;
  maxEurPerHour: number;
}

function TeamRankingRow(props: TeamRankingRowProps) {
  const barWidth = () => Math.max(3, (props.worker.estimatedRevenueEur / props.maxRevenue) * 100);
  const isTopShiftRate = () =>
    props.maxEurPerShiftHour > 0 && props.worker.eurPerShiftHour === props.maxEurPerShiftHour;
  const isTopCabinRate = () =>
    props.maxEurPerShiftHour === 0 &&
    props.maxEurPerHour > 0 &&
    props.worker.eurPerHour === props.maxEurPerHour;
  const hasDistinctFullName = () =>
    Boolean(
      props.worker.fullName &&
      props.worker.fullName.trim().toLowerCase() !== props.worker.label.trim().toLowerCase(),
    );

  return (
    <tr class="transition hover:bg-stone-50/70">
      <td class="py-2.5 pr-2">
        <span
          class={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${rankBadgeClass(props.rank)}`}
        >
          {props.rank}
        </span>
      </td>
      <td class="py-2.5 pr-3">
        <div class="flex items-center gap-2">
          <span class="font-semibold text-stone-950">{props.worker.label}</span>
          <Show when={hasDistinctFullName()}>
            <span class="truncate text-[11px] text-stone-400">{props.worker.fullName}</span>
          </Show>
          <span class="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 tabular-nums">
            {formatPct(props.worker.sharePct)}
          </span>
        </div>
        <div class="mt-1 h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-stone-100">
          <div class="h-full rounded-full bg-[#56ab29]" style={{ width: `${barWidth()}%` }} />
        </div>
      </td>
      <td class="px-2 py-2.5 text-right font-bold text-stone-950 tabular-nums">
        {formatEurWhole(props.worker.estimatedRevenueEur)}
      </td>
      <td class="px-2 py-2.5 text-right font-medium text-stone-800 tabular-nums">
        {formatInt(props.worker.appointmentsCount)}
      </td>
      <td class="px-2 py-2.5 text-right text-stone-600 tabular-nums">
        {formatHours(props.worker.bookedHours)}
      </td>
      <td class="px-2 py-2.5 text-right font-medium text-stone-700 tabular-nums">
        <Show when={props.worker.shiftHours > 0} fallback={<span class="text-stone-400">—</span>}>
          {formatHours(props.worker.shiftHours)}
        </Show>
      </td>
      <td class="px-2 py-2.5 text-right tabular-nums">
        <Show
          when={props.worker.occupancyRatePct !== null}
          fallback={<span class="text-stone-400">—</span>}
        >
          <span
            class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${occupancyBadgeClass(props.worker.occupancyRatePct ?? 0)}`}
          >
            {formatPct(props.worker.occupancyRatePct ?? 0)}
          </span>
        </Show>
      </td>
      <td class="px-2 py-2.5 text-right tabular-nums">
        <Show
          when={props.worker.eurPerShiftHour !== null}
          fallback={<span class="text-stone-400">—</span>}
        >
          <span class="font-semibold text-stone-900">
            {formatEur(props.worker.eurPerShiftHour ?? 0)}
          </span>
          <Show when={isTopShiftRate()}>
            <span class="ml-1 rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-semibold text-[#36671b]">
              Top €/h
            </span>
          </Show>
        </Show>
      </td>
      <td class="px-2 py-2.5 text-right tabular-nums">
        <span class="text-stone-700">{formatEur(props.worker.eurPerHour)}</span>
        <Show when={isTopCabinRate()}>
          <span class="ml-1 rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-semibold text-[#36671b]">
            Top €/h
          </span>
        </Show>
      </td>
      <td class="px-2 py-2.5 text-right text-stone-700 tabular-nums">
        {formatEur(props.worker.avgTicketEur)}
      </td>
      <td class="px-2 py-2.5 text-right text-stone-700 tabular-nums">
        {formatInt(props.worker.uniqueClients)}
      </td>
      <td class="py-2.5 pl-2 text-right text-stone-600 tabular-nums">
        {formatPct(props.worker.onlineBookingRatePct)}
      </td>
    </tr>
  );
}

interface TeamRankingTableProps {
  rows: ReadonlyArray<AdminStatisticsWorkerRankingRow>;
  totals: TeamTotals;
  onToggleSort: (key: TeamSortKey) => void;
  sortArrow: (key: TeamSortKey) => string;
}

function TeamRankingTable(props: TeamRankingTableProps) {
  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-stone-950">Ranking de Equipo</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Una línea por empleada con horas de turno, ocupación y rendimiento real · haz clic en
            cualquier columna para ordenar.
          </p>
        </div>
      </div>

      <div class="mt-4 overflow-x-auto">
        <Show
          when={props.rows.length > 0}
          fallback={
            <p class="py-8 text-center text-xs text-stone-500">
              No hay citas ni turnos registrados para el equipo en este periodo.
            </p>
          }
        >
          <table class="w-full min-w-[960px] text-left text-xs">
            <thead>
              <tr class="border-b border-stone-200 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="w-10 py-2 pr-2">
                  <span class="inline-flex items-center">
                    #
                    <StatsColumnTooltip text="Posición en el ranking según la columna de ordenación seleccionada." />
                  </span>
                </th>
                <th class="py-2 pr-3">
                  <span class="inline-flex items-center">
                    Empleada
                    <StatsColumnTooltip text="Nombre de la empleada y su cuota porcentual sobre el total estimado del equipo." />
                  </span>
                </th>
                <For each={TEAM_SORTABLE_COLUMNS}>
                  {(col) => (
                    <th class={col.cellClass}>
                      <span class="inline-flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => props.onToggleSort(col.key)}
                          class="cursor-pointer hover:text-stone-900"
                        >
                          {col.label}
                          {props.sortArrow(col.key)}
                        </button>
                        <StatsColumnTooltip text={col.tooltip} />
                      </span>
                    </th>
                  )}
                </For>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.rows}>
                {(worker, index) => (
                  <TeamRankingRow
                    worker={worker}
                    rank={index() + 1}
                    maxRevenue={props.totals.maxRevenue}
                    maxEurPerShiftHour={props.totals.maxEurPerShiftHour}
                    maxEurPerHour={props.totals.maxEurPerHour}
                  />
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
    </section>
  );
}

export function TeamRankingTab(props: TeamRankingTabProps) {
  const [sortBy, setSortBy] = createSignal<TeamSortKey>("estimatedRevenueEur");
  const [sortDir, setSortDir] = createSignal<"desc" | "asc">("desc");

  const toggleSort = (key: TeamSortKey) => {
    if (sortBy() === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortArrow = (key: TeamSortKey) => {
    if (sortBy() !== key) return "";
    return sortDir() === "desc" ? " ↓" : " ↑";
  };

  const rows = createMemo<AdminStatisticsWorkerRankingRow[]>(() => {
    const key = sortBy();
    const dir = sortDir();
    return [...props.data.workersRanking].sort((a, b) => compareWorkerRows(a, b, key, dir));
  });

  const totals = createMemo(() =>
    computeTeamTotals(props.data.workersRanking, props.data.kpis.occupancyRatePct),
  );

  return (
    <div class="space-y-5">
      <TeamSummaryKpis totals={totals()} />
      <TeamRankingTable
        rows={rows()}
        totals={totals()}
        onToggleSort={toggleSort}
        sortArrow={sortArrow}
      />
    </div>
  );
}
