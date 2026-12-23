import type { SupplierInvoice } from "@in-and-out/domain";
import { Show } from "solid-js";
import type { InvoiceReviewForm } from "./createInvoiceReviewForm";
import { InvoiceBbvaMatchSection } from "./InvoiceBbvaMatchSection";
import { InvoiceFiscalFields } from "./InvoiceFiscalFields";
import { InvoicePdfPreview } from "./InvoicePdfPreview";
import { InvoiceVatLinesEditor } from "./InvoiceVatLinesEditor";

export interface SupplierInvoiceReviewPanelProps {
  invoice: SupplierInvoice;
  form: InvoiceReviewForm;
  fullWidth?: boolean;
  savingId: string | null;
  extractingAiId: string | null;
  aiAvailable: boolean;
  onClose: () => void;
  onAttachFile: (file: File, invoiceId: string) => void;
  onLinkBbva: (invoiceId: string, bbvaId: string | null) => void;
  onDiscardAndAdvance: () => void;
  onSave: () => void;
  onExtractWithAi: (invoiceId: string) => void;
  onConfirmAndAdvance: () => void;
}

export function SupplierInvoiceReviewPanel(props: SupplierInvoiceReviewPanelProps) {
  return (
    <div class="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="truncate text-xs font-bold text-stone-900">
            Revisión:{" "}
            {props.invoice.supplierName ||
              props.invoice.fromName ||
              props.invoice.fileName ||
              "Factura"}
          </p>
          <p class="truncate text-[11px] text-stone-500">
            {props.invoice.fromEmail || "Subida manual"} · {props.invoice.subject}
          </p>
        </div>
        <button
          type="button"
          onClick={() => props.onClose()}
          class="cursor-pointer rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-200"
        >
          Cerrar
        </button>
      </div>

      <InvoicePdfPreview
        invoice={props.invoice}
        loadingPdf={props.form.loadingPdf()}
        pdfBlobUrl={props.form.pdfBlobUrl()}
        fullWidth={props.fullWidth}
        onAttachFile={props.onAttachFile}
      />

      <InvoiceFiscalFields form={props.form} />

      <InvoiceVatLinesEditor
        lines={props.form.vatLines()}
        onAddLine={props.form.addVatLine}
        onChangeRate={props.form.updateVatLineRate}
        onChangeBase={props.form.updateVatLineBase}
        onChangeVat={props.form.updateVatLineVat}
        onRemoveLine={props.form.removeVatLine}
      />

      <InvoiceBbvaMatchSection
        invoice={props.invoice}
        savingDisabled={Boolean(props.savingId)}
        onLinkBbva={props.onLinkBbva}
      />

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={Boolean(props.savingId)}
          onClick={() => props.onDiscardAndAdvance()}
          class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
        >
          Descartar y siguiente
        </button>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={Boolean(props.savingId)}
            onClick={() => props.onSave()}
            class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            Guardar
          </button>
          <Show when={props.invoice.fileId}>
            <button
              type="button"
              disabled={Boolean(props.extractingAiId) || !props.aiAvailable}
              title={
                !props.aiAvailable
                  ? "Configura Ollama (ej. glm-ocr) o GEMINI_API_KEY en el servidor para activar la lectura OCR/IA"
                  : "Extraer proveedor, fechas, importes y desglose IVA con OCR/IA"
              }
              onClick={() => props.onExtractWithAi(props.invoice.id)}
              class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {props.extractingAiId === props.invoice.id ? "Leyendo con IA..." : "Leer con IA"}
            </button>
          </Show>
          <button
            type="button"
            disabled={Boolean(props.savingId)}
            onClick={() => props.onConfirmAndAdvance()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#499322]"
          >
            Confirmar y siguiente
          </button>
        </div>
      </div>
    </div>
  );
}
