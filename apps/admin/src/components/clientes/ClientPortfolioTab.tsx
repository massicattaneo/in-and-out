import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminClientPortfolioOutput, AdminClientPortfolioSort } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEur, formatInt, formatShortDateMs } from "../estadisticas/statsFormatters";

export interface ClientPortfolioTabProps {
  adminClient: AdminApiClient;
  centers: ReadonlyArray<{ id: string; index: number; label: string }>;
}

const SORT_OPTIONS: ReadonlyArray<{ id: AdminClientPortfolioSort; label: string }> = [
  { id: "totalSpentYear", label: "Mayor gasto anual" },
  { id: "totalSpent", label: "Mayor gasto histórico" },
  { id: "visitsCountYear", label: "Más visitas (año)" },
  { id: "visitsCount", label: "Más visitas (total)" },
  { id: "lastVisited", label: "Última visita" },
  { id: "avgDaysBetweenVisits", label: "Mayor frecuencia (cadencia)" },
];

export function ClientPortfolioTab(props: ClientPortfolioTabProps) {
  const [search, setSearch] = createSignal("");
  const [debouncedSearch, setDebouncedSearch] = createSignal("");
  const [sortBy, setSortBy] = createSignal<AdminClientPortfolioSort>("totalSpentYear");
  const [centerIndex, setCenterIndex] = createSignal<number | undefined>(undefined);

  const [data, setData] = createSignal<AdminClientPortfolioOutput | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;

  const handleSearchInput = (value: string) => {
    setSearch(value);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      setDebouncedSearch(value.trim());
    }, 250);
  };

  createEffect(() => {
    const q = debouncedSearch();
    const sort = sortBy();
    const cIdx = centerIndex();
    const reqSeq = ++seq;

    setLoading(true);
    setError(null);

    void props.adminClient.clients.portfolio
      .query({
        ...(q ? { search: q } : {}),
        sortBy: sort,
        ...(cIdx !== undefined ? { centerIndex: cIdx } : {}),
        limit: 80,
      })
      .then((res) => {
        if (reqSeq !== seq) return;
        setData(res);
      })
      .catch((err) => {
        if (reqSeq !== seq) return;
        setError(
          err instanceof Error ? err.message : "No se pudieron cargar las estadísticas de cartera.",
        );
      })
      .finally(() => {
        if (reqSeq === seq) setLoading(false);
      });
  });

  const summary = () =>
    data()?.summary ?? {
      totalClients: 0,
      withStatsCount: 0,
      newsletterSubscribedCount: 0,
      avgTotalSpent: 0,
      avgYearlySpent: 0,
      avgDaysBetweenVisits: null,
      avgVisitsYear: 0,
    };

  return (
    <div class="space-y-5">
      {/* Backfill hint if stats are not yet populated across the portfolio */}
      <Show
        when={
          data() !== null &&
          summary().totalClients > 0 &&
          summary().withStatsCount < Math.max(10, Math.floor(summary().totalClients * 0.1))
        }
      >
        <div class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Estadísticas históricas pendientes de backfill:</strong> solo{" "}
          <strong>{formatInt(summary().withStatsCount)}</strong> de{" "}
          <strong>{formatInt(summary().totalClients)}</strong> perfiles tienen stats calculadas.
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
            {formatInt(summary().totalClients)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            {formatInt(summary().newsletterSubscribedCount)} suscritas a newsletter
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Gasto Medio Anual
          </div>
          <div class="mt-2 text-2xl font-bold text-[#36671b]">
            {formatEur(summary().avgYearlySpent)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            Histórico medio: {formatEur(summary().avgTotalSpent)}
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Cadencia Media
          </div>
          <div class="mt-2 text-2xl font-bold text-stone-950">
            {summary().avgDaysBetweenVisits !== null
              ? `${String(summary().avgDaysBetweenVisits).replace(".", ",")} d`
              : "—"}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            Media de {summary().avgVisitsYear.toFixed(1).replace(".", ",")} visitas/año
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Perfiles con Stats
          </div>
          <div class="mt-2 text-2xl font-bold text-stone-950">
            {formatInt(summary().withStatsCount)}
          </div>
          <div class="mt-1 text-xs text-stone-500">Actualizado cada noche a las 22:00</div>
        </div>
      </div>

      {/* Filters + Table */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">Estadísticas por Clienta</h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Gasto, frecuencia, cadencia y preferencias calculadas sobre el histórico de citas y
              caja.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search()}
              onInput={(e) => handleSearchInput(e.currentTarget.value)}
              placeholder="Buscar nombre, email o teléfono..."
              class="w-56 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
            />

            <Show when={props.centers.length > 0}>
              <select
                aria-label="Centro favorito"
                value={centerIndex() === undefined ? "" : String(centerIndex())}
                onChange={(e) => {
                  const val = e.currentTarget.value;
                  setCenterIndex(val === "" ? undefined : Number(val));
                }}
                class="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
              >
                <option value="">Todos los centros</option>
                <For each={props.centers}>
                  {(c) => <option value={String(c.index)}>{c.label}</option>}
                </For>
              </select>
            </Show>

            <select
              aria-label="Ordenar por"
              value={sortBy()}
              onChange={(e) => setSortBy(e.currentTarget.value as AdminClientPortfolioSort)}
              class="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
            >
              <For each={SORT_OPTIONS}>{(opt) => <option value={opt.id}>{opt.label}</option>}</For>
            </select>
          </div>
        </div>

        <Show when={error()}>
          <div class="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error()}
          </div>
        </Show>

        <Show
          when={!loading() || data() !== null}
          fallback={<p class="py-8 text-center text-xs text-stone-500">Cargando cartera...</p>}
        >
          <Show
            when={(data()?.rows.length ?? 0) > 0}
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
                  <For each={data()?.rows ?? []}>
                    {(row) => {
                      const fullName = () =>
                        `${row.name} ${row.surname}`.trim() || row.email || "Sin nombre";
                      return (
                        <tr class="hover:bg-stone-50/70">
                          <td class="px-3 py-3">
                            <div class="flex items-center gap-1.5">
                              <span class="font-semibold text-stone-900">{fullName()}</span>
                              <Show when={row.wantsNewsletter}>
                                <span
                                  title="Suscrita a newsletter"
                                  class="rounded-full bg-[#f2f9ee] px-1.5 py-0.5 text-[10px] font-medium text-[#2d5717]"
                                >
                                  NL
                                </span>
                              </Show>
                            </div>
                            <div class="text-[11px] text-stone-500">
                              {[row.email, row.tel].filter(Boolean).join(" · ") || "—"}
                            </div>
                          </td>
                          <td class="px-3 py-3">
                            <div class="font-semibold text-stone-900">
                              {formatEur(row.totalSpentYear)}
                            </div>
                            <div class="text-[11px] text-stone-500">
                              Total: {formatEur(row.totalSpent)}
                            </div>
                          </td>
                          <td class="px-3 py-3">
                            <div class="font-medium text-stone-900">
                              {row.visitsCountYear} año · {row.visitsCount} total
                            </div>
                            <div class="text-[11px] text-stone-500">
                              {row.avgDaysBetweenVisits !== null
                                ? `Cada ${String(row.avgDaysBetweenVisits).replace(".", ",")} días`
                                : "Cadencia: —"}
                            </div>
                          </td>
                          <td class="px-3 py-3 text-[11px] text-stone-700">
                            <div>
                              Última: {row.lastVisited ? formatShortDateMs(row.lastVisited) : "—"}
                            </div>
                            <div class="text-stone-400">
                              Primera:{" "}
                              {row.firstVisited ? formatShortDateMs(row.firstVisited) : "—"}
                            </div>
                          </td>
                          <td class="px-3 py-3 text-[11px] text-stone-600">
                            <div class="flex flex-wrap gap-1">
                              <Show when={row.favoriteCenterLabel}>
                                <span class="rounded-md bg-sky-50 px-1.5 py-0.5 font-medium text-sky-800">
                                  {row.favoriteCenterLabel}
                                </span>
                              </Show>
                              <Show when={row.favoriteWorkerName}>
                                <span class="rounded-md bg-stone-100 px-1.5 py-0.5 font-medium text-stone-700">
                                  {row.favoriteWorkerName}
                                </span>
                              </Show>
                            </div>
                            <Show when={row.favoriteTreatmentTitle}>
                              <div
                                class="mt-1 max-w-[220px] truncate text-stone-500"
                                title={row.favoriteTreatmentTitle ?? undefined}
                              >
                                {row.favoriteTreatmentTitle}
                              </div>
                            </Show>
                          </td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>
        </Show>
      </section>
    </div>
  );
}
