import type { AdminUpdateSupplierInvoiceInput, SupplierInvoice } from "@in-and-out/domain";
import { Show } from "solid-js";
import { createInvoiceReviewForm } from "../../../components/trimestres/supplierInvoices/createInvoiceReviewForm";
import { buildUpdateInvoiceInput } from "../../../components/trimestres/supplierInvoices/invoiceFormatting";
import { InvoiceFiscalFields } from "../../../components/trimestres/supplierInvoices/InvoiceFiscalFields";
import { InvoicePdfPreview } from "../../../components/trimestres/supplierInvoices/InvoicePdfPreview";
import { InvoiceVatLinesEditor } from "../../../components/trimestres/supplierInvoices/InvoiceVatLinesEditor";

export interface InvoiceDetailDrawerProps {
  invoice: SupplierInvoice | null;
  apiBaseUrl: string;
  saving: boolean;
  extractingId: string | null;
  onClose: () => void;
  onSave: (payload: AdminUpdateSupplierInvoiceInput) => Promise<boolean>;
  onExtractWithAi: (invoiceId: string) => void;
  onAttachFile: (file: File, invoiceId: string) => void;
}

export function InvoiceDetailDrawer(props: InvoiceDetailDrawerProps) {
  const form = createInvoiceReviewForm({
    apiBaseUrl: () => props.apiBaseUrl,
    selectedInvoice: () => props.invoice,
  });

  const handleSave = async (status?: "confirmed" | "discarded") => {
    const inv = props.invoice;
    if (!inv) return;
    const payload = buildUpdateInvoiceInput({
      invoice: inv,
      form: form.readSnapshot(),
      statusOverride: status,
    });
    const ok = await props.onSave(payload);
    if (ok && status === "discarded") props.onClose();
  };

  return (
    <Show when={props.invoice}>
      {(inv) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de factura"
          class="fixed inset-0 z-50 flex justify-end bg-stone-950/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onClose();
          }}
        >
          <div class="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div class="flex items-center justify-between gap-2 border-b border-stone-200 px-5 py-3.5">
              <div class="min-w-0">
                <h2 class="truncate text-sm font-bold text-stone-950">
                  {inv().supplierName || inv().fromName || inv().fileName || "Factura"}
                </h2>
                <p class="truncate text-[11px] text-stone-500">
                  {inv().fromEmail || "Subida manual"}
                  {inv().fileName ? ` · ${inv().fileName}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                Cerrar
              </button>
            </div>

            <div class="flex-1 space-y-4 overflow-y-auto p-5">
              <InvoicePdfPreview
                invoice={inv()}
                loadingPdf={form.loadingPdf()}
                pdfBlobUrl={form.pdfBlobUrl()}
                fullWidth
                onAttachFile={(file, id) => props.onAttachFile(file, id)}
              />

              <InvoiceFiscalFields form={form} />

              <InvoiceVatLinesEditor
                lines={form.vatLines()}
                onAddLine={form.addVatLine}
                onChangeRate={form.updateVatLineRate}
                onChangeBase={form.updateVatLineBase}
                onChangeVat={form.updateVatLineVat}
                onRemoveLine={form.removeVatLine}
              />
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">
              <button
                type="button"
                disabled={props.saving}
                onClick={() => void handleSave("discarded")}
                class="cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                Descartar factura
              </button>

              <div class="flex items-center gap-2">
                <Show when={inv().fileId}>
                  <button
                    type="button"
                    disabled={Boolean(props.extractingId)}
                    onClick={() => props.onExtractWithAi(inv().id)}
                    class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {props.extractingId === inv().id ? "Leyendo con IA..." : "Re-extraer con IA"}
                  </button>
                </Show>
                <button
                  type="button"
                  disabled={props.saving}
                  onClick={() => void handleSave("confirmed")}
                  class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#499322] disabled:opacity-50"
                >
                  {props.saving ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
