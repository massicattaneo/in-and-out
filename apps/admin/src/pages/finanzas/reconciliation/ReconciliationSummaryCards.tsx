import type { AdminReconciliationOverviewResponse } from "@in-and-out/domain";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import type { BbvaMatchFilter, InvoiceLinkFilter } from "./reconciliationPresentation";

export interface ReconciliationSummaryCardsProps {
  summary: AdminReconciliationOverviewResponse["summary"];
  bbvaFilter: BbvaMatchFilter;
  onSelectBbvaFilter: (filter: BbvaMatchFilter) => void;
  onSelectInvoiceFilter: (filter: InvoiceLinkFilter) => void;
}

export function ReconciliationSummaryCards(props: ReconciliationSummaryCardsProps) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        onClick={() => props.onSelectBbvaFilter("unmatched")}
        class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
          props.bbvaFilter === "unmatched"
            ? "border-rose-400 bg-rose-50 ring-1 ring-rose-300"
            : "border-stone-200 bg-white hover:border-rose-200"
        }`}
      >
        <p class="text-[11px] font-semibold tracking-wide text-rose-700 uppercase">
          Salidas sin factura
        </p>
        <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
          {props.summary.unmatchedCount}
        </p>
        <p class="mt-0.5 text-xs font-medium text-rose-700 tabular-nums">
          {formatEuro(props.summary.unmatchedTotalEur)} sin justificante
        </p>
      </button>

      <button
        type="button"
        onClick={() => props.onSelectBbvaFilter("partial")}
        class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
          props.bbvaFilter === "partial"
            ? "border-amber-400 bg-amber-50 ring-1 ring-amber-300"
            : "border-stone-200 bg-white hover:border-amber-200"
        }`}
      >
        <p class="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
          Cruce parcial
        </p>
        <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
          {props.summary.partialCount}
        </p>
        <p class="mt-0.5 text-xs font-medium text-amber-700 tabular-nums">
          Faltan {formatEuro(props.summary.partialMissingTotalEur)} por cubrir
        </p>
      </button>

      <button
        type="button"
        onClick={() => props.onSelectBbvaFilter("matched")}
        class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
          props.bbvaFilter === "matched"
            ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-300"
            : "border-stone-200 bg-white hover:border-emerald-200"
        }`}
      >
        <p class="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">
          Cobertura de gastos
        </p>
        <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
          {props.summary.coveragePct.toFixed(0)}%
        </p>
        <p class="mt-0.5 text-xs text-stone-500">
          {props.summary.matchedCount} de {props.summary.totalOperationalExpenses} gastos cuadrados
        </p>
      </button>

      <button
        type="button"
        onClick={() => props.onSelectInvoiceFilter("unlinked")}
        class="cursor-pointer rounded-2xl border border-stone-200 bg-white p-4 text-left transition hover:border-indigo-200"
      >
        <p class="text-[11px] font-semibold tracking-wide text-indigo-700 uppercase">
          Facturas sin pago BBVA
        </p>
        <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
          {props.summary.unlinkedInvoicesCount}
        </p>
        <p class="mt-0.5 text-xs font-medium text-indigo-700 tabular-nums">
          {formatEuro(props.summary.unlinkedInvoicesTotalEur)} en este periodo
        </p>
      </button>
    </div>
  );
}
