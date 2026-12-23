import type { AdminDemandHeatmapCell, AdminDemandHeatmapResponse } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { StatsColumnTooltip } from "../StatsColumnTooltip";
import { formatEurWhole, formatInt, formatPct } from "../statsFormatters";
import {
  DEMAND_DAY_FULL,
  DEMAND_DAY_SHORT,
  formatCompactMetricValue,
  formatHourRange,
  formatHoursDecimal,
  formatTotalMetricValue,
  getDemandHeatColor,
  readDemandMetricValue,
  type DemandHeatmapMetric,
} from "./demandHeatmapScale";

export interface DemandHeatmapMatrixProps {
  heatmap: AdminDemandHeatmapResponse | null;
  loading: boolean;
  metric: DemandHeatmapMetric;
}

interface DemandHeatmapHeaderProps {
  hoveredCell: AdminDemandHeatmapCell | null;
}

interface DemandHeatmapDayRowProps {
  day: number;
  hours: number[];
  daySummary: AdminDemandHeatmapResponse["byDay"][number] | undefined;
  cellLookup: Map<string, AdminDemandHeatmapCell>;
  metric: DemandHeatmapMetric;
  maxCellValue: number;
  maxDayValue: number;
  hoveredDay: number | null;
  onHoverCell: (cell: AdminDemandHeatmapCell | null) => void;
}

interface DemandHeatmapHourlyTotalsRowProps {
  byHour: AdminDemandHeatmapResponse["byHour"];
  totalBookings: number;
  totalHours: number;
  maxHourValue: number;
  metric: DemandHeatmapMetric;
}

function DemandHeatmapHeader(props: DemandHeatmapHeaderProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-stone-950">Mapa de Calor · Día × Hora</h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Intensidad de demanda por franja horaria (hora de Madrid).
        </p>
      </div>

      <Show
        when={props.hoveredCell}
        fallback={
          <div class="flex items-center gap-1.5 text-[11px] text-stone-500">
            <span>Menos</span>
            <span class="h-3 w-4 rounded-xs bg-[#fafaf9] ring-1 ring-stone-200" />
            <span class="h-3 w-4 rounded-xs bg-[#eaf6e2]" />
            <span class="h-3 w-4 rounded-xs bg-[#c5e8ae]" />
            <span class="h-3 w-4 rounded-xs bg-[#87cc5d]" />
            <span class="h-3 w-4 rounded-xs bg-[#56ab29]" />
            <span class="h-3 w-4 rounded-xs bg-[#2e6912]" />
            <span>Más</span>
          </div>
        }
      >
        {(cell) => (
          <div class="rounded-xl border border-[#56ab29]/30 bg-[#f5faf2] px-3 py-1.5 text-xs text-stone-800">
            <strong>{DEMAND_DAY_FULL[cell().dayOfWeek]}</strong> · {formatHourRange(cell().hour)} ·{" "}
            <strong>{formatInt(cell().count)} citas</strong> ({formatPct(cell().sharePct)}) ·{" "}
            {formatHoursDecimal(cell().hours)} · ~{formatEurWhole(cell().estimatedRevenueEur)}
          </div>
        )}
      </Show>
    </div>
  );
}

function DemandHeatmapDayRow(props: DemandHeatmapDayRowProps) {
  const dayVal = () => readDemandMetricValue(props.daySummary, props.metric);

  return (
    <tr>
      <td
        class={`px-2 py-1 text-xs font-semibold ${
          props.hoveredDay === props.day ? "text-[#36671b]" : "text-stone-700"
        }`}
      >
        {DEMAND_DAY_SHORT[props.day]}
      </td>
      <For each={props.hours}>
        {(hour) => {
          const cell = () => props.cellLookup.get(`${props.day}:${hour}`);
          const val = () => readDemandMetricValue(cell(), props.metric);
          const colors = () => getDemandHeatColor(val() / props.maxCellValue);
          return (
            <td class="p-0">
              <div
                onMouseEnter={() => props.onHoverCell(cell() ?? null)}
                onMouseLeave={() => props.onHoverCell(null)}
                style={{
                  "background-color": colors().bg,
                  color: colors().text,
                }}
                class="flex h-10 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold transition hover:ring-2 hover:ring-[#111111]/40"
              >
                {val() > 0 ? formatCompactMetricValue(val(), props.metric) : ""}
              </div>
            </td>
          );
        }}
      </For>
      <td class="px-2 py-1">
        <div class="flex items-center justify-end gap-2">
          <div class="h-2 w-12 overflow-hidden rounded-full bg-stone-100">
            <div
              class="h-full rounded-full bg-[#111111]"
              style={{ width: `${(dayVal() / props.maxDayValue) * 100}%` }}
            />
          </div>
          <span class="w-9 text-right text-xs font-semibold text-stone-800">
            {formatTotalMetricValue(dayVal(), props.metric)}
          </span>
        </div>
      </td>
    </tr>
  );
}

function DemandHeatmapHourlyTotalsRow(props: DemandHeatmapHourlyTotalsRowProps) {
  const grandTotal = () => (props.metric === "count" ? props.totalBookings : props.totalHours);

  return (
    <tr>
      <td class="px-2 pt-2 text-[11px] font-semibold text-stone-400">Total</td>
      <For each={props.byHour}>
        {(hourSummary) => {
          const val = () => readDemandMetricValue(hourSummary, props.metric);
          const heightPct = () => Math.max(8, (val() / props.maxHourValue) * 100);
          return (
            <td class="px-1 pt-2 align-bottom">
              <div class="flex flex-col items-center gap-1">
                <div class="flex h-8 w-4 items-end justify-center">
                  <div
                    class="w-full rounded-t-xs bg-stone-300"
                    style={{ height: `${val() > 0 ? heightPct() : 0}%` }}
                  />
                </div>
                <span class="text-[10px] font-medium text-stone-500">
                  {val() > 0 ? formatCompactMetricValue(val(), props.metric) : "0"}
                </span>
              </div>
            </td>
          );
        }}
      </For>
      <td class="px-2 pt-2 text-right text-xs font-bold text-stone-900">
        {formatTotalMetricValue(grandTotal(), props.metric)}
      </td>
    </tr>
  );
}

export function DemandHeatmapMatrix(props: DemandHeatmapMatrixProps) {
  const [hoveredCell, setHoveredCell] = createSignal<AdminDemandHeatmapCell | null>(null);

  const cellLookup = createMemo(() => {
    const map = new Map<string, AdminDemandHeatmapCell>();
    for (const cell of props.heatmap?.cells ?? []) {
      map.set(`${cell.dayOfWeek}:${cell.hour}`, cell);
    }
    return map;
  });

  const maxCellValue = createMemo(() => {
    const cells = props.heatmap?.cells ?? [];
    return Math.max(1, ...cells.map((cell) => readDemandMetricValue(cell, props.metric)));
  });

  const maxDayValue = createMemo(() => {
    const days = props.heatmap?.byDay ?? [];
    return Math.max(1, ...days.map((day) => readDemandMetricValue(day, props.metric)));
  });

  const maxHourValue = createMemo(() => {
    const hours = props.heatmap?.byHour ?? [];
    return Math.max(1, ...hours.map((hour) => readDemandMetricValue(hour, props.metric)));
  });

  const activeDays = createMemo(() => {
    const byDay = props.heatmap?.byDay ?? [];
    const hasWeekend = byDay.some((day) => day.dayOfWeek >= 6 && day.count > 0);
    return hasWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
  });

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <DemandHeatmapHeader hoveredCell={hoveredCell()} />

      <Show
        when={!props.loading && props.heatmap}
        fallback={
          <div class="flex h-56 items-center justify-center text-xs text-stone-500">
            Calculando mapa de demanda...
          </div>
        }
      >
        {(hm) => (
          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[640px] border-separate border-spacing-1">
              <thead>
                <tr>
                  <th class="w-20 px-2 py-1 text-left text-[11px] font-semibold text-stone-500">
                    <span class="inline-flex items-center">
                      Día
                      <StatsColumnTooltip text="Día de la semana. Cada celda muestra la demanda acumulada en esa franja horaria." />
                    </span>
                  </th>
                  <For each={hm().hours}>
                    {(hour) => (
                      <th
                        class={`px-1 py-1 text-center text-[11px] font-semibold ${
                          hoveredCell()?.hour === hour ? "text-[#36671b]" : "text-stone-500"
                        }`}
                      >
                        {String(hour).padStart(2, "0")}h
                      </th>
                    )}
                  </For>
                  <th class="w-24 px-2 py-1 text-right text-[11px] font-semibold text-stone-500">
                    <span class="inline-flex items-center justify-end">
                      Total
                      <StatsColumnTooltip text="Suma total de citas u horas de cabina registradas en ese día de la semana." />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <For each={activeDays()}>
                  {(day) => (
                    <DemandHeatmapDayRow
                      day={day}
                      hours={hm().hours}
                      daySummary={hm().byDay.find((entry) => entry.dayOfWeek === day)}
                      cellLookup={cellLookup()}
                      metric={props.metric}
                      maxCellValue={maxCellValue()}
                      maxDayValue={maxDayValue()}
                      hoveredDay={hoveredCell()?.dayOfWeek ?? null}
                      onHoverCell={setHoveredCell}
                    />
                  )}
                </For>

                <DemandHeatmapHourlyTotalsRow
                  byHour={hm().byHour}
                  totalBookings={hm().totalBookings}
                  totalHours={hm().totalHours}
                  maxHourValue={maxHourValue()}
                  metric={props.metric}
                />
              </tbody>
            </table>
          </div>
        )}
      </Show>
    </section>
  );
}
