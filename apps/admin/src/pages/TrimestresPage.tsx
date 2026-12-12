import type { AdminApiClient } from "@in-and-out/api-client";
import {
  BBVA_ENTRY_TYPES,
  BBVA_EXPENSE_CATEGORIES,
  type AdminBbvaEntry,
  type BbvaEntryType,
  type BbvaExpenseCategory,
} from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import {
  BbvaExpensesPanel,
  type BbvaPanelViewMode,
  type ExpenseCategoryFilter,
  type VatStatusFilter,
} from "../components/trimestres/BbvaExpensesPanel";
import { BbvaUploadTab } from "../components/trimestres/BbvaUploadTab";
import { BenefitsTab } from "../components/trimestres/BenefitsTab";
import { ExpensesBreakdownTab } from "../components/trimestres/ExpensesBreakdownTab";
import { QuarterBillsTab } from "../components/trimestres/QuarterBillsTab";
import { QuarterCompareTab } from "../components/trimestres/QuarterCompareTab";
import { QuarterSelectorBar } from "../components/trimestres/QuarterSelectorBar";
import { SupplierInvoicesTab } from "../components/trimestres/SupplierInvoicesTab";
import { VatRulesModal } from "../components/trimestres/VatRulesModal";
import {
  buildQuarterOptions,
  computePeriodBounds,
  getDefaultQuarterOption,
} from "../components/trimestres/quarterUtils";

type TrimestresTabId =
  | "extractos"
  | "facturas"
  | "recibidas"
  | "gastos"
  | "beneficios"
  | "compara";

const VALID_TABS = new Set<TrimestresTabId>([
  "extractos",
  "facturas",
  "recibidas",
  "gastos",
  "beneficios",
  "compara",
]);
const VALID_VAT_FILTERS = new Set<VatStatusFilter>(["all", "estimated", "verified", "zero"]);
const VALID_BBVA_TYPES = new Set<string>(BBVA_ENTRY_TYPES);
const VALID_CATEGORY_FILTERS = new Set<string>(["all", "unclassified", ...BBVA_EXPENSE_CATEGORIES]);

function readStringParam(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

const TABS: ReadonlyArray<{ id: TrimestresTabId; label: string }> = [
  { id: "extractos", label: "Extractos BBVA" },
  { id: "facturas", label: "Facturas" },
  { id: "recibidas", label: "Facturas recibidas" },
  { id: "gastos", label: "Dónde va el dinero" },
  { id: "beneficios", label: "Beneficios" },
  { id: "compara", label: "Compara" },
];

export interface TrimestresPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function TrimestresPage(props: TrimestresPageProps) {
  const quarterOptions = buildQuarterOptions(12);
  const validQuarterIds = new Set(quarterOptions.map((q) => q.id));
  const defaultQuarter = getDefaultQuarterOption(quarterOptions);

  const [searchParams, setSearchParams] = useSearchParams<{
    q?: string;
    tab?: string;
    view?: string;
    types?: string;
    vat?: string;
    cat?: string;
  }>();

  const selectedIds = createMemo<string[]>(() => {
    const raw = readStringParam(searchParams.q);
    if (!raw) return [defaultQuarter.id];
    const parsed = raw
      .split(",")
      .map((s) => s.trim())
      .filter((id) => validQuarterIds.has(id));
    return parsed.length > 0 ? Array.from(new Set(parsed)) : [defaultQuarter.id];
  });

  const activeTab = createMemo<TrimestresTabId>(() => {
    const raw = readStringParam(searchParams.tab) as TrimestresTabId;
    return VALID_TABS.has(raw) ? raw : "extractos";
  });

  const panelViewMode = createMemo<BbvaPanelViewMode>(() =>
    readStringParam(searchParams.view) === "gastos" ? "gastos" : "iva",
  );

  const urlSelectedTypes = createMemo<BbvaEntryType[] | null>(() => {
    const raw = readStringParam(searchParams.types);
    if (!raw) return null;
    if (raw === "none") return [];
    const parsed = raw
      .split(",")
      .map((s) => s.trim())
      .filter((t): t is BbvaEntryType => VALID_BBVA_TYPES.has(t));
    return parsed.length > 0 ? Array.from(new Set(parsed)) : null;
  });

  const urlVatFilter = createMemo<VatStatusFilter>(() => {
    const raw = readStringParam(searchParams.vat) as VatStatusFilter;
    return VALID_VAT_FILTERS.has(raw) ? raw : "all";
  });

  const urlCategoryFilter = createMemo<ExpenseCategoryFilter>(() => {
    const raw = readStringParam(searchParams.cat);
    return VALID_CATEGORY_FILTERS.has(raw) ? (raw as ExpenseCategoryFilter) : "all";
  });

  const [refreshNonce, setRefreshNonce] = createSignal(0);

  const [bbvaEntries, setBbvaEntries] = createSignal<AdminBbvaEntry[]>([]);
  const [loadingBbva, setLoadingBbva] = createSignal(true);
  const [bbvaError, setBbvaError] = createSignal<string | null>(null);
  const [rulesModalOpen, setRulesModalOpen] = createSignal(false);
  const [rulesModalPattern, setRulesModalPattern] = createSignal<string | undefined>(undefined);
  const [reportYear, setReportYear] = createSignal(defaultQuarter.year);
  const [downloadingReport, setDownloadingReport] = createSignal(false);
  const [reportError, setReportError] = createSignal<string | null>(null);

  const reportYearOptions = createMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => currentYear - i);
  });

  const handleDownloadAnnualReport = async () => {
    if (downloadingReport()) return;
    setDownloadingReport(true);
    setReportError(null);
    try {
      const year = reportYear();
      const token = props.getBearerToken();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/annual-report-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ year }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el informe anual PDF.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Informe-Anual-InAndOut-${year}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : "Error al descargar el informe anual PDF.",
      );
    } finally {
      setDownloadingReport(false);
    }
  };

  const selectedQuarters = createMemo(() =>
    quarterOptions.filter((q) => selectedIds().includes(q.id)),
  );

  const activeQuarterKey = createMemo(() =>
    selectedIds().length === 1 ? selectedIds()[0] : undefined,
  );

  const period = createMemo(
    () =>
      computePeriodBounds(selectedQuarters()) ?? {
        fromMs: defaultQuarter.fromMs,
        toMs: defaultQuarter.toMs,
        periodLabel: defaultQuarter.label,
      },
  );

  const handleToggleQuarter = (quarterId: string) => {
    const prev = selectedIds();
    let next: string[];
    if (prev.includes(quarterId)) {
      if (prev.length === 1) return; // Keep at least one quarter selected
      next = prev.filter((id) => id !== quarterId);
    } else {
      next = [...prev, quarterId];
    }
    setSearchParams({ q: next.join(",") }, { replace: true });
  };

  const handleSelectSingle = (quarterId: string) => {
    setSearchParams({ q: quarterId }, { replace: true });
  };

  const handleSelectTab = (tabId: TrimestresTabId) => {
    setSearchParams(
      {
        tab: tabId,
        ...(tabId === "gastos" ? { view: "gastos" } : {}),
      },
      { replace: true },
    );
  };

  const handleViewModeChange = (mode: BbvaPanelViewMode) => {
    setSearchParams({ view: mode === "iva" ? undefined : mode }, { replace: true });
  };

  const handleSelectedTypesChange = (types: BbvaEntryType[]) => {
    setSearchParams({ types: types.length > 0 ? types.join(",") : "none" }, { replace: true });
  };

  const handleVatFilterChange = (vat: VatStatusFilter) => {
    setSearchParams({ vat: vat === "all" ? undefined : vat }, { replace: true });
  };

  const handleCategoryFilterChange = (cat: ExpenseCategoryFilter) => {
    setSearchParams({ cat: cat === "all" ? undefined : cat }, { replace: true });
  };

  const handleSelectCategoryFromBreakdown = (category: BbvaExpenseCategory) => {
    const extraTypes: BbvaEntryType[] = [];
    if (category === "personal") extraTypes.push("salary-payment", "social-security-payment");
    if (category === "impuestos") extraTypes.push("tax-payment");
    setSearchParams(
      {
        view: "gastos",
        cat: category,
        ...(extraTypes.length > 0
          ? { types: Array.from(new Set([...(urlSelectedTypes() ?? []), ...extraTypes])).join(",") }
          : {}),
      },
      { replace: true },
    );
  };

  createEffect(() => {
    const { fromMs, toMs } = period();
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
    <div class="flex h-full flex-col overflow-hidden bg-[#eeeeee]">
      {/* Sticky Header & Global Quarter Filter Bar */}
      <div class="shrink-0 border-b border-stone-200/90 bg-white px-5 py-4 shadow-2xs">
        <div class="mx-auto max-w-7xl space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-lg font-bold tracking-tight text-stone-950">Trimestres y BBVA</h1>
              <p class="text-xs text-stone-500">
                Selecciona uno o varios trimestres para revisar gastos BBVA, IVA y beneficios
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Show when={period().periodLabel}>
                <span class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700">
                  {period().periodLabel}
                </span>
              </Show>
              <span
                class={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  selectedIds().length === 1
                    ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {selectedIds().length === 1
                  ? "1 trimestre · Emisión habilitada"
                  : `${selectedIds().length} trimestres · Modo consulta`}
              </span>
              <div class="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1">
                <select
                  aria-label="Año del informe anual"
                  value={reportYear()}
                  onChange={(e) => setReportYear(Number(e.currentTarget.value))}
                  class="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-stone-800 focus:outline-none"
                >
                  <For each={reportYearOptions()}>
                    {(yr) => <option value={yr}>{yr}</option>}
                  </For>
                </select>
                <button
                  type="button"
                  disabled={downloadingReport()}
                  onClick={() => void handleDownloadAnnualReport()}
                  class="cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloadingReport() ? "Generando PDF..." : "Informe anual (PDF)"}
                </button>
              </div>
            </div>
          </div>

          <Show when={reportError()}>
            {(msg) => (
              <p
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {msg()}
              </p>
            )}
          </Show>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <QuarterSelectorBar
              options={quarterOptions}
              selectedIds={selectedIds()}
              onToggleQuarter={handleToggleQuarter}
              onSelectSingle={handleSelectSingle}
            />

            <div class="flex flex-wrap gap-1" role="tablist" aria-label="Secciones de trimestres">
              <For each={TABS}>
                {(tab) => {
                  const active = () => activeTab() === tab.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active()}
                      onClick={() => handleSelectTab(tab.id)}
                      class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active()
                          ? "bg-[#56ab29] text-white shadow-2xs"
                          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                }}
              </For>
            </div>
          </div>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div class="min-h-0 flex-1 overflow-y-auto p-5">
        <div class="mx-auto max-w-7xl space-y-5">
          <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div class="lg:col-span-7">
              <BbvaExpensesPanel
                adminClient={props.adminClient}
                entries={bbvaEntries()}
                loading={loadingBbva()}
                error={bbvaError()}
                periodLabel={period().periodLabel}
                fromMs={period().fromMs}
                toMs={period().toMs}
                apiBaseUrl={props.apiBaseUrl}
                getBearerToken={props.getBearerToken}
                viewMode={panelViewMode()}
                onViewModeChange={handleViewModeChange}
                selectedTypes={urlSelectedTypes()}
                onSelectedTypesChange={handleSelectedTypesChange}
                vatFilter={urlVatFilter()}
                onVatFilterChange={handleVatFilterChange}
                categoryFilter={urlCategoryFilter()}
                onCategoryFilterChange={handleCategoryFilterChange}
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
            </div>

            <div class="lg:col-span-5">
              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <Switch>
                  <Match when={activeTab() === "extractos"}>
                    <BbvaUploadTab
                      apiBaseUrl={props.apiBaseUrl}
                      getBearerToken={props.getBearerToken}
                      onUploaded={() => setRefreshNonce((n) => n + 1)}
                    />
                  </Match>
                  <Match when={activeTab() === "facturas"}>
                    <QuarterBillsTab
                      adminClient={props.adminClient}
                      apiBaseUrl={props.apiBaseUrl}
                      getBearerToken={props.getBearerToken}
                      fromMs={period().fromMs}
                      toMs={period().toMs}
                      quarterKey={activeQuarterKey()}
                      periodLabel={period().periodLabel}
                      canEmit={selectedIds().length === 1}
                      refreshNonce={refreshNonce()}
                      onBillsUpdated={() => setRefreshNonce((n) => n + 1)}
                    />
                  </Match>
                  <Match when={activeTab() === "recibidas"}>
                    <SupplierInvoicesTab
                      adminClient={props.adminClient}
                      apiBaseUrl={props.apiBaseUrl}
                      getBearerToken={props.getBearerToken}
                      fromMs={period().fromMs}
                      toMs={period().toMs}
                      quarterKey={activeQuarterKey()}
                      periodLabel={period().periodLabel}
                      refreshNonce={refreshNonce()}
                      onInvoicesChanged={() => setRefreshNonce((n) => n + 1)}
                    />
                  </Match>
                  <Match when={activeTab() === "gastos"}>
                    <ExpensesBreakdownTab
                      entries={bbvaEntries()}
                      loading={loadingBbva()}
                      onSelectCategory={handleSelectCategoryFromBreakdown}
                    />
                  </Match>
                  <Match when={activeTab() === "beneficios"}>
                    <BenefitsTab
                      adminClient={props.adminClient}
                      fromMs={period().fromMs}
                      toMs={period().toMs}
                      refreshNonce={refreshNonce()}
                    />
                  </Match>
                  <Match when={activeTab() === "compara"}>
                    <QuarterCompareTab
                      adminClient={props.adminClient}
                      refreshNonce={refreshNonce()}
                    />
                  </Match>
                </Switch>
              </section>
            </div>
          </div>
        </div>
      </div>
      <VatRulesModal
        open={rulesModalOpen()}
        initialPattern={rulesModalPattern()}
        adminClient={props.adminClient}
        onClose={() => setRulesModalOpen(false)}
        onRulesChanged={() => setRefreshNonce((n) => n + 1)}
      />
    </div>
  );
}
