import { createSignal, Show } from "solid-js";

export interface StatsColumnTooltipProps {
  text: string;
}

const TOOLTIP_WIDTH = 224;

/**
 * Compact `?` legend icon for statistics table column headers.
 * Uses fixed viewport positioning so it never gets clipped by `overflow-x-auto` tables.
 */
export function StatsColumnTooltip(props: StatsColumnTooltipProps) {
  const [coords, setCoords] = createSignal<{ top: number; left: number } | null>(null);

  const show = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const centeredLeft = rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2;
    const left = Math.max(8, Math.min(centeredLeft, vw - TOOLTIP_WIDTH - 8));
    setCoords({ top: rect.bottom + 6, left });
  };

  const hide = () => setCoords(null);

  return (
    <button
      type="button"
      class="ml-1 inline-flex appearance-none border-0 bg-transparent p-0 align-middle"
      aria-label={props.text}
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={hide}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={hide}
      onClick={(e) => e.stopPropagation()}
    >
      <span class="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-stone-300 bg-white text-[9px] leading-none font-bold text-stone-500 transition hover:border-stone-500 hover:text-stone-800">
        ?
      </span>
      <Show when={coords()}>
        {(pos) => (
          <span
            role="tooltip"
            style={{
              top: `${pos().top}px`,
              left: `${pos().left}px`,
              width: `${TOOLTIP_WIDTH}px`,
            }}
            class="pointer-events-none fixed z-[200] rounded-lg bg-stone-900 px-2.5 py-2 text-left text-[11px] leading-snug font-normal tracking-normal text-stone-100 normal-case shadow-lg"
          >
            {props.text}
          </span>
        )}
      </Show>
    </button>
  );
}
