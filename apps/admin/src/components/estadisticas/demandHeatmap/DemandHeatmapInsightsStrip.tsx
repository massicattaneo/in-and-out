import type { AdminDemandHeatmapResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatInt, formatPct } from "../statsFormatters";
import { formatHourRange, formatHoursDecimal } from "./demandHeatmapScale";

export interface DemandHeatmapInsightsStripProps {
  heatmap: AdminDemandHeatmapResponse | null;
}

export function DemandHeatmapInsightsStrip(props: DemandHeatmapInsightsStripProps) {
  return (
    <Show when={props.heatmap}>
      {(hm) => (
        <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div class="rounded-2xl border border-[#56ab29]/30 bg-gradient-to-br from-[#f5faf2] to-white p-4 shadow-2xs">
            <div class="text-[11px] font-semibold tracking-wide text-[#36671b] uppercase">
              Hora Punta
            </div>
            <Show
              when={hm().insights.peakSlot}
              fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
            >
              {(peak) => (
                <>
                  <div class="mt-1 text-lg font-bold text-stone-950">
                    {peak().dayLabel} · {formatHourRange(peak().hour)}
                  </div>
                  <div class="mt-0.5 text-xs text-stone-600">
                    {formatInt(peak().count)} citas ({formatPct(peak().sharePct)} del total)
                  </div>
                </>
              )}
            </Show>
          </div>

          <div class="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/70 to-white p-4 shadow-2xs">
            <div class="text-[11px] font-semibold tracking-wide text-sky-700 uppercase">
              Franja Valle (Oportunidad Promo)
            </div>
            <Show
              when={hm().insights.quietestActiveSlot}
              fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
            >
              {(quiet) => (
                <>
                  <div class="mt-1 text-lg font-bold text-stone-950">
                    {quiet().dayLabel} · {formatHourRange(quiet().hour)}
                  </div>
                  <div class="mt-0.5 text-xs text-stone-600">
                    Solo {formatInt(quiet().count)} citas ({formatPct(quiet().sharePct)}) · ideal
                    para promos flash
                  </div>
                </>
              )}
            </Show>
          </div>

          <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
            <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
              Día Más Fuerte
            </div>
            <Show
              when={hm().insights.busiestDay}
              fallback={<div class="mt-1.5 text-sm text-stone-500">Sin datos suficientes</div>}
            >
              {(day) => (
                <>
                  <div class="mt-1 text-lg font-bold text-stone-950">{day().dayLabel}</div>
                  <div class="mt-0.5 text-xs text-stone-600">
                    {formatInt(day().count)} citas · {formatHoursDecimal(day().hours)} (
                    {formatPct(day().sharePct)})
                  </div>
                </>
              )}
            </Show>
          </div>
        </div>
      )}
    </Show>
  );
}
