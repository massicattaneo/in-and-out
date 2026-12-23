import type { AdminStatisticsTreatmentRow } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "../StatsColumnTooltip";
import { formatEur, formatEurWhole, formatInt, formatPct } from "../statsFormatters";

type TreatmentSortKey = "count" | "estimatedRevenueEur" | "eurPerHour" | "price" | "durationMin";

interface SortableColumnDef {
  key: TreatmentSortKey;
  label: string;
  tooltip: string;
  thClass: string;
}

const SORTABLE_COLUMNS: readonly SortableColumnDef[] = [
  {
    key: "count",
    label: "Citas",
    tooltip: "Veces que se incluyó este tratamiento en citas del periodo.",
    thClass: "px-3 py-2.5 text-right",
  },
  {
    key: "price",
    label: "Precio",
    tooltip: "Precio unitario de catálogo actual del tratamiento.",
    thClass: "px-3 py-2.5 text-right",
  },
  {
    key: "durationMin",
    label: "Duración",
    tooltip: "Duración media configurada para realizar el tratamiento en cabina.",
    thClass: "px-3 py-2.5 text-right",
  },
  {
    key: "eurPerHour",
    label: "€/Hora",
    tooltip: "Rentabilidad estimada por hora en cabina (precio ÷ duración en horas).",
    thClass: "px-3 py-2.5 text-right",
  },
  {
    key: "estimatedRevenueEur",
    label: "Ingresos est.",
    tooltip: "Facturación estimada del tratamiento en el periodo (citas × precio de catálogo).",
    thClass: "py-2.5 pl-3 text-right",
  },
];

interface TreatmentsRankingTableProps {
  treatments: AdminStatisticsTreatmentRow[];
  selectedCategory: string;
}

export function TreatmentsRankingTable(props: TreatmentsRankingTableProps) {
  const [search, setSearch] = createSignal("");
  const [sortKey, setSortKey] = createSignal<TreatmentSortKey>("estimatedRevenueEur");
  const [sortDir, setSortDir] = createSignal<"desc" | "asc">("desc");

  const topEurPerHourThreshold = createMemo(() => {
    const rates = props.treatments
      .filter((t) => t.count >= 2 && t.eurPerHour > 0)
      .map((t) => t.eurPerHour)
      .sort((a, b) => b - a);
    return rates[Math.min(4, Math.max(0, rates.length - 1))] ?? Infinity;
  });

  const sortedTreatments = createMemo(() => {
    const q = search().trim().toLowerCase();
    const cat = props.selectedCategory;
    const key = sortKey();
    const dir = sortDir() === "desc" ? -1 : 1;

    return props.treatments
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
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-stone-950">
            Ranking de Tratamientos
            <Show when={props.selectedCategory}>
              <span class="ml-2 rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-medium text-[#36671b]">
                {props.selectedCategory}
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
              <For each={SORTABLE_COLUMNS}>
                {(col) => (
                  <th class={col.thClass}>
                    <span class="inline-flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        class="cursor-pointer hover:text-stone-900"
                      >
                        {col.label}
                        {sortArrow(col.key)}
                      </button>
                      <StatsColumnTooltip text={col.tooltip} />
                    </span>
                  </th>
                )}
              </For>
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
  );
}
