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
      class="flex flex-wrap items-center gap-1.5"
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
              title={option.label}
              onClick={() => props.onToggleQuarter(option.id)}
              onDblClick={() => props.onSelectSingle(option.id)}
              class={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                active()
                  ? "bg-[#111111] text-white shadow-2xs"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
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
