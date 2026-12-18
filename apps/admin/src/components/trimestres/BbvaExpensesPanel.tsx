import type { AdminApiClient } from "@in-and-out/api-client";
import {
  BBVA_DEFAULT_EXPENSE_TYPES,
  BBVA_ENTRY_TYPES,
  BBVA_EXPENSE_CATEGORIES,
  BBVA_VAT_PROFILES,
  type AdminBbvaEntry,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  BBVA_TYPE_META,
  EXPENSE_CATEGORY_META,
  formatEuro,
  formatLongDateEs,
  VAT_PROFILE_META,
  VAT_SOURCE_META,
} from "./quarterUtils";

export type BbvaPanelViewMode = "iva" | "gastos";
export type VatStatusFilter = "all" | "no_invoice" | "estimated" | "verified" | "zero";
export type ExpenseCategoryFilter = "all" | "unclassified" | BbvaExpenseCategory;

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

function suggestSupplierPattern(description: string): string {
  const cleaned = description
    .replace(/^(PA CON TARJETA|ADEUDO POR DOMICILIAC\w*|TRANSFERENCIAS?)\s*/i, "")
    .replace(/\d{4,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 32) || description.slice(0, 32).trim();
}

export function BbvaExpensesPanel(props: BbvaExpensesPanelProps) {
  const [searchText, setSearchText] = createSignal("");
  const [exporting, setExporting] = createSignal(false);
  const [exportError, setExportError] = createSignal<string | null>(null);
  const [savingId, setSavingId] = createSignal<string | null>(null);
  const [actionError, setActionError] = createSignal<string | null>(null);
  const [reclassifying, setReclassifying] = createSignal(false);
  const [reclassifyNotice, setReclassifyNotice] = createSignal<string | null>(null);
  const [runningAutoOcr, setRunningAutoOcr] = createSignal(false);
  const [autoOcrStatus, setAutoOcrStatus] = createSignal<string | null>(null);
  let cancelAutoOcr = false;

  // Inline VAT, Type & Expense Category editor state
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [draftType, setDraftType] = createSignal<BbvaEntryType>("generic-payment");
  const [draftProfile, setDraftProfile] = createSignal<BbvaVatProfile>("standard_21");
  const [draftCategory, setDraftCategory] = createSignal<BbvaExpenseCategory>("otros");
  const [draftSupplierName, setDraftSupplierName] = createSignal("");
  const [draftCustomBase, setDraftCustomBase] = createSignal("");
  const [draftCustomVat, setDraftCustomVat] = createSignal("");
  const [draftNote, setDraftNote] = createSignal("");

  const negativeEntries = createMemo(() => props.entries.filter((item) => item.amount < 0));

  const availableTypes = createMemo<BbvaEntryType[]>(() => {
    const seen = new Set<BbvaEntryType>();
    for (const item of negativeEntries()) {
      seen.add(item.type);
    }
    return Array.from(seen);
  });

  const effectiveSelectedTypes = createMemo<BbvaEntryType[]>(() => {
    const available = availableTypes();
    if (props.selectedTypes !== null) {
      return props.selectedTypes.filter((type) => available.includes(type));
    }
    const defaults = BBVA_DEFAULT_EXPENSE_TYPES.filter((type) => available.includes(type));
    return defaults.length > 0 ? defaults : available;
  });

  const entriesBySelectedTypes = createMemo(() => {
    const types = effectiveSelectedTypes();
    return negativeEntries().filter((item) => types.includes(item.type));
  });

  const availableCategories = createMemo<BbvaExpenseCategory[]>(() => {
    const seen = new Set<BbvaExpenseCategory>();
    for (const item of entriesBySelectedTypes()) {
      if (item.expenseCategory !== "otros") {
        seen.add(item.expenseCategory);
      }
    }
    return BBVA_EXPENSE_CATEGORIES.filter((cat) => seen.has(cat));
  });

  const filteredEntries = createMemo(() => {
    const q = searchText().trim().toLowerCase();
    const isIvaView = props.viewMode === "iva";
    const vf = props.vatFilter;
    const cf = props.categoryFilter;

    return entriesBySelectedTypes().filter((item) => {
      if (isIvaView) {
        if (
          vf === "no_invoice" &&
          !(item.invoiceMatchStatus === "unmatched" || item.invoiceMatchStatus === "partial")
        ) {
          return false;
        }
        if (vf === "estimated" && !(item.vatSource === "default" && !item.reconciled)) {
          return false;
        }
        if (vf === "verified" && !(item.vatSource !== "default" || item.reconciled)) {
          return false;
        }
        if (
          vf === "zero" &&
          item.vatProfile !== "exempt_0" &&
          item.vatProfile !== "intra_eu_isp" &&
          item.vatProfile !== "non_deductible"
        ) {
          return false;
        }
      } else {
        if (
          cf === "unclassified" &&
          !(item.expenseCategory === "otros" && item.expenseCategorySource === "default")
        ) {
          return false;
        }
        if (cf !== "all" && cf !== "unclassified" && item.expenseCategory !== cf) {
          return false;
        }
      }

      if (!q) return true;
      return (
        item.description.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        item.amount.toString().includes(q) ||
        BBVA_TYPE_META[item.type].label.toLowerCase().includes(q) ||
        VAT_PROFILE_META[item.vatProfile].label.toLowerCase().includes(q) ||
        EXPENSE_CATEGORY_META[item.expenseCategory].label.toLowerCase().includes(q) ||
        (item.supplierNote ?? "").toLowerCase().includes(q)
      );
    });
  });

  const filteredTotalEur = createMemo(() => {
    let sum = 0;
    for (const item of filteredEntries()) {
      sum -= item.amount;
    }
    return sum;
  });

  const filteredVatEur = createMemo(() => {
    let sum = 0;
    for (const item of filteredEntries()) {
      sum += item.vatAmountEur;
    }
    return sum;
  });

  const reconciledIds = createMemo(() =>
    negativeEntries()
      .filter((item) => item.reconciled)
      .map((item) => item.id),
  );

  const toggleType = (type: BbvaEntryType) => {
    const current = effectiveSelectedTypes();
    const next = current.includes(type) ? current.filter((t) => t !== type) : [...current, type];
    props.onSelectedTypesChange(next);
  };

  const handleToggleReconciled = async (entry: AdminBbvaEntry) => {
    if (savingId() === entry.id) return;
    setSavingId(entry.id);
    setActionError(null);
    try {
      const updated = await props.adminClient.finance.updateBbvaTax.mutate({
        id: entry.id,
        reconciled: !entry.reconciled,
      });
      props.onEntryUpdated(updated);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo guardar el estado conciliado.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const openEditor = (entry: AdminBbvaEntry) => {
    if (editingId() === entry.id) {
      setEditingId(null);
      return;
    }
    setEditingId(entry.id);
    setDraftType(entry.type);
    setDraftProfile(entry.vatProfile);
    setDraftCategory(entry.expenseCategory);
    setDraftSupplierName(entry.supplierName);
    setDraftCustomBase(entry.customBaseEur !== null ? String(entry.customBaseEur) : "");
    setDraftCustomVat(entry.customVatEur !== null ? String(entry.customVatEur) : "");
    setDraftNote(entry.supplierNote ?? "");
  };

  const handleSaveTax = async (entry: AdminBbvaEntry) => {
    if (savingId() === entry.id) return;
    setSavingId(entry.id);
    setActionError(null);
    try {
      const parsedBase = draftCustomBase().trim()
        ? Number.parseFloat(draftCustomBase().replace(",", "."))
        : null;
      const parsedVat = draftCustomVat().trim()
        ? Number.parseFloat(draftCustomVat().replace(",", "."))
        : null;

      const updated = await props.adminClient.finance.updateBbvaTax.mutate({
        id: entry.id,
        ...(draftType() !== entry.type ? { type: draftType() } : {}),
        ...(draftProfile() !== entry.vatProfile || parsedVat !== null
          ? { vatProfile: draftProfile() }
          : {}),
        ...(draftCategory() !== entry.expenseCategory ? { expenseCategory: draftCategory() } : {}),
        ...(draftSupplierName().trim() !== entry.supplierName
          ? { supplierName: draftSupplierName().trim() || null }
          : {}),
        customBaseEur: parsedBase !== null && Number.isFinite(parsedBase) ? parsedBase : null,
        customVatEur: parsedVat !== null && Number.isFinite(parsedVat) ? parsedVat : null,
        supplierNote: draftNote().trim() || null,
        reconciled: true,
      });
      props.onEntryUpdated(updated);
      setEditingId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo guardar la clasificación del gasto.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleReclassify = async () => {
    if (reclassifying()) return;
    setReclassifying(true);
    setActionError(null);
    setReclassifyNotice(null);
    try {
      const res = await props.adminClient.finance.reclassifyBbva.mutate({
        fromMs: props.fromMs,
        toMs: props.toMs,
      });
      if (res.updated === 0) {
        setReclassifyNotice(
          `Revisados ${res.scanned} movimientos: tipologías actualizadas y reglas IVA reaplicadas.`,
        );
      } else {
        const salaryPart =
          res.detectedSalaries > 0 ? ` (${res.detectedSalaries} detectados como nómina)` : "";
        setReclassifyNotice(
          `Recalculados ${res.updated} de ${res.scanned} movimientos${salaryPart}.`,
        );
      }
      props.onReclassified();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudieron recalcular los movimientos BBVA.",
      );
    } finally {
      setReclassifying(false);
    }
  };

  const handleRunOcrAndReconcile = async () => {
    if (runningAutoOcr()) return;
    cancelAutoOcr = false;
    setRunningAutoOcr(true);
    setActionError(null);
    setReclassifyNotice(null);
    setAutoOcrStatus("Analizando facturas y movimientos BBVA...");

    let ocrOk = 0;
    let ocrFailed = 0;
    let linkedGroups = 0;

    try {
      const overview = await props.adminClient.finance.reconciliationOverview.query({
        fromMs: props.fromMs,
        toMs: props.toMs,
      });

      const toExtract = overview.invoices.filter(
        (inv) =>
          inv.status !== "discarded" &&
          Boolean(inv.fileId) &&
          (inv.extractionStatus !== "parsed" || inv.totalEur === null || inv.baseEur === null),
      );

      for (let i = 0; i < toExtract.length; i += 1) {
        if (cancelAutoOcr) break;
        const inv = toExtract[i]!;
        setAutoOcrStatus(`OCR (${i + 1}/${toExtract.length})...`);
        try {
          await props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: inv.id });
          ocrOk += 1;
        } catch {
          ocrFailed += 1;
        }
      }

      if (!cancelAutoOcr) {
        setAutoOcrStatus("Buscando cruces BBVA ↔ Facturas...");
        const refreshed = await props.adminClient.finance.reconciliationOverview.query({
          fromMs: props.fromMs,
          toMs: props.toMs,
        });

        const highConfidence = refreshed.suggestions.filter((s) => s.score >= 85);
        for (let i = 0; i < highConfidence.length; i += 1) {
          if (cancelAutoOcr) break;
          const sug = highConfidence[i]!;
          setAutoOcrStatus(`Vinculando (${i + 1}/${highConfidence.length})...`);
          try {
            await props.adminClient.finance.reconcileGroup.mutate({
              bbvaIds: sug.bbvaIds,
              invoiceIds: sug.invoiceIds,
            });
            linkedGroups += 1;
          } catch {
            // Skip failed group and continue
          }
        }
      }

      setAutoOcrStatus("Recalculando IVA y clasificación BBVA...");
      await props.adminClient.finance.reclassifyBbva.mutate({
        fromMs: props.fromMs,
        toMs: props.toMs,
      });

      const finalOverview = await props.adminClient.finance.reconciliationOverview.query({
        fromMs: props.fromMs,
        toMs: props.toMs,
      });

      const prefix = cancelAutoOcr ? "Proceso detenido: " : "OCR + Conciliación completada: ";
      const ocrPart =
        toExtract.length > 0
          ? `${ocrOk}/${toExtract.length} facturas leídas con OCR${ocrFailed > 0 ? ` (${ocrFailed} errores)` : ""}`
          : "0 facturas pendientes de OCR";
      setReclassifyNotice(
        `${prefix}${ocrPart} · ${linkedGroups} cruces vinculados automáticamente · ${finalOverview.summary.unmatchedCount} salidas sin factura.`,
      );
      props.onReclassified();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la extracción OCR y conciliación.",
      );
    } finally {
      setRunningAutoOcr(false);
      setAutoOcrStatus(null);
    }
  };

  const handleResetAuto = async (entry: AdminBbvaEntry) => {
    if (savingId() === entry.id) return;
    setSavingId(entry.id);
    setActionError(null);
    try {
      const updated = await props.adminClient.finance.updateBbvaTax.mutate({
        id: entry.id,
        resetToAuto: true,
      });
      props.onEntryUpdated(updated);
      setEditingId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo restaurar el cálculo automático.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleExportXlsx = async () => {
    if (exporting() || props.entries.length === 0) return;
    setExporting(true);
    setExportError(null);
    try {
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/bbva-export`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fromMs: props.fromMs,
          toMs: props.toMs,
          checkedIds: reconciledIds(),
          periodLabel: props.periodLabel,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "No se pudo exportar el archivo XLSX.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Gastos BBVA In&Out ${props.periodLabel}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Error al exportar XLSX.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base font-semibold text-stone-900">
              {props.viewMode === "iva"
                ? "Gastos BBVA y clasificación IVA"
                : "Gastos BBVA por tipo y proveedor"}
            </h2>
            <div
              class="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
              role="group"
              aria-label="Modo de clasificación BBVA"
            >
              <button
                type="button"
                aria-pressed={props.viewMode === "iva"}
                onClick={() => props.onViewModeChange("iva")}
                class={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  props.viewMode === "iva"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Vista IVA
              </button>
              <button
                type="button"
                aria-pressed={props.viewMode === "gastos"}
                onClick={() => props.onViewModeChange("gastos")}
                class={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  props.viewMode === "gastos"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Vista Gastos
              </button>
            </div>
          </div>
          <p class="mt-0.5 text-xs text-stone-500">
            {props.viewMode === "iva"
              ? "Marca los gastos conciliados o haz clic en el perfil IVA para ajustar tipo, retención o cuota exacta."
              : "Clasifica cada gasto por categoría y proveedor para saber exactamente dónde va el dinero."}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={reclassifying() || runningAutoOcr() || props.entries.length === 0}
            onClick={() => void handleReclassify()}
            title="Re-ejecuta el detector automático (nóminas de empleadas, domiciliaciones, impuestos...) sobre el periodo seleccionado"
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {reclassifying() ? "Recalculando..." : "Recalcular"}
          </button>
          <Show
            when={runningAutoOcr()}
            fallback={
              <button
                type="button"
                disabled={reclassifying() || props.entries.length === 0}
                onClick={() => void handleRunOcrAndReconcile()}
                title="Ejecuta OCR en facturas pendientes, vincula automáticamente cruces seguros (1:1, 1:N, N:1) y recalcula BBVA"
                class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                OCR + Conciliar
              </button>
            }
          >
            <button
              type="button"
              onClick={() => {
                cancelAutoOcr = true;
              }}
              class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              Detener ({autoOcrStatus() ?? "Procesando..."})
            </button>
          </Show>
          <button
            type="button"
            onClick={() => props.onOpenRulesModal()}
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
          >
            Reglas IVA
          </button>
          <button
            type="button"
            disabled={exporting() || props.entries.length === 0}
            onClick={() => void handleExportXlsx()}
            class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {exporting() ? "Generando XLSX..." : "Descargar XLSX"}
          </button>
        </div>
      </div>

      <Show when={reclassifyNotice()}>
        {(msg) => (
          <p
            role="status"
            class="mt-3 rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-3 py-2 text-xs font-medium text-[#3d7c1c]"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={exportError() || actionError()}>
        {(msg) => (
          <p
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div class="mt-3 flex flex-col gap-2.5">
        <input
          type="search"
          aria-label="Filtrar gastos BBVA"
          placeholder="Filtrar por descripción, importe, perfil IVA o nota..."
          value={searchText()}
          onInput={(e) => setSearchText(e.currentTarget.value)}
          class="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />

        <Show when={availableTypes().length > 0}>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Tipologías BBVA">
            <For each={availableTypes()}>
              {(type) => {
                const active = () => effectiveSelectedTypes().includes(type);
                const meta = () => BBVA_TYPE_META[type];
                return (
                  <button
                    type="button"
                    aria-pressed={active()}
                    onClick={() => toggleType(type)}
                    class={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active()
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {meta().label}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>

        <Show
          when={props.viewMode === "iva"}
          fallback={
            <div
              class="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Tipo de gasto"
            >
              <button
                type="button"
                aria-pressed={props.categoryFilter === "all"}
                onClick={() => props.onCategoryFilterChange("all")}
                class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  props.categoryFilter === "all"
                    ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                    : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                }`}
              >
                Todas
              </button>
              <button
                type="button"
                aria-pressed={props.categoryFilter === "unclassified"}
                onClick={() => props.onCategoryFilterChange("unclassified")}
                class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  props.categoryFilter === "unclassified"
                    ? "bg-amber-100 text-amber-900"
                    : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                }`}
              >
                Sin clasificar
              </button>
              <For each={availableCategories()}>
                {(cat) => {
                  const meta = () => EXPENSE_CATEGORY_META[cat];
                  const active = () => props.categoryFilter === cat;
                  return (
                    <button
                      type="button"
                      aria-pressed={active()}
                      onClick={() => props.onCategoryFilterChange(cat)}
                      class={`cursor-pointer rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                        active()
                          ? meta().badgeClass
                          : "border-transparent text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                      }`}
                    >
                      {meta().shortLabel}
                    </button>
                  );
                }}
              </For>
            </div>
          }
        >
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estado IVA">
            <For
              each={
                [
                  { id: "all", label: "Todos" },
                  { id: "no_invoice", label: "Sin factura / Parcial" },
                  { id: "estimated", label: "Por revisar (Estimados)" },
                  { id: "verified", label: "Verificados / Regla" },
                  { id: "zero", label: "Sin IVA (0% / ISP)" },
                ] as const
              }
            >
              {(item) => (
                <button
                  type="button"
                  aria-pressed={props.vatFilter === item.id}
                  onClick={() => props.onVatFilterChange(item.id)}
                  class={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    props.vatFilter === item.id
                      ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                      : "text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                  }`}
                >
                  {item.label}
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-stone-200 py-2 text-xs">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-semibold text-stone-900">
            Total filtrado: <span class="text-stone-900">{formatEuro(filteredTotalEur())}</span>
          </span>
          <span class="font-semibold text-[#3d7c1c]">
            IVA soportado: {formatEuro(filteredVatEur())}
          </span>
        </div>
        <div class="flex items-center gap-3 text-stone-500">
          <span>
            {filteredEntries().length}/{entriesBySelectedTypes().length} movimientos
          </span>
          <Show when={reconciledIds().length > 0}>
            <span class="rounded-full bg-[#56ab29]/15 px-2 py-0.5 font-semibold text-[#3d7c1c]">
              Marcados: {reconciledIds().length}
            </span>
          </Show>
        </div>
      </div>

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

      <div class="mt-2 max-h-[540px] divide-y divide-stone-100 overflow-y-auto pr-1">
        <Show
          when={!props.loading}
          fallback={
            <div class="py-10 text-center text-xs text-stone-400">Cargando movimientos BBVA...</div>
          }
        >
          <Show
            when={filteredEntries().length > 0}
            fallback={
              <div class="py-10 text-center text-xs text-stone-400">
                No hay gastos BBVA que coincidan con los filtros en este periodo.
              </div>
            }
          >
            <For each={filteredEntries()}>
              {(entry) => {
                const meta = () => BBVA_TYPE_META[entry.type];
                const vatMeta = () => VAT_PROFILE_META[entry.vatProfile];
                const sourceMeta = () => VAT_SOURCE_META[entry.vatSource];
                const catMeta = () => EXPENSE_CATEGORY_META[entry.expenseCategory];
                const isEditing = () => editingId() === entry.id;
                const isBusy = () => savingId() === entry.id;

                return (
                  <div
                    class={`rounded-lg px-2 py-2.5 transition hover:bg-stone-50 ${
                      entry.reconciled ? "bg-[#56ab29]/5" : ""
                    }`}
                  >
                    <div class="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Marcar gasto ${entry.description}`}
                        checked={entry.reconciled}
                        disabled={isBusy()}
                        onChange={() => void handleToggleReconciled(entry)}
                        class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-xs font-medium text-stone-700">
                              {formatLongDateEs(entry.date)}
                            </span>
                            <span
                              class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${meta().badgeClass}`}
                            >
                              {meta().label}
                            </span>
                            <Show
                              when={props.viewMode === "iva"}
                              fallback={
                                <button
                                  type="button"
                                  onClick={() => openEditor(entry)}
                                  title="Cambiar tipo de gasto y proveedor"
                                  class={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition hover:opacity-80 ${catMeta().badgeClass}`}
                                >
                                  {catMeta().shortLabel}
                                </button>
                              }
                            >
                              <button
                                type="button"
                                onClick={() => openEditor(entry)}
                                title="Cambiar perfil IVA de este gasto"
                                class={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition hover:opacity-80 ${vatMeta().badgeClass}`}
                              >
                                {vatMeta().shortLabel}
                              </button>
                              <span
                                class={`rounded px-1.5 py-0.5 text-[10px] font-medium ${sourceMeta().badgeClass}`}
                              >
                                {sourceMeta().label}
                              </span>
                              <Show when={entry.invoiceMatchStatus === "unmatched"}>
                                <span class="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                  Sin factura
                                </span>
                              </Show>
                              <Show when={entry.invoiceMatchStatus === "partial"}>
                                <span class="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Factura parcial ({entry.linkedInvoiceIds.length})
                                </span>
                              </Show>
                              <Show when={entry.invoiceMatchStatus === "matched"}>
                                <span class="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  {entry.linkedInvoiceIds.length > 1
                                    ? `${entry.linkedInvoiceIds.length} facturas ✓`
                                    : "Factura ✓"}
                                </span>
                              </Show>
                            </Show>
                          </div>
                          <div class="text-right">
                            <span class="text-xs font-semibold text-stone-900 tabular-nums">
                              {formatEuro(entry.amount)}
                            </span>
                            <Show when={props.viewMode === "iva"}>
                              <span class="ml-2 text-[11px] font-medium text-[#3d7c1c] tabular-nums">
                                IVA {formatEuro(entry.vatAmountEur)}
                              </span>
                              <Show when={entry.irpfAmountEur > 0}>
                                <span class="ml-1.5 text-[10px] font-medium text-violet-700 tabular-nums">
                                  IRPF {formatEuro(entry.irpfAmountEur)}
                                </span>
                              </Show>
                            </Show>
                          </div>
                        </div>

                        <Show
                          when={props.viewMode === "gastos" && entry.supplierName}
                          fallback={
                            <p
                              class="mt-1 truncate text-xs text-stone-500"
                              title={entry.description}
                            >
                              {entry.description}
                            </p>
                          }
                        >
                          <p class="mt-1 truncate text-xs font-medium text-stone-800">
                            {entry.supplierName}
                            <span class="ml-2 font-normal text-stone-400">{entry.description}</span>
                          </p>
                        </Show>

                        <Show when={entry.supplierNote}>
                          {(note) => (
                            <p class="mt-0.5 text-[11px] text-stone-500 italic">Nota: {note()}</p>
                          )}
                        </Show>
                      </div>
                    </div>

                    <Show when={isEditing()}>
                      <div class="mt-2.5 ml-7 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div class="sm:col-span-1">
                            <label
                              for={`bbva-type-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Tipología BBVA
                            </label>
                            <select
                              id={`bbva-type-${entry.id}`}
                              aria-label="Tipología BBVA"
                              value={draftType()}
                              onChange={(e) => {
                                const nextType = e.currentTarget.value as BbvaEntryType;
                                setDraftType(nextType);
                                if (
                                  nextType === "salary-payment" ||
                                  nextType === "social-security-payment" ||
                                  nextType === "tax-payment"
                                ) {
                                  setDraftProfile("exempt_0");
                                }
                              }}
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            >
                              <For each={BBVA_ENTRY_TYPES}>
                                {(type) => (
                                  <option value={type}>{BBVA_TYPE_META[type].label}</option>
                                )}
                              </For>
                            </select>
                          </div>

                          <div class="sm:col-span-2">
                            <label
                              for={`bbva-profile-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Perfil fiscal IVA
                            </label>
                            <select
                              id={`bbva-profile-${entry.id}`}
                              aria-label="Perfil fiscal IVA"
                              value={draftProfile()}
                              onChange={(e) =>
                                setDraftProfile(e.currentTarget.value as BbvaVatProfile)
                              }
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            >
                              <For each={BBVA_VAT_PROFILES}>
                                {(profile) => (
                                  <option value={profile}>{VAT_PROFILE_META[profile].label}</option>
                                )}
                              </For>
                            </select>
                          </div>

                          <div class="sm:col-span-2">
                            <label
                              for={`bbva-category-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Tipo de gasto (Categoría)
                            </label>
                            <select
                              id={`bbva-category-${entry.id}`}
                              aria-label="Tipo de gasto"
                              value={draftCategory()}
                              onChange={(e) =>
                                setDraftCategory(e.currentTarget.value as BbvaExpenseCategory)
                              }
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            >
                              <For each={BBVA_EXPENSE_CATEGORIES}>
                                {(cat) => (
                                  <option value={cat}>{EXPENSE_CATEGORY_META[cat].label}</option>
                                )}
                              </For>
                            </select>
                          </div>

                          <div class="sm:col-span-1">
                            <label
                              for={`bbva-supplier-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Proveedor
                            </label>
                            <input
                              id={`bbva-supplier-${entry.id}`}
                              type="text"
                              placeholder="Nombre proveedor"
                              value={draftSupplierName()}
                              onInput={(e) => setDraftSupplierName(e.currentTarget.value)}
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              for={`bbva-base-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Base exacta € (opc.)
                            </label>
                            <input
                              id={`bbva-base-${entry.id}`}
                              type="text"
                              inputMode="decimal"
                              placeholder="Auto"
                              value={draftCustomBase()}
                              onInput={(e) => setDraftCustomBase(e.currentTarget.value)}
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              for={`bbva-vat-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              IVA exacto € (opc.)
                            </label>
                            <input
                              id={`bbva-vat-${entry.id}`}
                              type="text"
                              inputMode="decimal"
                              placeholder="Auto"
                              value={draftCustomVat()}
                              onInput={(e) => setDraftCustomVat(e.currentTarget.value)}
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              for={`bbva-note-${entry.id}`}
                              class="block text-[11px] font-medium text-stone-600"
                            >
                              Nota
                            </label>
                            <input
                              id={`bbva-note-${entry.id}`}
                              type="text"
                              placeholder="Ej: Factura mixta"
                              value={draftNote()}
                              onInput={(e) => setDraftNote(e.currentTarget.value)}
                              class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                props.onOpenRulesModal(suggestSupplierPattern(entry.description))
                              }
                              class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100"
                            >
                              Crear regla proveedor
                            </button>
                            <Show when={entry.vatSource === "manual"}>
                              <button
                                type="button"
                                disabled={isBusy()}
                                onClick={() => void handleResetAuto(entry)}
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
                              >
                                Restaurar auto
                              </button>
                            </Show>
                          </div>

                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={isBusy()}
                              onClick={() => void handleSaveTax(entry)}
                              class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
                            >
                              {isBusy() ? "Guardando..." : "Guardar IVA"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </Show>
                  </div>
                );
              }}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
