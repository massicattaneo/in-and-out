import {
  formatSpanishNumber,
  type AdminStatisticsOverviewResponse,
  type AdminStatisticsWorkerRankingRow,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "./StatsColumnTooltip";
import { formatEur, formatEurWhole, formatInt, formatPct } from "./statsFormatters";

interface TeamRankingTabProps {
  data: AdminStatisticsOverviewResponse;
}

type SortKey =
  | "estimatedRevenueEur"
  | "appointmentsCount"
  | "bookedHours"
  | "eurPerHour"
  | "avgTicketEur"
  | "uniqueClients"
  | "onlineBookingRatePct";

export function TeamRankingTab(props: TeamRankingTabProps) {
  const [sortBy, setSortBy] = createSignal<SortKey>("estimatedRevenueEur");
  const [sortDir, setSortDir] = createSignal<"desc" | "asc">("desc");

  const toggleSort = (key: SortKey) => {
    if (sortBy() === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortArrow = (key: SortKey) => {
    if (sortBy() !== key) return "";
    return sortDir() === "desc" ? " ↓" : " ↑";
  };

  const rows = createMemo<AdminStatisticsWorkerRankingRow[]>(() => {
    const key = sortBy();
    const dir = sortDir() === "desc" ? -1 : 1;
    return [...props.data.workersRanking].sort((a, b) => {
      const diff = (a[key] - b[key]) * dir;
      if (diff !== 0) return diff;
      return a.label.localeCompare(b.label, "es");
    });
  });

  const totals = createMemo(() => {
    const list = props.data.workersRanking;
    const revenue = list.reduce((sum, w) => sum + w.estimatedRevenueEur, 0);
    const appointments = list.reduce((sum, w) => sum + w.appointmentsCount, 0);
    const hours = list.reduce((sum, w) => sum + w.bookedHours, 0);
    const eurPerHour = hours > 0 ? revenue / hours : 0;
    const maxEurPerHour = Math.max(0, ...list.map((w) => w.eurPerHour));
    const maxRevenue = Math.max(1, ...list.map((w) => w.estimatedRevenueEur));
    return {
      count: list.length,
      revenue,
      appointments,
      hours,
      eurPerHour,
      maxEurPerHour,
      maxRevenue,
    };
  });

  const formatHours = (hours: number) =>
    `${formatSpanishNumber(hours, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;

  return (
    <div class="space-y-5">
      {/* Team Summary KPIs */}
      <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Empleadas con Citas
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatInt(totals().count)}
          </div>
          <div class="mt-1 text-xs text-stone-500">Activas en el periodo seleccionado</div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Facturación Est. Equipo
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatEurWhole(totals().revenue)}
          </div>
          <div class="mt-1 text-xs text-stone-500">Valor catálogo de tratamientos realizados</div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Citas y Horas Cabina
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatInt(totals().appointments)}
          </div>
          <div class="mt-1 text-xs text-stone-500">{formatHours(totals().hours)} en cabina</div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Rendimiento Medio
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatEur(totals().eurPerHour)}
            <span class="ml-0.5 text-sm font-medium text-stone-500">/h</span>
          </div>
          <div class="mt-1 text-xs text-stone-500">Facturación estimada por hora en cabina</div>
        </div>
      </div>

      {/* Ranking Table */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">Ranking de Equipo</h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Una línea por empleada · haz clic en cualquier columna para ordenar el ranking.
            </p>
          </div>
        </div>

        <div class="mt-4 overflow-x-auto">
          <Show
            when={rows().length > 0}
            fallback={
              <p class="py-8 text-center text-xs text-stone-500">
                No hay citas registradas para el equipo en este periodo.
              </p>
            }
          >
            <table class="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr class="border-b border-stone-200 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  <th class="w-12 py-2 pr-2">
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
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("estimatedRevenueEur")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Ingresos est.{sortArrow("estimatedRevenueEur")}
                      </button>
                      <StatsColumnTooltip text="Suma del precio de catálogo de todos los tratamientos realizados en sus citas del periodo." />
                    </span>
                  </th>
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("appointmentsCount")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Citas{sortArrow("appointmentsCount")}
                      </button>
                      <StatsColumnTooltip text="Número total de citas con clienta atendidas en el periodo." />
                    </span>
                  </th>
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("bookedHours")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Horas{sortArrow("bookedHours")}
                      </button>
                      <StatsColumnTooltip text="Total de horas reservadas en cabina durante el periodo." />
                    </span>
                  </th>
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("eurPerHour")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        €/Hora{sortArrow("eurPerHour")}
                      </button>
                      <StatsColumnTooltip text="Rentabilidad media por hora en cabina (ingresos estimados ÷ horas)." />
                    </span>
                  </th>
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("avgTicketEur")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Ticket{sortArrow("avgTicketEur")}
                      </button>
                      <StatsColumnTooltip text="Ingreso medio estimado por cita (ingresos estimados ÷ citas)." />
                    </span>
                  </th>
                  <th class="px-2 py-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("uniqueClients")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Clientas{sortArrow("uniqueClients")}
                      </button>
                      <StatsColumnTooltip text="Número de clientas distintas atendidas durante el periodo." />
                    </span>
                  </th>
                  <th class="py-2 pl-2 text-right">
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSort("onlineBookingRatePct")}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        Online{sortArrow("onlineBookingRatePct")}
                      </button>
                      <StatsColumnTooltip text="Porcentaje de sus citas reservadas online desde la web o app." />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                <For each={rows()}>
                  {(worker, index) => {
                    const rank = () => index() + 1;
                    const barWidth = () =>
                      Math.max(3, (worker.estimatedRevenueEur / totals().maxRevenue) * 100);
                    const isTopEurPerHour = () =>
                      totals().maxEurPerHour > 0 && worker.eurPerHour === totals().maxEurPerHour;

                    return (
                      <tr class="transition hover:bg-stone-50/70">
                        <td class="py-2.5 pr-2">
                          <span
                            class={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                              rank() === 1
                                ? "bg-[#56ab29] text-white"
                                : rank() === 2
                                  ? "bg-stone-900 text-white"
                                  : rank() === 3
                                    ? "bg-stone-200 text-stone-800"
                                    : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            {rank()}
                          </span>
                        </td>
                        <td class="py-2.5 pr-3">
                          <div class="flex items-center gap-2">
                            <span class="font-semibold text-stone-950">{worker.label}</span>
                            <Show
                              when={
                                worker.fullName &&
                                worker.fullName.trim().toLowerCase() !==
                                  worker.label.trim().toLowerCase()
                              }
                            >
                              <span class="truncate text-[11px] text-stone-400">
                                {worker.fullName}
                              </span>
                            </Show>
                            <span class="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 tabular-nums">
                              {formatPct(worker.sharePct)}
                            </span>
                          </div>
                          <div class="mt-1 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-stone-100">
                            <div
                              class="h-full rounded-full bg-[#56ab29]"
                              style={{ width: `${barWidth()}%` }}
                            />
                          </div>
                        </td>
                        <td class="px-2 py-2.5 text-right font-bold text-stone-950 tabular-nums">
                          {formatEurWhole(worker.estimatedRevenueEur)}
                        </td>
                        <td class="px-2 py-2.5 text-right font-medium text-stone-800 tabular-nums">
                          {formatInt(worker.appointmentsCount)}
                        </td>
                        <td class="px-2 py-2.5 text-right text-stone-600 tabular-nums">
                          {formatHours(worker.bookedHours)}
                        </td>
                        <td class="px-2 py-2.5 text-right tabular-nums">
                          <span class="font-semibold text-stone-900">
                            {formatEur(worker.eurPerHour)}
                          </span>
                          <Show when={isTopEurPerHour()}>
                            <span class="ml-1.5 rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-semibold text-[#36671b]">
                              Top €/h
                            </span>
                          </Show>
                        </td>
                        <td class="px-2 py-2.5 text-right text-stone-700 tabular-nums">
                          {formatEur(worker.avgTicketEur)}
                        </td>
                        <td class="px-2 py-2.5 text-right text-stone-700 tabular-nums">
                          {formatInt(worker.uniqueClients)}
                        </td>
                        <td class="py-2.5 pl-2 text-right text-stone-600 tabular-nums">
                          {formatPct(worker.onlineBookingRatePct)}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </section>
    </div>
  );
}
