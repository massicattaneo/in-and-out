import { formatSpanishPercent, type AdminWorktimeCenterPerformance } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { MetricTooltip } from "./MetricTooltip";
import { formatEur, formatHours, occupancyBadgeColor } from "./worktimeReport";

export interface CenterPerformanceGridProps {
  centers: ReadonlyArray<AdminWorktimeCenterPerformance>;
}

export function CenterPerformanceGrid(props: CenterPerformanceGridProps) {
  return (
    <Show when={props.centers.length > 0}>
      <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
        <h2 class="text-sm font-semibold text-stone-900">Rendimiento por centro</h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Facturación de caja cruzada con horas de apertura, horas de equipo y ocupación en cabina.
        </p>

        <div class="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          <For each={props.centers}>
            {(center) => (
              <div class="rounded-xl border border-stone-200 bg-stone-50/50 p-4">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-bold tracking-wide text-stone-900">
                    {center.centerLabel}
                  </h3>
                  <span
                    class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${occupancyBadgeColor(center.occupancyRate)}`}
                  >
                    {formatSpanishPercent(center.occupancyRate, 0)} ocup.
                  </span>
                </div>

                <div class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <div class="text-[11px] text-stone-500">Facturación</div>
                    <div class="font-bold text-stone-900">{formatEur(center.revenueEur)}</div>
                  </div>
                  <div>
                    <div class="text-[11px] text-stone-500">
                      €/h trabajada
                      <MetricTooltip text="Facturación del centro dividida entre la suma de horas trabajadas por todas las empleadas en ese centro." />
                    </div>
                    <div class="font-bold text-[#36671b]">{formatEur(center.eurPerWorkerHour)}</div>
                  </div>
                  <div>
                    <div class="text-[11px] text-stone-500">
                      €/h apertura
                      <MetricTooltip text="Facturación del centro dividida entre las horas totales que el centro estuvo abierto (desde la primera entrada hasta la última salida del día)." />
                    </div>
                    <div class="font-semibold text-stone-800">
                      {formatEur(center.eurPerOpenHour)}
                    </div>
                  </div>
                  <div>
                    <div class="text-[11px] text-stone-500">Horas equipo / citas</div>
                    <div class="font-semibold text-stone-800">
                      {formatHours(center.workerHours)} · {center.appointmentsCount}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
