import type { SupplierInvoiceMailbox } from "@in-and-out/domain";
import { For } from "solid-js";
import type { InvoiceCounts, InvoiceFilterTab } from "./invoiceFormatting";

export interface SupplierInvoicesFilterBarProps {
  counts: InvoiceCounts;
  filterTab: InvoiceFilterTab;
  mailboxFilter: SupplierInvoiceMailbox | "all";
  onSelectFilterTab: (tab: InvoiceFilterTab) => void;
  onSelectMailbox: (mailbox: SupplierInvoiceMailbox | "all") => void;
}

export function SupplierInvoicesFilterBar(props: SupplierInvoicesFilterBarProps) {
  const pills = () =>
    [
      { id: "pending_review", label: "Pendientes", count: props.counts.pendingReview },
      { id: "confirmed", label: "Confirmadas", count: props.counts.confirmed },
      { id: "unlinked", label: "Sin vincular", count: props.counts.unlinked },
      {
        id: "missing_attachment",
        label: "Falta adjunto",
        count: props.counts.missingAttachment,
      },
      { id: "all", label: "Todas", count: props.counts.all },
      { id: "discarded", label: "Descartadas", count: props.counts.discarded },
    ] as const;

  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-1">
        <For each={pills()}>
          {(pill) => (
            <button
              type="button"
              onClick={() => props.onSelectFilterTab(pill.id)}
              class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                props.filterTab === pill.id
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {pill.label} ({pill.count})
            </button>
          )}
        </For>
      </div>

      <select
        aria-label="Filtrar por casilla"
        value={props.mailboxFilter}
        onChange={(e) =>
          props.onSelectMailbox(e.currentTarget.value as SupplierInvoiceMailbox | "all")
        }
        class="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700"
      >
        <option value="all">Todas las casillas</option>
        <option value="facturas">facturas@</option>
        <option value="info">info@</option>
        <option value="manual">Manual</option>
      </select>
    </div>
  );
}
