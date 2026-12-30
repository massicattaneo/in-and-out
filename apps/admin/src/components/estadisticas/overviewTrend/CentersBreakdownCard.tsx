import type { AdminStatisticsCenterBreakdown } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatEur, formatEurWhole, formatInt, formatPct } from "../statsFormatters";

interface CentersBreakdownCardProps {
  centers: AdminStatisticsCenterBreakdown[];
}

export function CentersBreakdownCard(props: CentersBreakdownCardProps) {
  const maxCenterRev = createMemo(() => Math.max(1, ...props.centers.map((c) => c.revenueEur)));

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-7">
      <h3 class="text-sm font-semibold text-stone-950">Rendimiento por Centro</h3>
      <p class="mt-0.5 text-xs text-stone-500">
        Ingresos, cuota sobre el total, citas y ticket medio por ubicación.
      </p>

      <div class="mt-4 space-y-3.5">
        <Show
          when={props.centers.length > 0}
          fallback={<p class="text-xs text-stone-500">Sin movimientos en este periodo.</p>}
        >
          <For each={props.centers}>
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
                    <div class="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 text-stone-600">
                      <Show when={center.appointmentsCount > 0}>
                        <span>{formatInt(center.appointmentsCount)} citas</span>
                      </Show>
                      <Show when={center.eurPerShiftHour !== null}>
                        <span>{formatEur(center.eurPerShiftHour ?? 0)}/h</span>
                      </Show>
                      <Show when={center.occupancyRatePct !== null}>
                        <span>{formatPct(center.occupancyRatePct ?? 0)} ocup.</span>
                      </Show>
                      <span>Ticket {formatEur(center.avgTicketEur)}</span>
                      <span class="font-bold text-stone-950">
                        {formatEurWhole(center.revenueEur)}
                      </span>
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
  );
}
