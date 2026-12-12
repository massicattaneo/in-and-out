import type { AdminApiClient } from "@in-and-out/api-client";
import {
  BBVA_ENTRY_TYPES,
  BBVA_EXPENSE_CATEGORIES,
  type AdminBbvaEntry,
  type BbvaEntryType,
  type BbvaExpenseCategory,
} from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import {
  BbvaExpensesPanel,
  type BbvaPanelViewMode,
  type ExpenseCategoryFilter,
  type VatStatusFilter,
} from "../../components/trimestres/BbvaExpensesPanel";
import { BbvaUploadTab } from "../../components/trimestres/BbvaUploadTab";
import {
  FinanceShell,
  readSearchParam,
  useFinancePeriod,
} from "../../components/trimestres/FinanceShell";
import { VatRulesModal } from "../../components/trimestres/VatRulesModal";

const VALID_VAT_FILTERS = new Set<VatStatusFilter>(["all", "estimated", "verified", "zero"]);
const VALID_BBVA_TYPES = new Set<string>(BBVA_ENTRY_TYPES);
const VALID_CATEGORY_FILTERS = new Set<string>(["all", "unclassified", ...BBVA_EXPENSE_CATEGORIES]);

export interface FinanceBbvaPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function FinanceBbvaPage(props: FinanceBbvaPageProps) {
  const periodState = useFinancePeriod();
  const [searchParams, setSearchParams] = useSearchParams<{
    q?: string;
    view?: string;
    types?: string;
    vat?: string;
    cat?: string;
    upload?: string;
  }>();

  const panelViewMode = createMemo<BbvaPanelViewMode>(() =>
    readSearchParam(searchParams.view) === "gastos" ? "gastos" : "iva",
  );

  const urlSelectedTypes = createMemo<BbvaEntryType[] | null>(() => {
    const raw = readSearchParam(searchParams.types);
    if (!raw) return null;
    if (raw === "none") return [];
    const parsed = raw
      .split(",")
      .map((s) => s.trim())
      .filter((t): t is BbvaEntryType => VALID_BBVA_TYPES.has(t));
    return parsed.length > 0 ? Array.from(new Set(parsed)) : null;
  });

  const urlVatFilter = createMemo<VatStatusFilter>(() => {
    const raw = readSearchParam(searchParams.vat) as VatStatusFilter;
    return VALID_VAT_FILTERS.has(raw) ? raw : "all";
  });

  const urlCategoryFilter = createMemo<ExpenseCategoryFilter>(() => {
    const raw = readSearchParam(searchParams.cat);
    return VALID_CATEGORY_FILTERS.has(raw) ? (raw as ExpenseCategoryFilter) : "all";
  });

  const [showUploadPanel, setShowUploadPanel] = createSignal(
    readSearchParam(searchParams.upload) === "1",
  );
  const [refreshNonce, setRefreshNonce] = createSignal(0);
  const [bbvaEntries, setBbvaEntries] = createSignal<AdminBbvaEntry[]>([]);
  const [loadingBbva, setLoadingBbva] = createSignal(true);
  const [bbvaError, setBbvaError] = createSignal<string | null>(null);
  const [rulesModalOpen, setRulesModalOpen] = createSignal(false);
  const [rulesModalPattern, setRulesModalPattern] = createSignal<string | undefined>(undefined);

  createEffect(() => {
    const { fromMs, toMs } = periodState.period();
    void refreshNonce();
    let cancelled = false;

    setLoadingBbva(true);
    setBbvaError(null);

    void props.adminClient.finance.bbvaList
      .query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setBbvaEntries(res.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setBbvaError(
          err instanceof Error ? err.message : "No se pudieron cargar los movimientos BBVA.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingBbva(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return (
    <>
      <FinanceShell
        title="Gastos BBVA"
        subtitle="Clasificación de movimientos bancarios por IVA, proveedor y categoría de gasto"
        apiBaseUrl={props.apiBaseUrl}
        getBearerToken={props.getBearerToken}
        periodState={periodState}
        headerActions={
          <button
            type="button"
            onClick={() => setShowUploadPanel((v) => !v)}
            class={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showUploadPanel()
                ? "border-[#56ab29] bg-[#56ab29]/10 text-[#3d7c1c]"
                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            }`}
          >
            {showUploadPanel() ? "Ocultar importación CSV" : "Importar CSV BBVA"}
          </button>
        }
      >
        <Show when={showUploadPanel()}>
          <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <BbvaUploadTab
              apiBaseUrl={props.apiBaseUrl}
              getBearerToken={props.getBearerToken}
              onUploaded={() => setRefreshNonce((n) => n + 1)}
            />
          </section>
        </Show>

        <BbvaExpensesPanel
          adminClient={props.adminClient}
          entries={bbvaEntries()}
          loading={loadingBbva()}
          error={bbvaError()}
          periodLabel={periodState.period().periodLabel}
          fromMs={periodState.period().fromMs}
          toMs={periodState.period().toMs}
          apiBaseUrl={props.apiBaseUrl}
          getBearerToken={props.getBearerToken}
          viewMode={panelViewMode()}
          onViewModeChange={(mode) =>
            setSearchParams({ view: mode === "iva" ? undefined : mode }, { replace: true })
          }
          selectedTypes={urlSelectedTypes()}
          onSelectedTypesChange={(types) =>
            setSearchParams(
              { types: types.length > 0 ? types.join(",") : "none" },
              { replace: true },
            )
          }
          vatFilter={urlVatFilter()}
          onVatFilterChange={(vat) =>
            setSearchParams({ vat: vat === "all" ? undefined : vat }, { replace: true })
          }
          categoryFilter={urlCategoryFilter()}
          onCategoryFilterChange={(cat: ExpenseCategoryFilter | BbvaExpenseCategory) =>
            setSearchParams({ cat: cat === "all" ? undefined : cat }, { replace: true })
          }
          onEntryUpdated={(updated) => {
            setBbvaEntries((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
            setRefreshNonce((n) => n + 1);
          }}
          onReclassified={() => setRefreshNonce((n) => n + 1)}
          onOpenRulesModal={(initialPattern) => {
            setRulesModalPattern(initialPattern);
            setRulesModalOpen(true);
          }}
        />
      </FinanceShell>

      <VatRulesModal
        open={rulesModalOpen()}
        initialPattern={rulesModalPattern()}
        adminClient={props.adminClient}
        onClose={() => setRulesModalOpen(false)}
        onRulesChanged={() => setRefreshNonce((n) => n + 1)}
      />
    </>
  );
}
