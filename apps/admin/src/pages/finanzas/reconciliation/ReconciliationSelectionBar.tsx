import { Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";

export interface ReconciliationSelectionBarProps {
  selectedBbvaCount: number;
  selectedInvoiceCount: number;
  selectedBbvaTotalEur: number;
  selectedInvoicesTotalEur: number;
  selectionDiffEur: number;
  busy: boolean;
  onClear: () => void;
  onLink: () => void;
}

export function ReconciliationSelectionBar(props: ReconciliationSelectionBarProps) {
  const isBalanced = () => Math.abs(props.selectionDiffEur) <= 0.5;
  const formattedDiff = () => {
    const sign = props.selectionDiffEur > 0 ? "+" : "";
    return `Diferencia: ${sign}${formatEuro(props.selectionDiffEur)}`;
  };

  return (
    <div class="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-900 bg-stone-900 px-4 py-3 text-white shadow-lg">
      <div class="flex flex-wrap items-center gap-3 text-xs">
        <span>
          <strong>{props.selectedBbvaCount}</strong> pago
          {props.selectedBbvaCount === 1 ? "" : "s"} BBVA:{" "}
          <strong class="tabular-nums">{formatEuro(props.selectedBbvaTotalEur)}</strong>
        </span>
        <span class="text-stone-400">↔</span>
        <span>
          <strong>{props.selectedInvoiceCount}</strong> factura
          {props.selectedInvoiceCount === 1 ? "" : "s"}:{" "}
          <strong class="tabular-nums">{formatEuro(props.selectedInvoicesTotalEur)}</strong>
        </span>
        <Show when={props.selectedBbvaCount > 0 && props.selectedInvoiceCount > 0}>
          <span
            class={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
              isBalanced() ? "bg-[#56ab29] text-white" : "bg-amber-400 text-stone-950"
            }`}
          >
            {isBalanced() ? "Cuadrado ✓" : formattedDiff()}
          </span>
        </Show>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          onClick={() => props.onClear()}
          class="cursor-pointer rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-white/10"
        >
          Limpiar
        </button>
        <button
          type="button"
          disabled={props.busy || props.selectedBbvaCount === 0 || props.selectedInvoiceCount === 0}
          onClick={() => props.onLink()}
          class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {props.busy ? "Vinculando..." : "Vincular selección"}
        </button>
      </div>
    </div>
  );
}
