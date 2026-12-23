import { formatSpanishPercent } from "@in-and-out/domain";
import { Show } from "solid-js";

export interface DeltaPillProps {
  delta: number | null;
  suffix?: string;
}

export function DeltaPill(props: DeltaPillProps) {
  const value = () => props.delta ?? 0;
  const isPositive = () => value() >= 0;

  return (
    <Show when={props.delta !== null}>
      <span
        class={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          isPositive()
            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80"
            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80"
        }`}
      >
        <span>{isPositive() ? "↑" : "↓"}</span>
        <span>
          {isPositive() ? "+" : ""}
          {formatSpanishPercent(value(), 1)}
        </span>
        <Show when={props.suffix}>
          <span class="font-normal opacity-80">{props.suffix}</span>
        </Show>
      </span>
    </Show>
  );
}
