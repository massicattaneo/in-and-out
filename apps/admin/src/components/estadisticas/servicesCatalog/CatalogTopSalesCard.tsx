import type { AdminStatisticsCatalogSaleRow } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEurWhole, formatInt } from "../statsFormatters";

interface CatalogTopSalesCardProps {
  title: string;
  subtitle: string;
  emptyMessage: string;
  items: AdminStatisticsCatalogSaleRow[];
  badgeTone: "neutral" | "brand";
}

export function CatalogTopSalesCard(props: CatalogTopSalesCardProps) {
  const badgeToneClass = () =>
    props.badgeTone === "brand" ? "bg-[#d3edc4] text-[#2d5717]" : "bg-stone-200/80 text-stone-700";

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <h3 class="text-sm font-semibold text-stone-950">{props.title}</h3>
      <p class="mt-0.5 text-xs text-stone-500">{props.subtitle}</p>

      <div class="mt-4 space-y-2">
        <Show
          when={props.items.length > 0}
          fallback={<p class="py-6 text-center text-xs text-stone-500">{props.emptyMessage}</p>}
        >
          <For each={props.items}>
            {(item, i) => (
              <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/60 px-3 py-2 text-xs">
                <div class="flex min-w-0 items-center gap-2.5">
                  <span
                    class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${badgeToneClass()}`}
                  >
                    {i() + 1}
                  </span>
                  <div class="min-w-0">
                    <div class="truncate font-semibold text-stone-900">{item.title}</div>
                    <div class="text-[11px] text-stone-500">{item.category}</div>
                  </div>
                </div>
                <div class="shrink-0 text-right">
                  <div class="font-bold text-stone-950">
                    {formatEurWhole(item.estimatedRevenueEur)}
                  </div>
                  <div class="text-[11px] text-stone-500">{formatInt(item.count)} uds.</div>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}
