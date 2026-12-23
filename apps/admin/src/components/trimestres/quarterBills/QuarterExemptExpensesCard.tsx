import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatEuro } from "../quarterUtils";

export interface QuarterExemptExpensesCardProps {
  expensesByType: AdminQuarterPreviewResponse["expensesByType"];
  vatSummary: AdminQuarterPreviewResponse["vatSummary"];
}

export function QuarterExemptExpensesCard(props: QuarterExemptExpensesCardProps) {
  return (
    <>
      <Show when={Math.abs(props.vatSummary.reconciliationCheck.diffEur) > 10}>
        <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
          <span class="font-semibold">Control TPV/Online vs BBVA:</span> Tarjetas caja{" "}
          {formatEuro(props.vatSummary.reconciliationCheck.cashCardEur)} vs ingresos TPV/Stripe BBVA{" "}
          {formatEuro(props.vatSummary.reconciliationCheck.bbvaPosAndStripeEur)} (dif.{" "}
          {formatEuro(props.vatSummary.reconciliationCheck.diffEur)}).
        </div>
      </Show>

      <div class="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50/50 p-3 text-xs">
        <p class="text-[11px] font-semibold text-stone-500">Otros conceptos (exentos de IVA)</p>
        <div class="flex justify-between">
          <span class="text-stone-600">Seguridad Social (0% IVA)</span>
          <span class="font-medium text-stone-800 tabular-nums">
            {formatEuro(props.expensesByType.socialSecurityEur)}
          </span>
        </div>
        <div class="flex justify-between">
          <span class="text-stone-600">Salarios / Nóminas (0% IVA)</span>
          <span class="font-medium text-stone-800 tabular-nums">
            {formatEuro(props.expensesByType.salariesEur)}
          </span>
        </div>
        <div class="flex justify-between">
          <span class="text-stone-600">Tributos e Impuestos (0% IVA)</span>
          <span class="font-medium text-stone-800 tabular-nums">
            {formatEuro(props.expensesByType.taxesEur)}
          </span>
        </div>
        <Show
          when={
            props.vatSummary.withholdingsInfo.rentIrpf115Eur > 0 ||
            props.vatSummary.withholdingsInfo.professionalIrpf111Eur > 0
          }
        >
          <div class="my-1.5 border-t border-stone-200" />
          <Show when={props.vatSummary.withholdingsInfo.rentIrpf115Eur > 0}>
            <div class="flex justify-between text-violet-800">
              <span>Retención IRPF Alquileres (Mod. 115)</span>
              <span class="font-semibold tabular-nums">
                {formatEuro(props.vatSummary.withholdingsInfo.rentIrpf115Eur)}
              </span>
            </div>
          </Show>
          <Show when={props.vatSummary.withholdingsInfo.professionalIrpf111Eur > 0}>
            <div class="flex justify-between text-purple-800">
              <span>Retención IRPF Profesionales (Mod. 111)</span>
              <span class="font-semibold tabular-nums">
                {formatEuro(props.vatSummary.withholdingsInfo.professionalIrpf111Eur)}
              </span>
            </div>
          </Show>
        </Show>
      </div>
    </>
  );
}
