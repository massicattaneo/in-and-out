import type { SupplierInvoice } from "@in-and-out/domain";
import { Show } from "solid-js";

export interface InvoicePdfPreviewProps {
  invoice: SupplierInvoice;
  loadingPdf: boolean;
  pdfBlobUrl: string | null;
  fullWidth?: boolean;
  onAttachFile: (file: File, invoiceId: string) => void;
}

export function InvoicePdfPreview(props: InvoicePdfPreviewProps) {
  return (
    <Show
      when={props.invoice.fileId}
      fallback={
        <div class="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          <span>Este correo no contenía un PDF adjunto.</span>
          <label class="cursor-pointer rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700">
            Adjuntar PDF
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png"
              class="hidden"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) props.onAttachFile(f, props.invoice.id);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      }
    >
      <div class="space-y-1.5">
        <Show
          when={!props.loadingPdf && props.pdfBlobUrl}
          fallback={
            <div class="flex h-40 items-center justify-center rounded-lg border border-stone-200 bg-white text-xs text-stone-400">
              Cargando vista previa PDF...
            </div>
          }
        >
          {(url) => (
            <iframe
              title={`Vista previa ${props.invoice.fileName ?? "factura"}`}
              src={url()}
              class={`w-full rounded-lg border border-stone-200 bg-white ${
                props.fullWidth ? "h-[420px]" : "h-60"
              }`}
            />
          )}
        </Show>
        <Show when={props.pdfBlobUrl}>
          {(url) => (
            <div class="flex justify-end">
              <a
                href={url()}
                target="_blank"
                rel="noreferrer"
                class="text-[11px] font-semibold text-[#3d7c1c] hover:underline"
              >
                Abrir PDF en nueva pestaña ↗
              </a>
            </div>
          )}
        </Show>
      </div>
    </Show>
  );
}
