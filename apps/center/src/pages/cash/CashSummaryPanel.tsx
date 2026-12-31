import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCashCenterSummary, DesktopCatalogFinderItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";
import { CashQuickSaleFinder } from "./CashQuickSaleFinder";

export interface CashSummaryPanelProps {
  isSingleEditableCenter: boolean;
  desktopClient: DesktopApiClient;
  summaries: readonly DesktopCashCenterSummary[];
  totalEntradas: number;
  onQuickSaleSelect: (item: DesktopCatalogFinderItem) => void;
}

interface CashCenterSummaryCardProps {
  summary: DesktopCashCenterSummary;
}

function CashCenterSummaryCard(props: CashCenterSummaryCardProps) {
  return (
    <Show
      when={!props.summary.isOnline}
      fallback={
        <div class="rounded-xl border border-stone-200/80 border-l-4 border-l-sky-400 bg-white p-3.5 shadow-xs">
          <h2 class="text-xs font-bold tracking-wider text-sky-700 uppercase">ONLINE:</h2>
          <div class="mt-1.5 flex items-center justify-between text-xs text-stone-800">
            <span class="font-medium text-stone-500 uppercase">SABADELL: </span>
            <span class="font-bold text-stone-900 tabular-nums">
              {formatCurrencyEur(props.summary.sabadell)}
            </span>
          </div>
        </div>
      }
    >
      <div class="rounded-xl border border-stone-200/80 bg-white p-3.5 shadow-xs">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-[#3d7c1c]">{props.summary.label}:</h2>
          <span
            class="h-2.5 w-2.5 rounded-full border border-black/15"
            style={{ "background-color": props.summary.color }}
            aria-hidden="true"
          />
        </div>

        <div class="mt-2 divide-y divide-stone-100 text-xs text-stone-800">
          <div class="flex items-center justify-between py-1">
            <span class="font-medium text-stone-500 uppercase">TARJETA: </span>
            <span class="font-semibold text-stone-900 tabular-nums">
              {formatCurrencyEur(props.summary.card)}
            </span>
          </div>
          <div class="flex items-center justify-between py-1">
            <span class="font-medium text-stone-500 uppercase">GASTOS: </span>
            <span
              class={`font-semibold tabular-nums ${props.summary.debit > 0 ? "text-rose-700" : "text-stone-900"}`}
            >
              {formatCurrencyEur(props.summary.debit)}
            </span>
          </div>
          <div class="flex items-center justify-between py-1">
            <span class="font-medium text-stone-500 uppercase">DEPOSITOS: </span>
            <span
              class={`font-semibold tabular-nums ${props.summary.deposit > 0 ? "text-rose-700" : "text-stone-900"}`}
            >
              {formatCurrencyEur(props.summary.deposit)}
            </span>
          </div>
        </div>

        <div class="mt-2.5 rounded-lg border border-stone-200/80 bg-stone-50 px-2.5 py-2">
          <div class="mb-1 text-[10px] font-bold tracking-wider text-stone-500 uppercase">
            EFECTIVO:
          </div>
          <table class="w-full table-fixed text-right tabular-nums">
            <thead>
              <tr class="text-[9.5px] font-semibold tracking-wide text-stone-400 uppercase">
                <th class="text-left">HOY</th>
                <th>ANTERIOR</th>
                <th>TOTAL</th>
              </tr>
            </thead>
            <tbody>
              <tr class="text-[13px] font-bold text-stone-900">
                <td class="pt-0.5 text-left">{formatCurrencyEur(props.summary.cash)}</td>
                <td class="pt-0.5 text-stone-600">
                  {formatCurrencyEur(props.summary.actualCashBeforeToday)}
                </td>
                <td class="pt-0.5 text-[#36671b]">
                  {formatCurrencyEur(props.summary.totalDrawerCash)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Show>
  );
}

export function CashSummaryPanel(props: CashSummaryPanelProps) {
  return (
    <aside
      aria-label="Resumen de caja"
      class="flex shrink-0 flex-col gap-2.5 overflow-y-auto lg:w-[296px] xl:w-[320px]"
    >
      <CashQuickSaleFinder
        visible={props.isSingleEditableCenter}
        desktopClient={props.desktopClient}
        onSelectItem={props.onQuickSaleSelect}
      />

      <For each={props.summaries}>{(summary) => <CashCenterSummaryCard summary={summary} />}</For>

      <div class="rounded-xl border border-[#56ab29]/30 bg-[#f6fbf2] px-3.5 py-3 shadow-xs">
        <div class="text-xl font-bold tracking-tight text-[#3d7c1c] tabular-nums">
          ENTRADAS: {formatCurrencyEur(props.totalEntradas)}
        </div>
      </div>
    </aside>
  );
}
