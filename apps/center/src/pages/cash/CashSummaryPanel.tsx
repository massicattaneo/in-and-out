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
        <div class="rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
          <h2 class="text-sm font-semibold text-[#56ab29]">ONLINE:</h2>
          <div class="mt-1 pl-2 text-xs text-stone-800">
            <span class="font-medium text-stone-600 uppercase">SABADELL: </span>
            <span class="font-semibold tabular-nums">
              {formatCurrencyEur(props.summary.sabadell)}
            </span>
          </div>
        </div>
      }
    >
      <div class="rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
        <h2 class="text-sm font-semibold text-[#56ab29]">{props.summary.label}:</h2>
        <div class="mt-1.5 space-y-0.5 pl-1 text-xs text-stone-800">
          <div>
            <span class="font-medium text-stone-600 uppercase">TARJETA: </span>
            <span class="font-semibold tabular-nums">{formatCurrencyEur(props.summary.card)}</span>
          </div>
          <div>
            <span class="font-medium text-stone-600 uppercase">GASTOS: </span>
            <span class="font-semibold tabular-nums">{formatCurrencyEur(props.summary.debit)}</span>
          </div>
          <div>
            <span class="font-medium text-stone-600 uppercase">DEPOSITOS: </span>
            <span class="font-semibold tabular-nums">
              {formatCurrencyEur(props.summary.deposit)}
            </span>
          </div>
        </div>

        <div class="mt-2 flex items-end gap-2 rounded-lg bg-stone-200/75 px-2.5 py-1.5">
          <span class="pb-0.5 text-xs font-medium text-stone-700 uppercase">EFECTIVO:</span>
          <table class="w-full table-fixed text-right tabular-nums">
            <thead>
              <tr class="text-[10px] font-medium text-stone-500 uppercase">
                <th>HOY</th>
                <th>ANTERIOR</th>
                <th>TOTAL</th>
              </tr>
            </thead>
            <tbody>
              <tr class="text-xs font-semibold text-stone-900">
                <td>{formatCurrencyEur(props.summary.cash)}</td>
                <td>{formatCurrencyEur(props.summary.actualCashBeforeToday)}</td>
                <td>{formatCurrencyEur(props.summary.totalDrawerCash)}</td>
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

      <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-3 shadow-xs">
        <div class="text-xl font-semibold tracking-tight text-[#56ab29] tabular-nums">
          ENTRADAS: {formatCurrencyEur(props.totalEntradas)}
        </div>
      </div>
    </aside>
  );
}
