export interface MetricTooltipProps {
  text: string;
  align?: "left" | "center" | "right";
}

export function MetricTooltip(props: MetricTooltipProps) {
  const alignClass = () =>
    props.align === "right"
      ? "right-0"
      : props.align === "center"
        ? "left-1/2 -translate-x-1/2"
        : "left-0";

  return (
    <button
      type="button"
      class="group relative ml-1 inline-flex appearance-none border-0 bg-transparent p-0 align-middle"
      aria-label={props.text}
    >
      <span class="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-stone-300 bg-white text-[9px] leading-none font-bold text-stone-500 transition group-hover:border-stone-500 group-hover:text-stone-800">
        ?
      </span>
      <span
        role="tooltip"
        class={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-56 rounded-lg bg-stone-900 px-2.5 py-2 text-left text-[11px] leading-snug font-normal tracking-normal text-stone-100 normal-case shadow-lg group-hover:block group-focus:block ${alignClass()}`}
      >
        {props.text}
      </span>
    </button>
  );
}
