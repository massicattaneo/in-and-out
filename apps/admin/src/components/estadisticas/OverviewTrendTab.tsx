import type {
  AdminStatisticsOverviewResponse,
  AdminStatisticsTimelinePoint,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  formatCompactEur,
  formatDelta,
  formatEur,
  formatEurWhole,
  formatInt,
  formatPct,
} from "./statsFormatters";

interface OverviewTrendTabProps {
  data: AdminStatisticsOverviewResponse;
  hasWorkerFilter: boolean;
}

const PAYMENT_COLORS: Record<"tarjeta" | "efectivo" | "online", string> = {
  tarjeta: "#56ab29",
  efectivo: "#111111",
  online: "#0ea5e9",
};

function DeltaBadge(props: { delta: number | null; suffix?: string }) {
  const tone = () => {
    if (props.delta === null) return "bg-stone-100 text-stone-500";
    if (props.delta > 0) return "bg-emerald-50 text-emerald-700 border border-emerald-200/80";
    if (props.delta < 0) return "bg-rose-50 text-rose-700 border border-rose-200/80";
    return "bg-stone-100 text-stone-600";
  };
  return (
    <span class={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone()}`}>
      {formatDelta(props.delta)}
      <Show when={props.suffix}>
        <span class="ml-1 font-normal opacity-75">{props.suffix}</span>
      </Show>
    </span>
  );
}

export function OverviewTrendTab(props: OverviewTrendTabProps) {
  const [chartMetric, setChartMetric] = createSignal<"revenue" | "appointments">("revenue");
  const [hoveredIndex, setHoveredIndex] = createSignal<number | null>(null);

  const timeline = () => props.data.timeline;

  const chartStats = createMemo(() => {
    const pts = timeline();
    const metric = chartMetric();
    const values = pts.map((p) => (metric === "revenue" ? p.revenueEur : p.appointmentsCount));
    const maxVal = Math.max(1, ...values);
    const niceMax =
      metric === "revenue"
        ? Math.ceil((maxVal * 1.12) / 50) * 50 || 100
        : Math.ceil(maxVal * 1.15) || 5;
    return { pts, values, niceMax };
  });

  const hoveredPoint = createMemo<AdminStatisticsTimelinePoint | null>(() => {
    const idx = hoveredIndex();
    if (idx === null) return null;
    return timeline()[idx] ?? null;
  });

  // SVG chart dimensions
  const W = 760;
  const H = 240;
  const PAD_L = 56;
  const PAD_R = 16;
  const PAD_T = 18;
  const PAD_B = 34;
  const INNER_W = W - PAD_L - PAD_R;
  const INNER_H = H - PAD_T - PAD_B;

  const svgCoords = createMemo(() => {
    const { pts, values, niceMax } = chartStats();
    const n = pts.length;
    if (n === 0) return { points: [], linePath: "", areaPath: "" };
    const stepX = n > 1 ? INNER_W / (n - 1) : 0;
    const points = pts.map((pt, i) => {
      const x = n > 1 ? PAD_L + i * stepX : PAD_L + INNER_W / 2;
      const val = values[i] ?? 0;
      const y = PAD_T + INNER_H - (val / niceMax) * INNER_H;
      return { x, y, val, pt, i };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const baseY = PAD_T + INNER_H;
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${baseY} L ${points[0]!.x.toFixed(1)} ${baseY} Z`
        : "";
    return { points, linePath, areaPath };
  });

  const yTicks = createMemo(() => {
    const max = chartStats().niceMax;
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      value: max * ratio,
      y: PAD_T + INNER_H - ratio * INNER_H,
    }));
  });

  const labelStep = createMemo(() => {
    const n = timeline().length;
    if (n <= 10) return 1;
    if (n <= 20) return 2;
    if (n <= 35) return 5;
    return Math.ceil(n / 8);
  });

  // Donut chart segments for Payment Mix
  const donutSegments = createMemo(() => {
    const items = props.data.paymentMix;
    const total = items.reduce((s, item) => s + item.amountEur, 0);
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return items.map((item) => {
      const ratio = total > 0 ? item.amountEur / total : 0;
      const dash = ratio * circumference;
      const seg = {
        ...item,
        color: PAYMENT_COLORS[item.method],
        dashArray: `${dash} ${circumference - dash}`,
        dashOffset: -offset,
      };
      offset += dash;
      return seg;
    });
  });

  const kpis = () => props.data.kpis;
  const maxCenterRev = createMemo(() =>
    Math.max(1, ...props.data.centersBreakdown.map((c) => c.revenueEur)),
  );

  return (
    <div class="space-y-5">
      <Show when={props.hasWorkerFilter}>
        <div class="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
          <strong>Nota:</strong> El filtro de empleada aplica a <em>citas, horas, tratamientos y clientas</em>. Los ingresos de caja se registran por centro y muestran el total del centro seleccionado.
        </div>
      </Show>

      {/* 6 Executive KPI Cards */}
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Ingresos
            </span>
            <DeltaBadge delta={kpis().revenueDeltaPct} />
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatEurWhole(kpis().revenueEur)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            {formatInt(kpis().salesCount)} cobros · ant. {formatEurWhole(kpis().previousRevenueEur)}
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Ticket Medio
            </span>
            <DeltaBadge delta={kpis().avgTicketDeltaPct} />
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatEur(kpis().avgTicketEur)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            Anterior: {formatEur(kpis().previousAvgTicketEur)}
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Citas Realizadas
            </span>
            <DeltaBadge delta={kpis().appointmentsDeltaPct} />
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatInt(kpis().appointmentsCount)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            {kpis().bookedHours.toFixed(1).replace(".", ",")} h en cabina
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Reserva Online
            </span>
            <span class="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
              Web
            </span>
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatPct(kpis().onlineBookingRatePct)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            <Show
              when={kpis().previousOnlineBookingRatePct !== null}
              fallback="Sin datos periodo ant."
            >
              Anterior: {formatPct(kpis().previousOnlineBookingRatePct ?? 0)}
            </Show>
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Clientas Únicas
            </span>
            <DeltaBadge delta={kpis().uniqueClientsDeltaPct} />
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            {formatInt(kpis().uniqueClients)}
          </div>
          <div class="mt-1 text-xs text-stone-500">
            {formatPct(kpis().returningClientRatePct)} recurrentes · +{formatInt(kpis().newClientsCount)} nuevas
          </div>
        </div>

        <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Antelación Media
            </span>
            <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
              Agenda
            </span>
          </div>
          <div class="mt-2 text-2xl font-bold tracking-tight text-stone-950">
            <Show when={kpis().avgLeadTimeDays !== null} fallback="—">
              {kpis().avgLeadTimeDays?.toFixed(1).replace(".", ",")} días
            </Show>
          </div>
          <div class="mt-1 text-xs text-stone-500">Entre reserva y cita</div>
        </div>
      </div>

      {/* Main Trend Chart */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">
              Evolución del periodo{" "}
              <span class="font-normal text-stone-500">
                (
                {props.data.period.granularity === "day"
                  ? "diaria"
                  : props.data.period.granularity === "week"
                    ? "semanal"
                    : "mensual"}
                )
              </span>
            </h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Pasa el cursor sobre cualquier punto para inspeccionar el detalle exacto.
            </p>
          </div>

          <div class="flex items-center gap-2">
            <Show when={hoveredPoint()}>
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
                onClick={() => setChartMetric("revenue")}
                class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                  chartMetric() === "revenue"
                    ? "bg-[#111111] text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Ingresos (€)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("appointments")}
                class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
                  chartMetric() === "appointments"
                    ? "bg-[#111111] text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Citas
              </button>
            </div>
          </div>
        </div>

        <div class="mt-4 w-full overflow-x-auto">
          <Show
            when={timeline().length > 0}
            fallback={
              <div class="flex h-48 items-center justify-center text-xs text-stone-500">
                No hay datos para el periodo seleccionado.
              </div>
            }
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              class="h-60 w-full min-w-[520px] select-none"
              role="img"
              aria-label="Gráfico de evolución de ingresos y citas"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <defs>
                <linearGradient id="statsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#56ab29" stop-opacity="0.32" />
                  <stop offset="100%" stop-color="#56ab29" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines + Y labels */}
              <For each={yTicks()}>
                {(tick) => (
                  <g>
                    <line
                      x1={PAD_L}
                      y1={tick.y}
                      x2={W - PAD_R}
                      y2={tick.y}
                      stroke="#e7e5e4"
                      stroke-dasharray={tick.ratio === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={PAD_L - 8}
                      y={tick.y + 4}
                      text-anchor="end"
                      class="fill-stone-400 text-[10px]"
                    >
                      {chartMetric() === "revenue"
                        ? formatCompactEur(tick.value)
                        : Math.round(tick.value)}
                    </text>
                  </g>
                )}
              </For>

              {/* Area & Line */}
              <Show when={svgCoords().areaPath}>
                <path d={svgCoords().areaPath} fill="url(#statsAreaGrad)" />
              </Show>
              <Show when={svgCoords().linePath}>
                <path
                  d={svgCoords().linePath}
                  fill="none"
                  stroke="#56ab29"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                />
              </Show>

              {/* Hover vertical guide & points */}
              <For each={svgCoords().points}>
                {(p) => {
                  const isHovered = () => hoveredIndex() === p.i;
                  const hitWidth = Math.max(
                    12,
                    INNER_W / Math.max(1, svgCoords().points.length),
                  );
                  return (
                    <g>
                      <Show when={isHovered()}>
                        <line
                          x1={p.x}
                          y1={PAD_T}
                          x2={p.x}
                          y2={PAD_T + INNER_H}
                          stroke="#111111"
                          stroke-opacity="0.25"
                          stroke-dasharray="3 3"
                        />
                      </Show>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isHovered() ? 5 : svgCoords().points.length <= 35 ? 3 : 2}
                        fill={isHovered() ? "#111111" : "#56ab29"}
                        stroke="#ffffff"
                        stroke-width="1.5"
                      />
                      <Show when={p.i % labelStep() === 0 || p.i === svgCoords().points.length - 1}>
                        <text
                          x={p.x}
                          y={H - 10}
                          text-anchor="middle"
                          class="fill-stone-500 text-[10px]"
                        >
                          {p.pt.label}
                        </text>
                      </Show>
                      <rect
                        x={p.x - hitWidth / 2}
                        y={PAD_T}
                        width={hitWidth}
                        height={INNER_H}
                        fill="transparent"
                        class="cursor-crosshair"
                        onMouseEnter={() => setHoveredIndex(p.i)}
                      />
                    </g>
                  );
                }}
              </For>
            </svg>
          </Show>
        </div>
      </section>

      {/* Bottom 2-column grid: Centers Breakdown + Payment Mix */}
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-7">
          <h3 class="text-sm font-semibold text-stone-950">Rendimiento por Centro</h3>
          <p class="mt-0.5 text-xs text-stone-500">
            Ingresos, cuota sobre el total, citas y ticket medio por ubicación.
          </p>

          <div class="mt-4 space-y-3.5">
            <Show
              when={props.data.centersBreakdown.length > 0}
              fallback={<p class="text-xs text-stone-500">Sin movimientos en este periodo.</p>}
            >
              <For each={props.data.centersBreakdown}>
                {(center) => {
                  const widthPct = () => Math.max(2, (center.revenueEur / maxCenterRev()) * 100);
                  return (
                    <div class="space-y-1.5">
                      <div class="flex items-baseline justify-between gap-2 text-xs">
                        <div class="flex items-center gap-2">
                          <span class="font-semibold text-stone-900">{center.label}</span>
                          <span class="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                            {formatPct(center.sharePct)}
                          </span>
                        </div>
                        <div class="flex items-center gap-3 text-stone-600">
                          <Show when={center.appointmentsCount > 0}>
                            <span>{formatInt(center.appointmentsCount)} citas</span>
                          </Show>
                          <span>Ticket {formatEur(center.avgTicketEur)}</span>
                          <span class="font-bold text-stone-950">{formatEurWhole(center.revenueEur)}</span>
                        </div>
                      </div>
                      <div class="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          class={`h-full rounded-full transition-all ${
                            center.isPhysical ? "bg-[#56ab29]" : "bg-sky-500"
                          }`}
                          style={{ width: `${widthPct()}%` }}
                        />
                      </div>
                    </div>
                  );
                }}
              </For>
            </Show>
          </div>
        </section>

        <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-5">
          <h3 class="text-sm font-semibold text-stone-950">Mix de Métodos de Pago</h3>
          <p class="mt-0.5 text-xs text-stone-500">Distribución de cobros en caja y tienda online.</p>

          <div class="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <div class="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 140 140" class="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r="58"
                  fill="none"
                  stroke="#f5f5f4"
                  stroke-width="16"
                />
                <For each={donutSegments()}>
                  {(seg) => (
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="none"
                      stroke={seg.color}
                      stroke-width="16"
                      stroke-dasharray={seg.dashArray}
                      stroke-dashoffset={seg.dashOffset}
                    />
                  )}
                </For>
              </svg>
              <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span class="text-[10px] font-medium text-stone-400 uppercase">Total</span>
                <span class="text-sm font-bold text-stone-950">
                  {formatCompactEur(kpis().revenueEur)}
                </span>
              </div>
            </div>

            <div class="w-full flex-1 space-y-2.5">
              <For each={donutSegments()}>
                {(seg) => (
                  <div class="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2 text-xs">
                    <div class="flex items-center gap-2">
                      <span
                        class="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ "background-color": seg.color }}
                      />
                      <div>
                        <div class="font-semibold text-stone-900">{seg.label}</div>
                        <div class="text-[11px] text-stone-500">{formatInt(seg.count)} cobros</div>
                      </div>
                    </div>
                    <div class="text-right">
                      <div class="font-bold text-stone-950">{formatEurWhole(seg.amountEur)}</div>
                      <div class="text-[11px] text-stone-500">{formatPct(seg.sharePct)}</div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
