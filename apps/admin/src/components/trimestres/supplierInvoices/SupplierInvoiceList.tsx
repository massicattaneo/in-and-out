import type { SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDateEs, formatEur, MAILBOX_LABELS } from "./invoiceFormatting";

export interface SupplierInvoiceListProps {
  loading: boolean;
  items: SupplierInvoice[];
  selectedId: string | null;
  fullWidth?: boolean;
  onSelectId: (id: string | null) => void;
}

export function SupplierInvoiceList(props: SupplierInvoiceListProps) {
  return (
    <div class={props.fullWidth ? "lg:col-span-5" : ""}>
      <Show
        when={!props.loading}
        fallback={<p class="py-6 text-center text-xs text-stone-400">Cargando facturas...</p>}
      >
        <Show
          when={props.items.length > 0}
          fallback={
            <div class="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-xs text-stone-500">
              No hay facturas en esta vista para el periodo seleccionado. Pulsa{" "}
              <strong>Sincronizar correos</strong> o sube una factura manualmente.
            </div>
          }
        >
          <div
            class={`space-y-1.5 overflow-y-auto pr-1 ${
              props.fullWidth ? "max-h-[680px]" : "max-h-72"
            }`}
          >
            <For each={props.items}>
              {(inv) => {
                const isSelected = () => props.selectedId === inv.id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectId(isSelected() ? null : inv.id)}
                    class={`w-full cursor-pointer rounded-xl border p-2.5 text-left transition ${
                      isSelected()
                        ? "border-[#56ab29] bg-[#56ab29]/5 ring-1 ring-[#56ab29]"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span class="truncate text-xs font-semibold text-stone-900">
                            {inv.supplierName || inv.fromName || inv.subject || "Sin emisor"}
                          </span>
                          <span class="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                            {MAILBOX_LABELS[inv.mailbox]}
                          </span>
                          <Show when={inv.linkedBbvaIds.length > 0}>
                            <span class="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              {inv.linkedBbvaIds.length > 1
                                ? `${inv.linkedBbvaIds.length} BBVA ✓`
                                : "BBVA ✓"}
                            </span>
                          </Show>
                          <Show when={inv.vatLines.length > 1}>
                            <span class="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                              {inv.vatLines.map((l) => `${l.rate}%`).join("+")}
                            </span>
                          </Show>
                          <Show when={inv.status === "missing_attachment"}>
                            <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Falta PDF
                            </span>
                          </Show>
                        </div>
                        <p class="mt-0.5 truncate text-[11px] text-stone-500">
                          {formatDateEs(inv.invoiceDateMs ?? inv.emailDateMs)}
                          {inv.invoiceNumber ? ` · Nº ${inv.invoiceNumber}` : ""}
                          {inv.supplierNif ? ` · ${inv.supplierNif}` : ""}
                        </p>
                      </div>
                      <div class="shrink-0 text-right">
                        <p class="text-xs font-bold text-stone-900">{formatEur(inv.totalEur)}</p>
                        <p class="text-[10px] text-stone-500">IVA {formatEur(inv.vatEur)}</p>
                      </div>
                    </div>
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
