import type { AdminStatisticsOverviewResponse } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "./StatsColumnTooltip";
import { formatEur, formatEurWhole, formatInt, formatPct } from "./statsFormatters";

interface ServicesCatalogTabProps {
  data: AdminStatisticsOverviewResponse;
}

type TreatmentSortKey = "count" | "estimatedRevenueEur" | "eurPerHour" | "price" | "durationMin";

export function ServicesCatalogTab(props: ServicesCatalogTabProps) {
  const [search, setSearch] = createSignal("");
  const [selectedCategory, setSelectedCategory] = createSignal<string>("");
  const [sortKey, setSortKey] = createSignal<TreatmentSortKey>("estimatedRevenueEur");
  const [sortDir, setSortDir] = createSignal<"desc" | "asc">("desc");

  const maxCatRevenue = createMemo(() =>
    Math.max(1, ...props.data.categories.map((c) => c.estimatedRevenueEur)),
  );

  const topEurPerHourThreshold = createMemo(() => {
    const rates = props.data.topTreatments
      .filter((t) => t.count >= 2 && t.eurPerHour > 0)
      .map((t) => t.eurPerHour)
      .sort((a, b) => b - a);
    return rates[Math.min(4, Math.max(0, rates.length - 1))] ?? Infinity;
  });

  const sortedTreatments = createMemo(() => {
    const q = search().trim().toLowerCase();
    const cat = selectedCategory();
    const key = sortKey();
    const dir = sortDir() === "desc" ? -1 : 1;

    return props.data.topTreatments
      .filter((t) => {
        if (cat && t.type !== cat) return false;
        if (q && !t.title.toLowerCase().includes(q) && !t.type.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a[key] - b[key]) * dir);
  });

  const handleSort = (key: TreatmentSortKey) => {
    if (sortKey() === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortArrow = (key: TreatmentSortKey) =>
    sortKey() === key ? (sortDir() === "desc" ? " ↓" : " ↑") : "";

  return (
    <div class="space-y-5">
      {/* Categories Overview */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">
              Categorías por Ingresos y Rentabilidad (€/hora)
            </h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Haz clic en una categoría para filtrar la tabla de tratamientos.
            </p>
          </div>
          <Show when={selectedCategory()}>
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              class="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              Ver todas las categorías
            </button>
          </Show>
        </div>

        <Show
          when={props.data.categories.length > 0}
          fallback={
            <p class="mt-4 text-xs text-stone-500">
              No hay tratamientos registrados en el periodo.
            </p>
          }
        >
          <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            <For each={props.data.categories.slice(0, 9)}>
              {(cat) => {
                const isSelected = () => selectedCategory() === cat.type;
                const pctBar = () => Math.max(4, (cat.estimatedRevenueEur / maxCatRevenue()) * 100);
                return (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCategory((prev) => (prev === cat.type ? "" : cat.type))
                    }
                    class={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                      isSelected()
                        ? "border-[#56ab29] bg-[#f5faf2] ring-2 ring-[#56ab29]/20"
                        : "border-stone-200/80 bg-stone-50/40 hover:border-stone-300 hover:bg-white"
                    }`}
                  >
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="truncate text-xs font-bold text-stone-900">{cat.type}</span>
                      <span class="shrink-0 rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-semibold text-white">
                        {formatEur(cat.eurPerHour)}/h
                      </span>
                    </div>
                    <div class="mt-2 flex items-baseline justify-between text-xs text-stone-600">
                      <span>
                        <strong class="text-stone-950">
                          {formatEurWhole(cat.estimatedRevenueEur)}
                        </strong>{" "}
                        est.
                      </span>
                      <span>
                        {formatInt(cat.appointmentsCount)} citas ·{" "}
                        {cat.totalHours.toFixed(1).replace(".", ",")} h
                      </span>
                    </div>
                    <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80">
                      <div
                        class="h-full rounded-full bg-[#56ab29]"
                        style={{ width: `${pctBar()}%` }}
                      />
                    </div>
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </section>

      {/* Treatments Profitability Table */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">
              Ranking de Tratamientos
              <Show when={selectedCategory()}>
                <span class="ml-2 rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-medium text-[#36671b]">
                  {selectedCategory()}
                </span>
              </Show>
            </h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Identifica qué servicios generan más volumen y cuáles rinden mejor por hora de cabina.
            </p>
          </div>

          <input
            type="text"
            value={search()}
            onInput={(e) => setSearch(e.currentTarget.value)}
            placeholder="Buscar tratamiento..."
            class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none sm:w-64"
          />
        </div>

        <div class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr class="border-b border-stone-200 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="py-2.5 pr-3">
                  <span class="inline-flex items-center">
                    Tratamiento
                    <StatsColumnTooltip text="Nombre del servicio del catálogo realizado en cabina." />
                  </span>
                </th>
                <th class="px-3 py-2.5">
                  <span class="inline-flex items-center">
                    Categoría
                    <StatsColumnTooltip text="Familia o tipo de servicio al que pertenece el tratamiento." />
                  </span>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <span class="inline-flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("count")}
                      class="cursor-pointer hover:text-stone-900"
                    >
                      Citas{sortArrow("count")}
                    </button>
                    <StatsColumnTooltip text="Veces que se incluyó este tratamiento en citas del periodo." />
                  </span>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <span class="inline-flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("price")}
                      class="cursor-pointer hover:text-stone-900"
                    >
                      Precio{sortArrow("price")}
                    </button>
                    <StatsColumnTooltip text="Precio unitario de catálogo actual del tratamiento." />
                  </span>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <span class="inline-flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("durationMin")}
                      class="cursor-pointer hover:text-stone-900"
                    >
                      Duración{sortArrow("durationMin")}
                    </button>
                    <StatsColumnTooltip text="Duración media configurada para realizar el tratamiento en cabina." />
                  </span>
                </th>
                <th class="px-3 py-2.5 text-right">
                  <span class="inline-flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("eurPerHour")}
                      class="cursor-pointer hover:text-stone-900"
                    >
                      €/Hora{sortArrow("eurPerHour")}
                    </button>
                    <StatsColumnTooltip text="Rentabilidad estimada por hora en cabina (precio ÷ duración en horas)." />
                  </span>
                </th>
                <th class="py-2.5 pl-3 text-right">
                  <span class="inline-flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleSort("estimatedRevenueEur")}
                      class="cursor-pointer hover:text-stone-900"
                    >
                      Ingresos est.{sortArrow("estimatedRevenueEur")}
                    </button>
                    <StatsColumnTooltip text="Facturación estimada del tratamiento en el periodo (citas × precio de catálogo)." />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <Show
                when={sortedTreatments().length > 0}
                fallback={
                  <tr>
                    <td colSpan={7} class="py-8 text-center text-stone-500">
                      No se encontraron tratamientos con los filtros actuales.
                    </td>
                  </tr>
                }
              >
                <For each={sortedTreatments()}>
                  {(t) => {
                    const isTopProfitable = () =>
                      t.count >= 2 && t.eurPerHour >= topEurPerHourThreshold();
                    return (
                      <tr class="hover:bg-stone-50/80">
                        <td class="py-2.5 pr-3">
                          <div class="flex items-center gap-2">
                            <span class="font-semibold text-stone-900">{t.title}</span>
                            <Show when={isTopProfitable()}>
                              <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[10px] font-semibold text-[#2d5717]">
                                Top €/h
                              </span>
                            </Show>
                          </div>
                        </td>
                        <td class="px-3 py-2.5 text-stone-500">{t.type}</td>
                        <td class="px-3 py-2.5 text-right font-medium text-stone-800">
                          {formatInt(t.count)}{" "}
                          <span class="text-[10px] text-stone-400">({formatPct(t.sharePct)})</span>
                        </td>
                        <td class="px-3 py-2.5 text-right text-stone-600">{formatEur(t.price)}</td>
                        <td class="px-3 py-2.5 text-right text-stone-600">{t.durationMin} min</td>
                        <td class="px-3 py-2.5 text-right font-semibold text-[#36671b]">
                          {formatEur(t.eurPerHour)}/h
                        </td>
                        <td class="py-2.5 pl-3 text-right font-bold text-stone-950">
                          {formatEurWhole(t.estimatedRevenueEur)}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </Show>
            </tbody>
          </table>
        </div>
      </section>

      {/* Products & Bonuses Sold */}
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <h3 class="text-sm font-semibold text-stone-950">Top Productos Vendidos</h3>
          <p class="mt-0.5 text-xs text-stone-500">
            Artículos retail con más salida en el periodo.
          </p>

          <div class="mt-4 space-y-2">
            <Show
              when={props.data.topProducts.length > 0}
              fallback={
                <p class="py-6 text-center text-xs text-stone-500">
                  Sin ventas de productos registradas en este periodo.
                </p>
              }
            >
              <For each={props.data.topProducts}>
                {(p, i) => (
                  <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2 text-xs">
                    <div class="flex min-w-0 items-center gap-2.5">
                      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-stone-200/80 text-[11px] font-bold text-stone-700">
                        {i() + 1}
                      </span>
                      <div class="min-w-0">
                        <div class="truncate font-semibold text-stone-900">{p.title}</div>
                        <div class="text-[11px] text-stone-500">{p.category}</div>
                      </div>
                    </div>
                    <div class="shrink-0 text-right">
                      <div class="font-bold text-stone-950">
                        {formatEurWhole(p.estimatedRevenueEur)}
                      </div>
                      <div class="text-[11px] text-stone-500">{formatInt(p.count)} uds.</div>
                    </div>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </section>

        <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <h3 class="text-sm font-semibold text-stone-950">Top Bonos Vendidos</h3>
          <p class="mt-0.5 text-xs text-stone-500">Packs y tarjetas bono más comprados.</p>

          <div class="mt-4 space-y-2">
            <Show
              when={props.data.topBonuses.length > 0}
              fallback={
                <p class="py-6 text-center text-xs text-stone-500">
                  Sin ventas de bonos registradas en este periodo.
                </p>
              }
            >
              <For each={props.data.topBonuses}>
                {(b, i) => (
                  <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2 text-xs">
                    <div class="flex min-w-0 items-center gap-2.5">
                      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#d3edc4] text-[11px] font-bold text-[#2d5717]">
                        {i() + 1}
                      </span>
                      <div class="min-w-0">
                        <div class="truncate font-semibold text-stone-900">{b.title}</div>
                        <div class="text-[11px] text-stone-500">{b.category}</div>
                      </div>
                    </div>
                    <div class="shrink-0 text-right">
                      <div class="font-bold text-stone-950">
                        {formatEurWhole(b.estimatedRevenueEur)}
                      </div>
                      <div class="text-[11px] text-stone-500">{formatInt(b.count)} uds.</div>
                    </div>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </section>
      </div>
    </div>
  );
}
