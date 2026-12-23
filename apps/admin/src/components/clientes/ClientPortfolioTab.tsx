import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminClientPortfolioOutput, AdminClientPortfolioSort } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { ClientPortfolioSummary } from "./portfolio/ClientPortfolioSummary";
import { ClientPortfolioTable } from "./portfolio/ClientPortfolioTable";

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

const EMPTY_PORTFOLIO_SUMMARY: AdminClientPortfolioOutput["summary"] = {
  totalClients: 0,
  withStatsCount: 0,
  newsletterSubscribedCount: 0,
  avgTotalSpent: 0,
  avgYearlySpent: 0,
  avgDaysBetweenVisits: null,
  avgVisitsYear: 0,
};

export function ClientPortfolioTab(props: ClientPortfolioTabProps) {
  const [search, setSearch] = createSignal("");
  const [debouncedSearch, setDebouncedSearch] = createSignal("");
  const [sortBy, setSortBy] = createSignal<AdminClientPortfolioSort>("totalSpentYear");
  const [centerIndex, setCenterIndex] = createSignal<number | undefined>(undefined);

  const [portfolio, setPortfolio] = createSignal<AdminClientPortfolioOutput | null>(null);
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
        setPortfolio(res);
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

  const summary = () => portfolio()?.summary ?? EMPTY_PORTFOLIO_SUMMARY;

  return (
    <div class="space-y-5">
      <ClientPortfolioSummary summary={summary()} hasLoaded={portfolio() !== null} />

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

        <ClientPortfolioTable
          rows={portfolio()?.rows ?? []}
          loading={loading()}
          hasLoaded={portfolio() !== null}
        />
      </section>
    </div>
  );
}
