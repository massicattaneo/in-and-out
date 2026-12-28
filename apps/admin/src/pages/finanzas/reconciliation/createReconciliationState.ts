import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminReconciliationOverviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import { createInvoiceOperations } from "./invoiceOperations";
import {
  createAiExtractionActions,
  createLinkActions,
  toErrorMessage,
  type ReconciliationFeedbackChannels,
} from "./reconciliationMutations";
import {
  isBbvaPending,
  matchesBbvaFilter,
  matchesInvoiceFilter,
  rankInvoicesForFocus,
  roundEuroAmount,
  sumSelectedBbvaEur,
  sumSelectedInvoicesEur,
  toggleSelectionId,
  type BbvaMatchFilter,
  type InvoiceLinkFilter,
} from "./reconciliationPresentation";
import { selectInvoicesPendingAi } from "./runBatchAiReconciliation";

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
        if (!cancelled) {
          params.setError(
            toErrorMessage(err, "No se pudo cargar la conciliación entre BBVA y facturas."),
          );
        }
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

function createReconciliationSelection(params: {
  bbvaById: Accessor<Map<string, AdminBbvaEntry>>;
  invoicesById: Accessor<Map<string, SupplierInvoice>>;
}) {
  const [selectedBbvaIds, setSelectedBbvaIds] = createSignal<string[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = createSignal<string[]>([]);

  const focusedBbva = createMemo<AdminBbvaEntry | null>(() => {
    const ids = selectedBbvaIds();
    return ids.length === 1 ? (params.bbvaById().get(ids[0]!) ?? null) : null;
  });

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
    focusedBbva,
    selectedBbvaTotalEur,
    selectedInvoicesTotalEur,
    selectionDiffEur,
    focusSingleBbva: (id: string) =>
      setSelectedBbvaIds((prev) => (prev.length === 1 && prev[0] === id ? [] : [id])),
    toggleBbvaSelection: (id: string) => setSelectedBbvaIds((prev) => toggleSelectionId(prev, id)),
    toggleInvoiceSelection: (id: string) =>
      setSelectedInvoiceIds((prev) => toggleSelectionId(prev, id)),
    clearSelection: () => {
      setSelectedBbvaIds([]);
      setSelectedInvoiceIds([]);
    },
  };
}

function createReconciliationFilters(params: {
  overview: Accessor<AdminReconciliationOverviewResponse | null>;
  focusedBbva: Accessor<AdminBbvaEntry | null>;
}) {
  const [bbvaFilter, setBbvaFilter] = createSignal<BbvaMatchFilter>("pending");
  const [invoiceFilter, setInvoiceFilter] = createSignal<InvoiceLinkFilter>("unlinked");
  const [bbvaSearch, setBbvaSearch] = createSignal("");
  const [invoiceSearch, setInvoiceSearch] = createSignal("");

  const allBbva = createMemo(() => params.overview()?.bbvaEntries ?? []);
  const pendingBbvaCount = createMemo(() => allBbva().filter(isBbvaPending).length);
  const reconciledBbvaCount = createMemo(() => allBbva().length - pendingBbvaCount());
  const filteredBbva = createMemo(() => {
    const filter = bbvaFilter();
    const search = bbvaSearch().trim().toLowerCase();
    return allBbva().filter((entry) => matchesBbvaFilter(entry, filter, search));
  });

  const activeInvoices = createMemo(() =>
    (params.overview()?.invoices ?? []).filter((inv) => inv.status !== "discarded"),
  );
  const pendingAiCount = createMemo(() => selectInvoicesPendingAi(activeInvoices()).length);
  const rankedInvoices = createMemo(() => {
    const filter = invoiceFilter();
    const search = invoiceSearch().trim().toLowerCase();
    const matched = activeInvoices().filter((inv) => matchesInvoiceFilter(inv, filter, search));
    return rankInvoicesForFocus(matched, params.focusedBbva());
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
    pendingBbvaCount,
    reconciledBbvaCount,
    totalBbvaCount: () => allBbva().length,
    filteredBbva,
    activeInvoices,
    pendingAiCount,
    rankedInvoices,
  };
}

function createUiToggles(invoicesById: Accessor<Map<string, SupplierInvoice>>) {
  const [showCsvImport, setShowCsvImport] = createSignal(false);
  const [showSuggestions, setShowSuggestions] = createSignal(true);
  const [inspectingInvoiceId, setInspectingInvoiceId] = createSignal<string | null>(null);
  const inspectingInvoice = createMemo(() => {
    const id = inspectingInvoiceId();
    return id ? (invoicesById().get(id) ?? null) : null;
  });

  return {
    showCsvImport,
    toggleCsvImport: () => setShowCsvImport((v) => !v),
    showSuggestions,
    toggleShowSuggestions: () => setShowSuggestions((v) => !v),
    inspectingInvoiceId,
    setInspectingInvoiceId,
    inspectingInvoice,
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
  const selection = createReconciliationSelection(lookups);
  const filters = createReconciliationFilters({
    overview: query.overview,
    focusedBbva: selection.focusedBbva,
  });
  const feedback: ReconciliationFeedbackChannels = {
    setError,
    setNotice,
    triggerRefresh: query.triggerRefresh,
  };

  const aiActions = createAiExtractionActions({
    getAdminClient: params.getAdminClient,
    overview: query.overview,
    feedback,
  });

  return {
    overview: query.overview,
    summary: () => query.overview()?.summary,
    suggestions: () => query.overview()?.suggestions ?? [],
    loading: query.loading,
    triggerRefresh: query.triggerRefresh,
    error,
    notice,
    ...createUiToggles(lookups.invoicesById),
    ...lookups,
    ...selection,
    ...filters,
    ...createLinkActions({
      getAdminClient: params.getAdminClient,
      periodState: params.periodState,
      selection,
      feedback,
    }),
    ...aiActions,
    ...createInvoiceOperations({
      getAdminClient: params.getAdminClient,
      getApiBaseUrl: params.getApiBaseUrl,
      periodState: params.periodState,
      feedback,
      runAiForInvoiceIds: aiActions.runAiForInvoiceIds,
    }),
  };
}
