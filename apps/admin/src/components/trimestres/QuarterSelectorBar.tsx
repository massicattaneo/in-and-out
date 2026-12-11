import { For, Show } from "solid-js";
import type { QuarterOption } from "./quarterUtils";

export interface QuarterSelectorBarProps {
  options: readonly QuarterOption[];
  selectedIds: readonly string[];
  periodLabel: string;
  onToggleQuarter: (quarterId: string) => void;
  onSelectSingle: (quarterId: string) => void;
}

export function QuarterSelectorBar(props: QuarterSelectorBarProps) {
  const isSelected = (id: string) => props.selectedIds.includes(id);

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-semibold text-stone-900">Trimestres y BBVA</h1>
          <p class="text-xs text-stone-500">
            Selecciona uno o varios trimestres para revisar gastos BBVA, IVA y beneficios.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Show when={props.periodLabel}>
            <span class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700">
              {props.periodLabel}
            </span>
          </Show>
          <span
            class={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              props.selectedIds.length === 1
                ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {props.selectedIds.length === 1
              ? "1 trimestre · Emisión habilitada"
              : `${props.selectedIds.length} trimestres · Modo consulta`}
          </span>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Selector de trimestres">
        <For each={props.options}>
          {(option) => {
            const active = () => isSelected(option.id);
            return (
              <button
                type="button"
                aria-pressed={active()}
                title={option.label}
                onClick={() => props.onToggleQuarter(option.id)}
                onDblClick={() => props.onSelectSingle(option.id)}
                class={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  active()
                    ? "border-[#56ab29] bg-[#56ab29] text-white shadow-xs"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100"
                }`}
              >
                {option.shortLabel}
              </button>
            );
          }}
        </For>
      </div>
    </section>
  );
}
