import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { For } from "solid-js";
import { formatEuro } from "../quarterUtils";

export interface QuarterCentersBreakdownTableProps {
  centersBreakdown: AdminQuarterPreviewResponse["centersBreakdown"];
  totals: AdminQuarterPreviewResponse["totals"];
}

export function QuarterCentersBreakdownTable(props: QuarterCentersBreakdownTableProps) {
  return (
    <div class="overflow-hidden rounded-xl border border-stone-200">
      <table class="w-full text-left text-xs">
        <thead class="bg-stone-50 text-[11px] font-semibold text-stone-500">
          <tr>
            <th class="px-3 py-2">Centro</th>
            <th class="px-2 py-2 text-right">Tarjetas</th>
            <th class="px-2 py-2 text-right">Efectivo</th>
            <th class="px-3 py-2 text-right">Clientes</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <For each={props.centersBreakdown}>
            {(row) => (
              <tr>
                <td class="px-3 py-2 font-medium text-stone-800">{row.label}</td>
                <td class="px-2 py-2 text-right text-stone-600 tabular-nums">
                  {formatEuro(row.cardEur)}
                </td>
                <td class="px-2 py-2 text-right text-stone-600 tabular-nums">
                  {formatEuro(row.cashEur)}
                </td>
                <td class="px-3 py-2 text-right text-stone-600 tabular-nums">
                  {row.newClientsCount}
                </td>
              </tr>
            )}
          </For>
        </tbody>
        <tfoot class="border-t border-stone-200 bg-stone-50 font-semibold text-stone-900">
          <tr>
            <td class="px-3 py-2">Totales</td>
            <td class="px-2 py-2 text-right tabular-nums">{formatEuro(props.totals.cardEur)}</td>
            <td class="px-2 py-2 text-right tabular-nums">{formatEuro(props.totals.cashEur)}</td>
            <td class="px-3 py-2 text-right tabular-nums">{props.totals.newClientsCount}</td>
          </tr>
          <tr class="border-t border-stone-200 bg-white">
            <td class="px-3 py-2 text-stone-600" colSpan={2}>
              Entradas totales (IVA incl.)
            </td>
            <td class="px-3 py-2 text-right text-stone-900 tabular-nums" colSpan={2}>
              {formatEuro(props.totals.inputsEur)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
