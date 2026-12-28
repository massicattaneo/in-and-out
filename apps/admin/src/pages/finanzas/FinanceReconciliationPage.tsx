import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { BbvaOutflowsPanel } from "./reconciliation/BbvaOutflowsPanel";
import { createReconciliationState } from "./reconciliation/createReconciliationState";
import { ReconciliationHeaderActions } from "./reconciliation/ReconciliationHeaderActions";
import { ReconciliationSelectionBar } from "./reconciliation/ReconciliationSelectionBar";
import { ReconciliationSuggestionsSection } from "./reconciliation/ReconciliationSuggestionsSection";
import { ReconciliationSummaryCards } from "./reconciliation/ReconciliationSummaryCards";
import { SupplierInvoicesPanel } from "./reconciliation/SupplierInvoicesPanel";

export interface FinanceReconciliationPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function FinanceReconciliationPage(props: FinanceReconciliationPageProps) {
  const periodState = useFinancePeriod();
  const state = createReconciliationState({
    getAdminClient: () => props.adminClient,
    getApiBaseUrl: () => props.apiBaseUrl,
    periodState,
  });

  return (
    <FinanceShell
      title="Conciliación BBVA ↔ Facturas"
      subtitle="Cruza pagos bancarios con una o varias facturas (1:1, 1:N, N:1) y localiza rápidamente gastos sin justificante"
      apiBaseUrl={props.apiBaseUrl}
      periodState={periodState}
      headerActions={
        <ReconciliationHeaderActions
          runningAutoOcr={state.runningAutoOcr()}
          autoOcrStatus={state.autoOcrStatus()}
          busy={state.busy()}
          loading={state.loading()}
          uploading={state.uploading()}
          uploadStatus={state.uploadStatus()}
          onRunOcrAndReconcile={() => void state.runOcrAndReconcile()}
          onStopAutoOcr={() => state.stopAutoOcr()}
          onUploadInvoices={(files) => void state.uploadInvoices(files)}
        />
      }
    >
      <Show when={state.summary()}>
        {(summary) => (
          <ReconciliationSummaryCards
            summary={summary()}
            bbvaFilter={state.bbvaFilter()}
            onSelectBbvaFilter={(filter) => state.setBbvaFilter(filter)}
            onSelectInvoiceFilter={(filter) => state.setInvoiceFilter(filter)}
          />
        )}
      </Show>

      <Show when={state.error()}>
        {(message) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {message()}
          </p>
        )}
      </Show>

      <Show when={state.notice()}>
        {(message) => (
          <p
            role="status"
            class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
          >
            {message()}
          </p>
        )}
      </Show>

      <Show when={state.suggestions().length > 0}>
        <ReconciliationSuggestionsSection
          suggestions={state.suggestions()}
          showSuggestions={state.showSuggestions()}
          busy={state.busy()}
          bbvaById={state.bbvaById()}
          invoicesById={state.invoicesById()}
          onToggleVisibility={() => state.toggleShowSuggestions()}
          onReviewSuggestion={(bbvaIds, invoiceIds) => state.selectPairIds(bbvaIds, invoiceIds)}
          onLinkSuggestion={(bbvaIds, invoiceIds) => void state.linkSelection(bbvaIds, invoiceIds)}
        />
      </Show>

      <Show when={state.selectedBbvaIds().length > 0 || state.selectedInvoiceIds().length > 0}>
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

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <BbvaOutflowsPanel
          entries={state.filteredBbva()}
          totalEntriesCount={state.overview()?.bbvaEntries.length ?? 0}
          summary={state.summary()}
          loading={state.loading()}
          busy={state.busy()}
          filter={state.bbvaFilter()}
          search={state.bbvaSearch()}
          selectedBbvaIds={state.selectedBbvaIds()}
          invoicesById={state.invoicesById()}
          onFilterChange={(filter) => state.setBbvaFilter(filter)}
          onSearchChange={(query) => state.setBbvaSearch(query)}
          onToggleSelect={(entryId) => state.toggleBbvaSelection(entryId)}
          onUnlinkPair={(bbvaId, invoiceId) => void state.unlinkPair(bbvaId, invoiceId)}
          onMarkNotRequired={(entryId) => void state.markEntryNotRequired(entryId)}
          onRequireInvoice={(entryId) => void state.requireInvoiceForEntry(entryId)}
        />

        <SupplierInvoicesPanel
          invoices={state.filteredInvoices()}
          allInvoices={state.overview()?.invoices ?? []}
          apiBaseUrl={props.apiBaseUrl}
          loading={state.loading()}
          busy={state.busy()}
          extractingId={state.extractingId()}
          filter={state.invoiceFilter()}
          search={state.invoiceSearch()}
          selectedInvoiceIds={state.selectedInvoiceIds()}
          bbvaById={state.bbvaById()}
          onFilterChange={(filter) => state.setInvoiceFilter(filter)}
          onSearchChange={(query) => state.setInvoiceSearch(query)}
          onToggleSelect={(invoiceId) => state.toggleInvoiceSelection(invoiceId)}
          onUnlinkPair={(bbvaId, invoiceId) => void state.unlinkPair(bbvaId, invoiceId)}
          onExtractOcr={(invoiceId) => void state.extractOcr(invoiceId)}
        />
      </div>
    </FinanceShell>
  );
}
