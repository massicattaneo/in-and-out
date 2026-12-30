import {
  estimateRecoverableVatFromGross,
  type AdminReconciliationSummary,
} from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import type { BbvaMatchFilter, InvoiceLinkFilter } from "./reconciliationPresentation";

export interface ReconciliationProgressStripProps {
  summary: AdminReconciliationSummary;
  onSelectBbvaFilter: (filter: BbvaMatchFilter) => void;
  onSelectInvoiceFilter: (filter: InvoiceLinkFilter) => void;
}

export function ReconciliationProgressStrip(props: ReconciliationProgressStripProps) {
  const matchedCount = () => props.summary.matchedCount;
  const pendingCount = () => props.summary.unmatchedCount + props.summary.partialCount;
  const pendingEur = () =>
    props.summary.unmatchedTotalEur + props.summary.partialMissingTotalEur;
  const recoverableVatEur = () => estimateRecoverableVatFromGross(pendingEur(), 21);
  const pct = () => Math.max(0, Math.min(100, Math.round(props.summary.coveragePct)));

  return (
    <section class="shrink-0 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="text-sm font-bold text-stone-900 tabular-nums">
            {matchedCount()} de {props.summary.totalOperationalExpenses} gastos conciliados
          </span>
          <span
            class={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
              pct() >= 90
                ? "bg-emerald-100 text-emerald-800"
                : pct() >= 60
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-700"
            }`}
          >
            {pct()}%
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => props.onSelectBbvaFilter("pending")}
            class="cursor-pointer font-semibold text-rose-700 hover:underline tabular-nums"
          >
            {pendingCount()} {pendingCount() === 1 ? "pendiente" : "pendientes"} (
            {formatEuro(pendingEur())})
          </button>
          <Show when={recoverableVatEur() > 0}>
            <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200 tabular-nums">
              ~{formatEuro(recoverableVatEur())} IVA recuperable (21%)
            </span>
          </Show>
          <span class="text-stone-300">·</span>
          <button
            type="button"
            onClick={() => props.onSelectInvoiceFilter("unlinked")}
            class="cursor-pointer font-semibold text-stone-700 hover:underline tabular-nums"
          >
            {props.summary.unlinkedInvoicesCount} facturas sin vincular
          </button>
        </div>
      </div>

      <div class="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-100">
        <div
          class="h-full rounded-full bg-[#56ab29] transition-all duration-300"
          style={{ width: `${pct()}%` }}
        />
      </div>
    </section>
  );
}
