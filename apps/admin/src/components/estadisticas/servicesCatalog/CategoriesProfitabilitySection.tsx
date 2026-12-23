import type { AdminStatisticsCategoryItem } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatEur, formatEurWhole, formatInt } from "../statsFormatters";

interface CategoriesProfitabilitySectionProps {
  categories: AdminStatisticsCategoryItem[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoriesProfitabilitySection(props: CategoriesProfitabilitySectionProps) {
  const maxCatRevenue = createMemo(() =>
    Math.max(1, ...props.categories.map((c) => c.estimatedRevenueEur)),
  );

  return (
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
        <Show when={props.selectedCategory}>
          <button
            type="button"
            onClick={() => props.onSelectCategory("")}
            class="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
          >
            Ver todas las categorías
          </button>
        </Show>
      </div>

      <Show
        when={props.categories.length > 0}
        fallback={
          <p class="mt-4 text-xs text-stone-500">No hay tratamientos registrados en el periodo.</p>
        }
      >
        <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <For each={props.categories.slice(0, 9)}>
            {(cat) => {
              const isSelected = () => props.selectedCategory === cat.type;
              const pctBar = () => Math.max(4, (cat.estimatedRevenueEur / maxCatRevenue()) * 100);
              return (
                <button
                  type="button"
                  onClick={() =>
                    props.onSelectCategory(props.selectedCategory === cat.type ? "" : cat.type)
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
  );
}
