import type {
  AdminStatisticsOverviewResponse,
  AdminStatisticsTimelinePoint,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { formatCompactEur, formatEur, formatInt } from "../statsFormatters";
import {
  buildTrendChartGeometry,
  buildTrendChartYTicks,
  computeTimelineLabelStep,
  TREND_CHART_DIMENSIONS,
  type TrendChartGeometry,
  type TrendChartMetric,
  type TrendChartYTick,
} from "./trendChartGeometry";

type PeriodGranularity = AdminStatisticsOverviewResponse["period"]["granularity"];

interface OverviewTrendChartProps {
  timeline: AdminStatisticsTimelinePoint[];
  granularity: PeriodGranularity;
}

interface TrendChartHeaderProps {
  granularity: PeriodGranularity;
  hoveredPoint: AdminStatisticsTimelinePoint | null;
  chartMetric: TrendChartMetric;
  onSelectMetric: (metric: TrendChartMetric) => void;
}

interface TrendChartSvgProps {
  geometry: TrendChartGeometry;
  yTicks: TrendChartYTick[];
  labelStep: number;
  chartMetric: TrendChartMetric;
  hoveredIndex: number | null;
  onHoverIndex: (index: number | null) => void;
}

function formatGranularityLabel(granularity: PeriodGranularity): string {
  if (granularity === "day") return "diaria";
  if (granularity === "week") return "semanal";
  return "mensual";
}

function TrendChartHeader(props: TrendChartHeaderProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-stone-950">
          Evolución del periodo{" "}
          <span class="font-normal text-stone-500">
            ({formatGranularityLabel(props.granularity)})
          </span>
        </h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Pasa el cursor sobre cualquier punto para inspeccionar el detalle exacto.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <Show when={props.hoveredPoint}>
          {(pt) => (
            <div class="hidden items-center gap-3 rounded-xl border border-[#56ab29]/30 bg-[#f5faf2] px-3 py-1.5 text-xs sm:flex">
              <span class="font-semibold text-stone-900">{pt().label}</span>
              <span class="text-stone-600">
                Ingresos: <strong class="text-stone-950">{formatEur(pt().revenueEur)}</strong>
              </span>
              <span class="text-stone-600">
                Citas: <strong class="text-stone-950">{formatInt(pt().appointmentsCount)}</strong>
              </span>
              <span class="text-stone-600">
                Ticket: <strong class="text-stone-950">{formatEur(pt().avgTicketEur)}</strong>
              </span>
            </div>
          )}
        </Show>

        <div class="inline-flex rounded-xl border border-stone-200 bg-stone-100/70 p-0.5">
          <button
            type="button"
            onClick={() => props.onSelectMetric("revenue")}
            class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
              props.chartMetric === "revenue"
                ? "bg-[#111111] text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Ingresos (€)
          </button>
          <button
            type="button"
            onClick={() => props.onSelectMetric("appointments")}
            class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
              props.chartMetric === "appointments"
                ? "bg-[#111111] text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Citas
          </button>
        </div>
      </div>
    </div>
  );
}

function TrendChartSvg(props: TrendChartSvgProps) {
  const { width, height, padLeft, padRight, padTop, innerWidth, innerHeight } =
    TREND_CHART_DIMENSIONS;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      class="h-60 w-full min-w-[520px] select-none"
      role="img"
      aria-label="Gráfico de evolución de ingresos y citas"
      onMouseLeave={() => props.onHoverIndex(null)}
    >
      <defs>
        <linearGradient id="statsAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#56ab29" stop-opacity="0.32" />
          <stop offset="100%" stop-color="#56ab29" stop-opacity="0.02" />
        </linearGradient>
      </defs>

      <For each={props.yTicks}>
        {(tick) => (
          <g>
            <line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="#e7e5e4"
              stroke-dasharray={tick.ratio === 0 ? undefined : "3 3"}
            />
            <text
              x={padLeft - 8}
              y={tick.y + 4}
              text-anchor="end"
              class="fill-stone-400 text-[10px]"
            >
              {props.chartMetric === "revenue"
                ? formatCompactEur(tick.value)
                : Math.round(tick.value)}
            </text>
          </g>
        )}
      </For>

      <Show when={props.geometry.areaPath}>
        <path d={props.geometry.areaPath} fill="url(#statsAreaGrad)" />
      </Show>
      <Show when={props.geometry.linePath}>
        <path
          d={props.geometry.linePath}
          fill="none"
          stroke="#56ab29"
          stroke-width="2.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      </Show>

      <For each={props.geometry.points}>
        {(p) => {
          const isHovered = () => props.hoveredIndex === p.i;
          const hitWidth = Math.max(12, innerWidth / Math.max(1, props.geometry.points.length));
          const pointRadius = () => {
            if (isHovered()) return 5;
            return props.geometry.points.length <= 35 ? 3 : 2;
          };
          return (
            <g>
              <Show when={isHovered()}>
                <line
                  x1={p.x}
                  y1={padTop}
                  x2={p.x}
                  y2={padTop + innerHeight}
                  stroke="#111111"
                  stroke-opacity="0.25"
                  stroke-dasharray="3 3"
                />
              </Show>
              <circle
                cx={p.x}
                cy={p.y}
                r={pointRadius()}
                fill={isHovered() ? "#111111" : "#56ab29"}
                stroke="#ffffff"
                stroke-width="1.5"
              />
              <Show when={p.i % props.labelStep === 0 || p.i === props.geometry.points.length - 1}>
                <text
                  x={p.x}
                  y={height - 10}
                  text-anchor="middle"
                  class="fill-stone-500 text-[10px]"
                >
                  {p.pt.label}
                </text>
              </Show>
              <rect
                x={p.x - hitWidth / 2}
                y={padTop}
                width={hitWidth}
                height={innerHeight}
                fill="transparent"
                class="cursor-crosshair"
                onMouseEnter={() => props.onHoverIndex(p.i)}
              />
            </g>
          );
        }}
      </For>
    </svg>
  );
}

export function OverviewTrendChart(props: OverviewTrendChartProps) {
  const [chartMetric, setChartMetric] = createSignal<TrendChartMetric>("revenue");
  const [hoveredIndex, setHoveredIndex] = createSignal<number | null>(null);

  const geometry = createMemo(() => buildTrendChartGeometry(props.timeline, chartMetric()));
  const yTicks = createMemo(() => buildTrendChartYTicks(geometry().niceMax));
  const labelStep = createMemo(() => computeTimelineLabelStep(props.timeline.length));
  const hoveredPoint = createMemo<AdminStatisticsTimelinePoint | null>(() => {
    const idx = hoveredIndex();
    if (idx === null) return null;
    return props.timeline[idx] ?? null;
  });

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <TrendChartHeader
        granularity={props.granularity}
        hoveredPoint={hoveredPoint()}
        chartMetric={chartMetric()}
        onSelectMetric={setChartMetric}
      />

      <div class="mt-4 w-full overflow-x-auto">
        <Show
          when={props.timeline.length > 0}
          fallback={
            <div class="flex h-48 items-center justify-center text-xs text-stone-500">
              No hay datos para el periodo seleccionado.
            </div>
          }
        >
          <TrendChartSvg
            geometry={geometry()}
            yTicks={yTicks()}
            labelStep={labelStep()}
            chartMetric={chartMetric()}
            hoveredIndex={hoveredIndex()}
            onHoverIndex={setHoveredIndex}
          />
        </Show>
      </div>
    </section>
  );
}
