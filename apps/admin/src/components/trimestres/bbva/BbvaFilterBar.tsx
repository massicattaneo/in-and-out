import type { BbvaEntryType, BbvaExpenseCategory } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { BBVA_TYPE_META, EXPENSE_CATEGORY_META, formatEuro } from "../quarterUtils";
import {
  VAT_FILTER_OPTIONS,
  type BbvaPanelViewMode,
  type ExpenseCategoryFilter,
  type VatStatusFilter,
} from "./bbvaEntryFilters";

export interface BbvaFilterBarProps {
  viewMode: BbvaPanelViewMode;
  searchText: string;
  onSearchTextChange: (value: string) => void;
  availableTypes: readonly BbvaEntryType[];
  selectedTypes: readonly BbvaEntryType[];
  onToggleType: (type: BbvaEntryType) => void;
  vatFilter: VatStatusFilter;
  onVatFilterChange: (filter: VatStatusFilter) => void;
  categoryFilter: ExpenseCategoryFilter;
  onCategoryFilterChange: (filter: ExpenseCategoryFilter) => void;
  availableCategories: readonly BbvaExpenseCategory[];
  filteredTotalEur: number;
  filteredVatEur: number;
  filteredCount: number;
  totalByTypeCount: number;
  reconciledCount: number;
}

function BbvaCategoryFilterChips(props: {
  categoryFilter: ExpenseCategoryFilter;
  availableCategories: readonly BbvaExpenseCategory[];
  onCategoryFilterChange: (filter: ExpenseCategoryFilter) => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de gasto">
      <button
        type="button"
        aria-pressed={props.categoryFilter === "all"}
        onClick={() => props.onCategoryFilterChange("all")}
        class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
          props.categoryFilter === "all"
            ? "bg-[#56ab29]/15 text-[#3d7c1c]"
            : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        }`}
      >
        Todas
      </button>
      <button
        type="button"
        aria-pressed={props.categoryFilter === "unclassified"}
        onClick={() => props.onCategoryFilterChange("unclassified")}
        class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
          props.categoryFilter === "unclassified"
            ? "bg-amber-100 text-amber-900"
            : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        }`}
      >
        Sin clasificar
      </button>
      <For each={props.availableCategories}>
        {(cat) => {
          const meta = () => EXPENSE_CATEGORY_META[cat];
          const active = () => props.categoryFilter === cat;
          return (
            <button
              type="button"
              aria-pressed={active()}
              onClick={() => props.onCategoryFilterChange(cat)}
              class={`cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                active()
                  ? meta().badgeClass
                  : "border-transparent text-stone-500 hover:bg-stone-100 hover:text-stone-800"
              }`}
            >
              {meta().shortLabel}
            </button>
          );
        }}
      </For>
    </div>
  );
}

function BbvaVatFilterChips(props: {
  vatFilter: VatStatusFilter;
  onVatFilterChange: (filter: VatStatusFilter) => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estado IVA">
      <For each={VAT_FILTER_OPTIONS}>
        {(item) => (
          <button
            type="button"
            aria-pressed={props.vatFilter === item.id}
            onClick={() => props.onVatFilterChange(item.id)}
            class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              props.vatFilter === item.id
                ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
            }`}
          >
            {item.label}
          </button>
        )}
      </For>
    </div>
  );
}

export function BbvaFilterBar(props: BbvaFilterBarProps) {
  return (
    <>
      <div class="mt-3 flex flex-col gap-2.5">
        <input
          type="search"
          aria-label="Filtrar gastos BBVA"
          placeholder="Filtrar por descripción, importe, perfil IVA o nota..."
          value={props.searchText}
          onInput={(e) => props.onSearchTextChange(e.currentTarget.value)}
          class="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />

        <Show when={props.availableTypes.length > 0}>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Tipologías BBVA">
            <For each={props.availableTypes}>
              {(type) => {
                const active = () => props.selectedTypes.includes(type);
                const meta = () => BBVA_TYPE_META[type];
                return (
                  <button
                    type="button"
                    aria-pressed={active()}
                    onClick={() => props.onToggleType(type)}
                    class={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active()
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {meta().label}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>

        <Show
          when={props.viewMode === "iva"}
          fallback={
            <BbvaCategoryFilterChips
              categoryFilter={props.categoryFilter}
              availableCategories={props.availableCategories}
              onCategoryFilterChange={props.onCategoryFilterChange}
            />
          }
        >
          <BbvaVatFilterChips
            vatFilter={props.vatFilter}
            onVatFilterChange={props.onVatFilterChange}
          />
        </Show>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-stone-200 py-2 text-xs">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-semibold text-stone-900">
            Total filtrado: <span class="text-stone-900">{formatEuro(props.filteredTotalEur)}</span>
          </span>
          <span class="font-semibold text-[#3d7c1c]">
            IVA soportado: {formatEuro(props.filteredVatEur)}
          </span>
        </div>
        <div class="flex items-center gap-3 text-stone-500">
          <span>
            {props.filteredCount}/{props.totalByTypeCount} movimientos
          </span>
          <Show when={props.reconciledCount > 0}>
            <span class="rounded-full bg-[#56ab29]/15 px-2 py-0.5 font-semibold text-[#3d7c1c]">
              Marcados: {props.reconciledCount}
            </span>
          </Show>
        </div>
      </div>
    </>
  );
}
