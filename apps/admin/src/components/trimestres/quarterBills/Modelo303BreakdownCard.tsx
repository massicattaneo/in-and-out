import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatEuro } from "../quarterUtils";

export interface Modelo303BreakdownCardProps {
  vatSummary: AdminQuarterPreviewResponse["vatSummary"];
  quarterKey?: string;
  carryOverInput: string;
  isBusy: boolean;
  onCarryOverInput: (value: string) => void;
  onSaveCarryOver: () => void;
}

export function Modelo303BreakdownCard(props: Modelo303BreakdownCardProps) {
  return (
    <div class="space-y-2 rounded-xl border border-stone-200 bg-white p-3.5 text-xs">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold text-stone-900">Liquidación IVA (Modelo 303)</h3>
        <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
          {props.vatSummary.coverage.coveragePct.toFixed(0)}% verificado
        </span>
      </div>

      <div class="space-y-1">
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
          <div
            class="h-full rounded-full bg-[#56ab29] transition-all"
            style={{ width: `${Math.min(100, props.vatSummary.coverage.coveragePct)}%` }}
          />
        </div>
        <p class="text-[10px] text-stone-500">
          {props.vatSummary.coverage.verifiedCount} de{" "}
          {props.vatSummary.coverage.totalExpensesCount} gastos operativos clasificados (
          {props.vatSummary.coverage.estimatedCount} estimados al 21%)
        </p>
      </div>

      <div class="space-y-1 border-t border-stone-100 pt-2">
        <div class="flex justify-between font-medium text-stone-800">
          <span>
            IVA Repercutido (21% s/ base {formatEuro(props.vatSummary.repercutido.baseEur)})
          </span>
          <span class="tabular-nums">+{formatEuro(props.vatSummary.repercutido.vatEur)}</span>
        </div>
        <Show when={props.vatSummary.repercutido.refundsEur > 0}>
          <p class="text-[10px] text-stone-500">
            Incluye devoluciones/abonos por {formatEuro(props.vatSummary.repercutido.refundsEur)}
          </p>
        </Show>
      </div>

      <div class="space-y-1 border-t border-stone-100 pt-2">
        <div class="flex justify-between font-medium text-stone-800">
          <span>IVA Soportado (s/ base {formatEuro(props.vatSummary.soportado.totalBaseEur)})</span>
          <span class="text-[#3d7c1c] tabular-nums">
            −{formatEuro(props.vatSummary.soportado.totalVatEur)}
          </span>
        </div>
        <div class="flex justify-between text-[11px] text-stone-500">
          <span>Verificado / Reglas: {formatEuro(props.vatSummary.soportado.verifiedVatEur)}</span>
          <span>Estimado: {formatEuro(props.vatSummary.soportado.estimatedVatEur)}</span>
        </div>
      </div>

      <Show when={props.vatSummary.intraEuIsp.count > 0}>
        <div class="rounded-lg bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900">
          <span class="font-semibold">
            Intracomunitario ISP ({props.vatSummary.intraEuIsp.count}):
          </span>{" "}
          Base {formatEuro(props.vatSummary.intraEuIsp.baseEur)} · IVA autoliquidado{" "}
          {formatEuro(props.vatSummary.intraEuIsp.vatEur)} · Impacto neto 0,00 €
        </div>
      </Show>

      <div class="flex items-center justify-between gap-2 border-t border-stone-100 pt-2">
        <label for="carry-over-vat" class="text-stone-600">
          A compensar Q anterior (Cas. 78)
        </label>
        <Show
          when={props.quarterKey}
          fallback={
            <span class="font-medium text-stone-500 tabular-nums">
              {formatEuro(props.vatSummary.carryOverCreditEur)}
            </span>
          }
        >
          <div class="flex items-center gap-1">
            <input
              id="carry-over-vat"
              type="text"
              inputMode="decimal"
              value={props.carryOverInput}
              onInput={(e) => props.onCarryOverInput(e.currentTarget.value)}
              class="w-20 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-right text-xs text-stone-900 tabular-nums focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={props.isBusy}
              onClick={() => props.onSaveCarryOver()}
              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              OK
            </button>
          </div>
        </Show>
      </div>

      <div class="flex justify-between border-t border-stone-200 pt-2 text-sm font-bold text-stone-900">
        <span>
          {props.vatSummary.isCredit ? "Resultado: A compensar" : "Resultado: A ingresar"}
        </span>
        <span
          class={`tabular-nums ${props.vatSummary.isCredit ? "text-sky-700" : "text-[#3d7c1c]"}`}
        >
          {formatEuro(props.vatSummary.netVatPayableEur)}
        </span>
      </div>
    </div>
  );
}
