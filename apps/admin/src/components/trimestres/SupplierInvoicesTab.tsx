import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { createSupplierInvoicesState } from "./supplierInvoices/createSupplierInvoicesState";
import { SupplierInvoiceList } from "./supplierInvoices/SupplierInvoiceList";
import { SupplierInvoiceReviewPanel } from "./supplierInvoices/SupplierInvoiceReviewPanel";
import { SupplierInvoicesFilterBar } from "./supplierInvoices/SupplierInvoicesFilterBar";
import { SupplierInvoicesHeader } from "./supplierInvoices/SupplierInvoicesHeader";

export interface SupplierInvoicesTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  fromMs: number;
  toMs: number;
  quarterKey?: string;
  periodLabel: string;
  refreshNonce: number;
  fullWidth?: boolean;
  onInvoicesChanged: () => void;
}

export function SupplierInvoicesTab(props: SupplierInvoicesTabProps) {
  const state = createSupplierInvoicesState(props);

  return (
    <div class="space-y-4">
      <SupplierInvoicesHeader
        syncStatus={state.syncStatus()}
        syncSummary={state.syncSummary()}
        batchAiProgress={state.batchAiProgress()}
        uploadProgress={state.uploadProgress()}
        error={state.error()}
        syncing={state.syncing()}
        uploading={state.uploading()}
        exportingZip={state.exportingZip()}
        extractingAiId={state.extractingAiId()}
        pendingWithPdfCount={state.pendingWithPdf().length}
        onSyncEmails={() => void state.syncEmails()}
        onBatchExtractAi={() => void state.batchExtractPendingWithAi()}
        onStopBatchAi={state.stopBatchAi}
        onUploadFiles={(files) => void state.uploadFiles(files)}
        onExportGestoriaZip={() => void state.exportGestoriaZip()}
      />

      <SupplierInvoicesFilterBar
        counts={state.counts()}
        filterTab={state.filterTab()}
        mailboxFilter={state.mailboxFilter()}
        onSelectFilterTab={state.setFilterTab}
        onSelectMailbox={state.setMailboxFilter}
      />

      <div class={props.fullWidth ? "grid grid-cols-1 gap-5 lg:grid-cols-12" : "space-y-4"}>
        <SupplierInvoiceList
          loading={state.loading()}
          items={state.filteredItems()}
          selectedId={state.selectedId()}
          fullWidth={props.fullWidth}
          onSelectId={state.setSelectedId}
        />

        <div class={props.fullWidth ? "lg:col-span-7" : ""}>
          <Show
            when={state.selectedInvoice()}
            fallback={
              <Show when={props.fullWidth}>
                <div class="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/60 p-8 text-center">
                  <p class="text-sm font-semibold text-stone-700">
                    Selecciona una factura para revisarla
                  </p>
                  <p class="mt-1 max-w-sm text-xs text-stone-500">
                    Aquí verás la vista previa del PDF, los importes fiscales extraídos y las
                    coincidencias automáticas con tus gastos BBVA.
                  </p>
                </div>
              </Show>
            }
          >
            {(inv) => (
              <SupplierInvoiceReviewPanel
                invoice={inv()}
                form={state.reviewForm}
                fullWidth={props.fullWidth}
                savingId={state.savingId()}
                extractingAiId={state.extractingAiId()}
                aiAvailable={state.syncStatus()?.aiAvailable !== false}
                onClose={() => state.setSelectedId(null)}
                onAttachFile={(file, invoiceId) => void state.uploadFile(file, invoiceId)}
                onLinkBbva={(invoiceId, bbvaId) => void state.linkBbva(invoiceId, bbvaId)}
                onDiscardAndAdvance={() => void state.discardAndAdvance()}
                onSave={() => void state.saveInvoice()}
                onExtractWithAi={(invoiceId) => void state.extractWithAi(invoiceId)}
                onConfirmAndAdvance={() => void state.confirmAndAdvance()}
              />
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
