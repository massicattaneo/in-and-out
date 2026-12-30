import type { AdminApiClient } from "@in-and-out/api-client";
import { createSignal, Show } from "solid-js";
import { BbvaUploadTab } from "../../components/trimestres/BbvaUploadTab";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { BbvaOutflowsPanel } from "./reconciliation/BbvaOutflowsPanel";
import { createReconciliationState } from "./reconciliation/createReconciliationState";
import { InvoiceDetailDrawer } from "./reconciliation/InvoiceDetailDrawer";
import { ReconciliationHeaderActions } from "./reconciliation/ReconciliationHeaderActions";
import { ReconciliationProgressStrip } from "./reconciliation/ReconciliationProgressStrip";
import { ReconciliationSelectionBar } from "./reconciliation/ReconciliationSelectionBar";
import { ReconciliationSuggestionsSection } from "./reconciliation/ReconciliationSuggestionsSection";
import { SupplierAuditModal } from "./reconciliation/SupplierAuditModal";
import { SupplierInvoicesPanel } from "./reconciliation/SupplierInvoicesPanel";
import {
  InvoiceRequestModal,
  type InvoiceRequestModalTarget,
} from "./suppliers/InvoiceRequestModal";

export interface FinanceReconciliationPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

function ReconciliationStatusBanners(props: { error: string | null; notice: string | null }) {
  return (
    <>
      <Show when={props.error}>
        {(message) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {message()}
          </p>
        )}
      </Show>
      <Show when={props.notice}>
        {(message) => (
          <p
            role="status"
            class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
          >
            {message()}
          </p>
        )}
      </Show>
    </>
  );
}

function ReconciliationColumns(props: {
  state: ReturnType<typeof createReconciliationState>;
  onRequestInvoice: (entryId: string) => void;
}) {
  return (
    <div class="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
      <BbvaOutflowsPanel
        entries={props.state.filteredBbva()}
        pendingCount={props.state.pendingBbvaCount()}
        reconciledCount={props.state.reconciledBbvaCount()}
        totalCount={props.state.totalBbvaCount()}
        loading={props.state.loading()}
        busy={props.state.busy()}
        filter={props.state.bbvaFilter()}
        search={props.state.bbvaSearch()}
        selectedBbvaIds={props.state.selectedBbvaIds()}
        invoicesById={props.state.invoicesById()}
        onFilterChange={(filter) => props.state.setBbvaFilter(filter)}
        onSearchChange={(query) => props.state.setBbvaSearch(query)}
        onFocusSingle={(entryId) => props.state.focusSingleBbva(entryId)}
        onToggleSelect={(entryId) => props.state.toggleBbvaSelection(entryId)}
        onUnlinkPair={(bbvaId, invoiceId) => void props.state.unlinkPair(bbvaId, invoiceId)}
        onMarkNotRequired={(entryId) => void props.state.markEntryNotRequired(entryId)}
        onRequireInvoice={(entryId) => void props.state.requireInvoiceForEntry(entryId)}
        onAcceptDifference={(entryId) => void props.state.acceptEntryDifference(entryId)}
        onRevertDifference={(entryId) => void props.state.revertEntryDifference(entryId)}
        onRequestInvoice={(entryId) => props.onRequestInvoice(entryId)}
      />

      <SupplierInvoicesPanel
        rankedInvoices={props.state.rankedInvoices()}
        allInvoices={props.state.activeInvoices()}
        focusedBbva={props.state.focusedBbva()}
        loading={props.state.loading()}
        busy={props.state.busy()}
        extractingId={props.state.extractingId()}
        filter={props.state.invoiceFilter()}
        search={props.state.invoiceSearch()}
        selectedInvoiceIds={props.state.selectedInvoiceIds()}
        bbvaById={props.state.bbvaById()}
        onFilterChange={(filter) => props.state.setInvoiceFilter(filter)}
        onSearchChange={(query) => props.state.setInvoiceSearch(query)}
        onToggleSelect={(invoiceId) => props.state.toggleInvoiceSelection(invoiceId)}
        onQuickLink={(bbvaId, invoiceId) => void props.state.linkSelection([bbvaId], [invoiceId])}
        onUnlinkPair={(bbvaId, invoiceId) => void props.state.unlinkPair(bbvaId, invoiceId)}
        onExtractWithAi={(invoiceId) => void props.state.extractWithAi(invoiceId)}
        onInspectInvoice={(invoiceId) => props.state.setInspectingInvoiceId(invoiceId)}
      />
    </div>
  );
}

export function FinanceReconciliationPage(props: FinanceReconciliationPageProps) {
  const periodState = useFinancePeriod();
  const [auditOpen, setAuditOpen] = createSignal(false);
  const [requestModalOpen, setRequestModalOpen] = createSignal(false);
  const [requestModalTarget, setRequestModalTarget] = createSignal<InvoiceRequestModalTarget | null>(
    null,
  );
  const state = createReconciliationState({
    getAdminClient: () => props.adminClient,
    getApiBaseUrl: () => props.apiBaseUrl,
    periodState,
  });
  const selectedYear = () => new Date(periodState.period().toMs).getUTCFullYear();
  const openRequestModal = (target: InvoiceRequestModalTarget | null = null) => {
    setRequestModalTarget(target);
    setRequestModalOpen(true);
  };

  return (
    <>
      <FinanceShell
        title="Conciliación"
        subtitle="Cruza tus gastos BBVA con las facturas leídas por IA"
        periodState={periodState}
        fitViewport
        headerActions={
          <ReconciliationHeaderActions
            showCsvImport={state.showCsvImport()}
            syncingEmails={state.syncingEmails()}
            recalculatingRules={state.recalculatingRules()}
            uploading={state.uploading()}
            uploadStatus={state.uploadStatus()}
            exportingZip={state.exportingZip()}
            runningBatchAi={state.runningBatchAi()}
            batchAiStatus={state.batchAiStatus()}
            pendingAiCount={state.pendingAiCount()}
            pendingBbvaCount={state.pendingBbvaCount()}
            busy={state.busy()}
            loading={state.loading()}
            onToggleCsvImport={() => state.toggleCsvImport()}
            onSyncEmails={() => void state.syncEmails()}
            onRecalculateRules={() => void state.recalculateRules()}
            onUploadInvoices={(files) => void state.uploadInvoices(files)}
            onAutoReconcile={() => void state.autoReconcile()}
            onOpenAudit={() => setAuditOpen(true)}
            onOpenRequestInvoices={() => openRequestModal(null)}
            onExportGestoriaZip={() => void state.exportGestoriaZip()}
            onRunPendingAi={() => void state.runPendingAi()}
            onStopBatchAi={() => state.stopBatchAi()}
          />
        }
      >
        <Show when={state.showCsvImport()}>
          <section class="shrink-0 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <BbvaUploadTab
              apiBaseUrl={props.apiBaseUrl}
              onUploaded={() => {
                state.toggleCsvImport();
                state.triggerRefresh();
              }}
            />
          </section>
        </Show>

        <Show when={state.summary()}>
          {(summary) => (
            <ReconciliationProgressStrip
              summary={summary()}
              onSelectBbvaFilter={(filter) => state.setBbvaFilter(filter)}
              onSelectInvoiceFilter={(filter) => state.setInvoiceFilter(filter)}
            />
          )}
        </Show>

        <ReconciliationStatusBanners error={state.error()} notice={state.notice()} />

        <Show when={state.suggestions().length > 0}>
          <ReconciliationSuggestionsSection
            suggestions={state.suggestions()}
            showSuggestions={state.showSuggestions()}
            busy={state.busy()}
            batchLinkStatus={state.batchLinkStatus()}
            bbvaById={state.bbvaById()}
            invoicesById={state.invoicesById()}
            onToggleVisibility={() => state.toggleShowSuggestions()}
            onLinkSuggestion={(bbvaIds, invoiceIds, acceptDifference) =>
              void state.linkSelection(bbvaIds, invoiceIds, acceptDifference)
            }
            onLinkAllSuggestions={() => void state.linkAllSuggestions(state.suggestions())}
          />
        </Show>

        <Show when={state.selectedBbvaIds().length > 0 && state.selectedInvoiceIds().length > 0}>
          <ReconciliationSelectionBar
            selectedBbvaCount={state.selectedBbvaIds().length}
            selectedInvoiceCount={state.selectedInvoiceIds().length}
            selectedBbvaTotalEur={state.selectedBbvaTotalEur()}
            selectedInvoicesTotalEur={state.selectedInvoicesTotalEur()}
            selectionDiffEur={state.selectionDiffEur()}
            busy={state.busy()}
            onClear={() => state.clearSelection()}
            onLink={() => void state.linkSelection()}
          />
        </Show>

        <ReconciliationColumns
          state={state}
          onRequestInvoice={(entryId) => openRequestModal({ bbvaEntryId: entryId })}
        />
      </FinanceShell>

      <InvoiceDetailDrawer
        invoice={state.inspectingInvoice()}
        apiBaseUrl={props.apiBaseUrl}
        saving={state.savingInvoice()}
        extractingId={state.extractingId()}
        onClose={() => state.setInspectingInvoiceId(null)}
        onSave={(payload) => state.saveInvoiceDetails(payload)}
        onExtractWithAi={(invoiceId) => void state.extractWithAi(invoiceId)}
        onAttachFile={(file, invoiceId) => void state.uploadInvoices([file], invoiceId)}
      />

      <SupplierAuditModal
        open={auditOpen()}
        initialYear={selectedYear()}
        apiBaseUrl={props.apiBaseUrl}
        adminClient={props.adminClient}
        onClose={() => setAuditOpen(false)}
        onRequestChanged={() => state.triggerRefresh()}
      />

      <InvoiceRequestModal
        open={requestModalOpen()}
        adminClient={props.adminClient}
        period={periodState.period()}
        target={requestModalTarget()}
        onClose={() => setRequestModalOpen(false)}
        onChanged={() => state.triggerRefresh()}
      />
    </>
  );
}
