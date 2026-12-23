import type { AdminClosureCenterOption } from "@in-and-out/domain";
import { For } from "solid-js";
import type { ClosureTypeFilter } from "./closureFormatting";

export interface CierresFilterBarProps {
  selectedYear: number;
  availableYears: readonly number[];
  onYearChange: (year: number) => void;
  selectedCenter: string;
  centers: readonly AdminClosureCenterOption[];
  onCenterChange: (center: string) => void;
  selectedType: ClosureTypeFilter;
  onTypeChange: (type: ClosureTypeFilter) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export function CierresFilterBar(props: CierresFilterBarProps) {
  return (
    <div class="flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
      <div class="flex flex-col gap-1">
        <label for="cierres-year" class="text-[11px] font-semibold text-stone-500 uppercase">
          Año
        </label>
        <select
          id="cierres-year"
          value={String(props.selectedYear)}
          onChange={(e) => props.onYearChange(Number(e.currentTarget.value))}
          class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <For each={props.availableYears}>
            {(year) => <option value={String(year)}>{year}</option>}
          </For>
        </select>
      </div>

      <div class="flex flex-col gap-1">
        <label for="cierres-center" class="text-[11px] font-semibold text-stone-500 uppercase">
          Centro
        </label>
        <select
          id="cierres-center"
          value={props.selectedCenter}
          onChange={(e) => props.onCenterChange(e.currentTarget.value)}
          class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <option value="all">Todos los centros</option>
          <For each={props.centers}>
            {(center) => <option value={String(center.index)}>{center.label}</option>}
          </For>
        </select>
      </div>

      <div class="flex flex-col gap-1">
        <label for="cierres-type" class="text-[11px] font-semibold text-stone-500 uppercase">
          Tipo
        </label>
        <select
          id="cierres-type"
          value={props.selectedType}
          onChange={(e) => props.onTypeChange(e.currentTarget.value as ClosureTypeFilter)}
          class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        >
          <option value="all">Todos</option>
          <option value="bankHoliday">Festividad</option>
          <option value="closure">Cierre</option>
        </select>
      </div>

      <div class="flex min-w-[200px] flex-1 flex-col gap-1">
        <label for="cierres-search" class="text-[11px] font-semibold text-stone-500 uppercase">
          Buscar
        </label>
        <input
          id="cierres-search"
          type="text"
          value={props.searchQuery}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Descripción o centro..."
          class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>
    </div>
  );
}
