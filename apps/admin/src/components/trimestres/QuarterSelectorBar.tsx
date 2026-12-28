import { For } from "solid-js";
import type { QuarterOption } from "./quarterUtils";

export interface QuarterSelectorBarProps {
  options: readonly QuarterOption[];
  selectedIds: readonly string[];
  onToggleQuarter: (quarterId: string) => void;
  onSelectSingle: (quarterId: string) => void;
}

export function QuarterSelectorBar(props: QuarterSelectorBarProps) {
  const isSelected = (id: string) => props.selectedIds.includes(id);

  return (
    <div
      class="flex flex-wrap items-center gap-1"
      role="group"
      aria-label="Selector de trimestres"
    >
      <For each={props.options}>
        {(option) => {
          const active = () => isSelected(option.id);
          return (
            <button
              type="button"
              aria-pressed={active()}
              title={`${option.label} (Mayús+clic para combinar trimestres)`}
              onClick={(event) => {
                if (event.shiftKey || event.metaKey || event.ctrlKey) {
                  props.onToggleQuarter(option.id);
                } else {
                  props.onSelectSingle(option.id);
                }
              }}
              class={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                active()
                  ? "bg-stone-900 text-white shadow-2xs"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
              }`}
            >
              {option.shortLabel}
            </button>
          );
        }}
      </For>
    </div>
  );
}
