import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminReconciliationOverviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import type { useFinancePeriod } from "../../../components/trimestres/FinanceShell";
import {
  createBatchOcrAction,
  createInvoiceUploadAction,
  createLinkActions,
  createSingleInvoiceOcrAction,
  toErrorMessage,
  type ReconciliationFeedbackChannels,
} from "./reconciliationMutations";
import {
  matchesBbvaFilter,
  matchesInvoiceFilter,
  roundEuroAmount,
  sumSelectedBbvaEur,
  sumSelectedInvoicesEur,
  toggleSelectionId,
  type BbvaMatchFilter,
  type InvoiceLinkFilter,
} from "./reconciliationPresentation";

type FinancePeriodState = ReturnType<typeof useFinancePeriod>;

export interface CreateReconciliationStateParams {
  getAdminClient: () => AdminApiClient;
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
}

function createOverviewQuery(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  setError: (message: string | null) => void;
}) {
  const [refreshNonce, setRefreshNonce] = createSignal(0);
  const [overview, setOverview] = createSignal<AdminReconciliationOverviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);

  createEffect(() => {
    const { fromMs, toMs } = params.periodState.period();
    void refreshNonce();
    let cancelled = false;

    setLoading(true);
    params.setError(null);

    void params
      .getAdminClient()
      .finance.reconciliationOverview.query({ fromMs, toMs })
      .then((response) => {
        if (!cancelled) setOverview(response);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        params.setError(
          toErrorMessage(err, "No se pudo cargar la conciliación entre BBVA y facturas."),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return {
    overview,
    loading,
    triggerRefresh: () => setRefreshNonce((count) => count + 1),
  };
}

function createReconciliationLookups(
  overview: Accessor<AdminReconciliationOverviewResponse | null>,
) {
  const bbvaById = createMemo(() => {
    const map = new Map<string, AdminBbvaEntry>();
    for (const entry of overview()?.bbvaEntries ?? []) map.set(entry.id, entry);
    return map;
  });

  const invoicesById = createMemo(() => {
    const map = new Map<string, SupplierInvoice>();
    for (const invoice of overview()?.invoices ?? []) map.set(invoice.id, invoice);
    return map;
  });

  return { bbvaById, invoicesById };
}

function createReconciliationFiltering(
  overview: Accessor<AdminReconciliationOverviewResponse | null>,
) {
  const [bbvaFilter, setBbvaFilter] = createSignal<BbvaMatchFilter>("unmatched");
  const [invoiceFilter, setInvoiceFilter] = createSignal<InvoiceLinkFilter>("unlinked");
  const [bbvaSearch, setBbvaSearch] = createSignal("");
  const [invoiceSearch, setInvoiceSearch] = createSignal("");
  const [showSuggestions, setShowSuggestions] = createSignal(true);

  const filteredBbva = createMemo(() => {
    const filter = bbvaFilter();
    const query = bbvaSearch().trim().toLowerCase();
    return (overview()?.bbvaEntries ?? []).filter((entry) =>
      matchesBbvaFilter(entry, filter, query),
    );
  });

  const filteredInvoices = createMemo(() => {
    const filter = invoiceFilter();
    const query = invoiceSearch().trim().toLowerCase();
    return (overview()?.invoices ?? []).filter((invoice) =>
      matchesInvoiceFilter(invoice, filter, query),
    );
  });

  return {
    bbvaFilter,
    setBbvaFilter,
    invoiceFilter,
    setInvoiceFilter,
    bbvaSearch,
    setBbvaSearch,
    invoiceSearch,
    setInvoiceSearch,
    showSuggestions,
    toggleShowSuggestions: () => setShowSuggestions((visible) => !visible),
    filteredBbva,
    filteredInvoices,
  };
}

function createReconciliationSelection(params: {
  bbvaById: Accessor<Map<string, AdminBbvaEntry>>;
  invoicesById: Accessor<Map<string, SupplierInvoice>>;
}) {
  const [selectedBbvaIds, setSelectedBbvaIds] = createSignal<string[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = createSignal<string[]>([]);

  const selectedBbvaTotalEur = createMemo(() =>
    sumSelectedBbvaEur(selectedBbvaIds(), params.bbvaById()),
  );
  const selectedInvoicesTotalEur = createMemo(() =>
    sumSelectedInvoicesEur(selectedInvoiceIds(), params.invoicesById()),
  );
  const selectionDiffEur = createMemo(() =>
    roundEuroAmount(selectedBbvaTotalEur() - selectedInvoicesTotalEur()),
  );

  return {
    selectedBbvaIds,
    selectedInvoiceIds,
    selectedBbvaTotalEur,
    selectedInvoicesTotalEur,
    selectionDiffEur,
    toggleBbvaSelection: (id: string) => setSelectedBbvaIds((prev) => toggleSelectionId(prev, id)),
    toggleInvoiceSelection: (id: string) =>
      setSelectedInvoiceIds((prev) => toggleSelectionId(prev, id)),
    selectPairIds: (bbvaIds: string[], invoiceIds: string[]) => {
      setSelectedBbvaIds(bbvaIds);
      setSelectedInvoiceIds(invoiceIds);
    },
    addSelectedInvoiceId: (invoiceId: string) => {
      setSelectedInvoiceIds((prev) => (prev.includes(invoiceId) ? prev : [...prev, invoiceId]));
    },
    clearSelection: () => {
      setSelectedBbvaIds([]);
      setSelectedInvoiceIds([]);
    },
  };
}

export function createReconciliationState(params: CreateReconciliationStateParams) {
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);

  const query = createOverviewQuery({
    getAdminClient: params.getAdminClient,
    periodState: params.periodState,
    setError,
  });
  const lookups = createReconciliationLookups(query.overview);
  const filters = createReconciliationFiltering(query.overview);
  const selection = createReconciliationSelection(lookups);
  const feedback: ReconciliationFeedbackChannels = {
    setError,
    setNotice,
    triggerRefresh: query.triggerRefresh,
  };
  const linkActions = createLinkActions({
    getAdminClient: params.getAdminClient,
    selection,
    feedback,
  });
  const singleOcrActions = createSingleInvoiceOcrAction({
    getAdminClient: params.getAdminClient,
    feedback,
  });
  const batchOcrActions = createBatchOcrAction({
    getAdminClient: params.getAdminClient,
    periodState: params.periodState,
    overview: query.overview,
    feedback,
  });
  const uploadActions = createInvoiceUploadAction({
    getApiBaseUrl: params.getApiBaseUrl,
    periodState: params.periodState,
    addSelectedInvoiceId: selection.addSelectedInvoiceId,
    feedback,
  });

  return {
    overview: query.overview,
    summary: () => query.overview()?.summary,
    suggestions: () => query.overview()?.suggestions ?? [],
    loading: query.loading,
    error,
    notice,
    ...lookups,
    ...filters,
    ...selection,
    ...linkActions,
    ...singleOcrActions,
    ...batchOcrActions,
    ...uploadActions,
  };
}
