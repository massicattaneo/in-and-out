import type { AdminApiClient } from "@in-and-out/api-client";
import { sumCurrency, type AdminBbvaEntry, type BbvaEntryType } from "@in-and-out/domain";
import { createMemo, createSignal, Show } from "solid-js";
import { createBbvaBatchActions } from "./bbva/bbvaBatchActions";
import { createBbvaEntryEditor } from "./bbva/bbvaEntryEditorActions";
import {
  collectAvailableCategories,
  collectAvailableTypes,
  filterBbvaEntries,
  resolveEffectiveSelectedTypes,
  type BbvaPanelViewMode,
  type ExpenseCategoryFilter,
  type VatStatusFilter,
} from "./bbva/bbvaEntryFilters";
import { BbvaEntriesList } from "./bbva/BbvaEntryRow";
import { BbvaFilterBar } from "./bbva/BbvaFilterBar";
import { BbvaPanelHeader } from "./bbva/BbvaPanelHeader";

export type { BbvaPanelViewMode, ExpenseCategoryFilter, VatStatusFilter };

export interface BbvaExpensesPanelProps {
  adminClient: AdminApiClient;
  entries: readonly AdminBbvaEntry[];
  loading: boolean;
  error: string | null;
  periodLabel: string;
  fromMs: number;
  toMs: number;
  apiBaseUrl: string;
  /** Controlled view mode from URL (`iva` vs `gastos`). */
  viewMode: BbvaPanelViewMode;
  onViewModeChange: (mode: BbvaPanelViewMode) => void;
  /** Controlled BBVA type filter from URL (`null` = use smart defaults). */
  selectedTypes: readonly BbvaEntryType[] | null;
  onSelectedTypesChange: (types: BbvaEntryType[]) => void;
  /** Controlled VAT status filter from URL. */
  vatFilter: VatStatusFilter;
  onVatFilterChange: (filter: VatStatusFilter) => void;
  /** Controlled expense category filter from URL. */
  categoryFilter: ExpenseCategoryFilter;
  onCategoryFilterChange: (filter: ExpenseCategoryFilter) => void;
  onEntryUpdated: (updated: AdminBbvaEntry) => void;
  onReclassified: () => void;
  onOpenRulesModal: (initialPattern?: string) => void;
}

export function BbvaExpensesPanel(props: BbvaExpensesPanelProps) {
  const [searchText, setSearchText] = createSignal("");
  const [actionError, setActionError] = createSignal<string | null>(null);

  const negativeEntries = createMemo(() => props.entries.filter((item) => item.amount < 0));
  const availableTypes = createMemo(() => collectAvailableTypes(negativeEntries()));
  const effectiveSelectedTypes = createMemo(() =>
    resolveEffectiveSelectedTypes(availableTypes(), props.selectedTypes),
  );
  const entriesBySelectedTypes = createMemo(() => {
    const types = effectiveSelectedTypes();
    return negativeEntries().filter((item) => types.includes(item.type));
  });
  const availableCategories = createMemo(() =>
    collectAvailableCategories(entriesBySelectedTypes()),
  );
  const filteredEntries = createMemo(() =>
    filterBbvaEntries({
      entries: entriesBySelectedTypes(),
      viewMode: props.viewMode,
      vatFilter: props.vatFilter,
      categoryFilter: props.categoryFilter,
      searchText: searchText(),
    }),
  );
  const filteredTotalEur = createMemo(() =>
    sumCurrency(filteredEntries().map((item) => -item.amount)),
  );
  const filteredVatEur = createMemo(() =>
    sumCurrency(filteredEntries().map((item) => item.vatAmountEur)),
  );
  const reconciledIds = createMemo(() =>
    negativeEntries()
      .filter((item) => item.reconciled)
      .map((item) => item.id),
  );

  const batchActions = createBbvaBatchActions({
    getAdminClient: () => props.adminClient,
    getFromMs: () => props.fromMs,
    getToMs: () => props.toMs,
    getPeriodLabel: () => props.periodLabel,
    getApiBaseUrl: () => props.apiBaseUrl,
    getHasEntries: () => props.entries.length > 0,
    getReconciledIds: () => reconciledIds(),
    onReclassified: () => props.onReclassified(),
    setActionError,
  });

  const editor = createBbvaEntryEditor({
    getAdminClient: () => props.adminClient,
    onEntryUpdated: (updated) => props.onEntryUpdated(updated),
    setActionError,
  });

  const toggleType = (type: BbvaEntryType) => {
    const current = effectiveSelectedTypes();
    const next = current.includes(type) ? current.filter((t) => t !== type) : [...current, type];
    props.onSelectedTypesChange(next);
  };

  return (
    <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <BbvaPanelHeader
        viewMode={props.viewMode}
        onViewModeChange={props.onViewModeChange}
        hasEntries={props.entries.length > 0}
        reclassifying={batchActions.reclassifying()}
        runningAutoOcr={batchActions.runningAutoOcr()}
        autoOcrStatus={batchActions.autoOcrStatus()}
        exporting={batchActions.exporting()}
        reclassifyNotice={batchActions.reclassifyNotice()}
        alertError={batchActions.exportError() || actionError()}
        onReclassify={() => void batchActions.handleReclassify()}
        onRunOcrAndReconcile={() => void batchActions.handleRunOcrAndReconcile()}
        onCancelAutoOcr={batchActions.cancelAutoOcrRun}
        onOpenRulesModal={() => props.onOpenRulesModal()}
        onExportXlsx={() => void batchActions.handleExportXlsx()}
      />

      <BbvaFilterBar
        viewMode={props.viewMode}
        searchText={searchText()}
        onSearchTextChange={setSearchText}
        availableTypes={availableTypes()}
        selectedTypes={effectiveSelectedTypes()}
        onToggleType={toggleType}
        vatFilter={props.vatFilter}
        onVatFilterChange={props.onVatFilterChange}
        categoryFilter={props.categoryFilter}
        onCategoryFilterChange={props.onCategoryFilterChange}
        availableCategories={availableCategories()}
        filteredTotalEur={filteredTotalEur()}
        filteredVatEur={filteredVatEur()}
        filteredCount={filteredEntries().length}
        totalByTypeCount={entriesBySelectedTypes().length}
        reconciledCount={reconciledIds().length}
      />

      <Show when={props.error}>
        {(msg) => (
          <p
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <BbvaEntriesList
        entries={filteredEntries()}
        loading={props.loading}
        viewMode={props.viewMode}
        editingId={editor.editingId()}
        savingId={editor.savingId()}
        draft={editor.draft()}
        onToggleReconciled={editor.handleToggleReconciled}
        onOpenEditor={editor.openEditor}
        onUpdateDraft={editor.updateDraft}
        onOpenRulesModal={props.onOpenRulesModal}
        onResetAuto={editor.handleResetAuto}
        onCancelEdit={editor.closeEditor}
        onSaveTax={editor.handleSaveTax}
      />
    </section>
  );
}
