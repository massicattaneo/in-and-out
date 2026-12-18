import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminReconciliationOverviewResponse,
  BbvaInvoiceMatchStatus,
  ReconciliationSuggestion,
  SupplierInvoice,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { BBVA_TYPE_META, formatEuro } from "../../components/trimestres/quarterUtils";

export interface FinanceReconciliationPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

type BbvaMatchFilter = "unmatched" | "partial" | "matched" | "not_required" | "all";
type InvoiceLinkFilter = "unlinked" | "linked" | "all";

function formatShortDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const MATCH_STATUS_META: Record<
  BbvaInvoiceMatchStatus,
  { label: string; badgeClass: string }
> = {
  matched: {
    label: "Cuadrada ✓",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  partial: {
    label: "Parcial",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  unmatched: {
    label: "Sin factura",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
  },
  not_required: {
    label: "No requiere",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-500",
  },
};

const SUGGESTION_KIND_LABELS: Record<ReconciliationSuggestion["kind"], string> = {
  "1_to_1": "1:1 Exacto",
  "1_to_n": "1 BBVA → N Facturas",
  "n_to_1": "N BBVA → 1 Factura",
};

export function FinanceReconciliationPage(props: FinanceReconciliationPageProps) {
  const periodState = useFinancePeriod();
  const [refreshNonce, setRefreshNonce] = createSignal(0);

  const [data, setData] = createSignal<AdminReconciliationOverviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [extractingId, setExtractingId] = createSignal<string | null>(null);
  const [uploading, setUploading] = createSignal(false);
  const [runningAutoOcr, setRunningAutoOcr] = createSignal(false);
  const [autoOcrStatus, setAutoOcrStatus] = createSignal<string | null>(null);
  let cancelAutoOcr = false;

  const [bbvaFilter, setBbvaFilter] = createSignal<BbvaMatchFilter>("unmatched");
  const [invoiceFilter, setInvoiceFilter] = createSignal<InvoiceLinkFilter>("unlinked");
  const [bbvaSearch, setBbvaSearch] = createSignal("");
  const [invoiceSearch, setInvoiceSearch] = createSignal("");
  const [showSuggestions, setShowSuggestions] = createSignal(true);

  const [selectedBbvaIds, setSelectedBbvaIds] = createSignal<string[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = createSignal<string[]>([]);

  createEffect(() => {
    const { fromMs, toMs } = periodState.period();
    void refreshNonce();
    let cancelled = false;

    setLoading(true);
    setError(null);

    void props.adminClient.finance.reconciliationOverview
      .query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setData(res);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo cargar la conciliación entre BBVA y facturas.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  const bbvaById = createMemo(() => {
    const map = new Map<string, AdminBbvaEntry>();
    for (const entry of data()?.bbvaEntries ?? []) {
      map.set(entry.id, entry);
    }
    return map;
  });

  const invoicesById = createMemo(() => {
    const map = new Map<string, SupplierInvoice>();
    for (const inv of data()?.invoices ?? []) {
      map.set(inv.id, inv);
    }
    return map;
  });

  const filteredBbva = createMemo(() => {
    const list = data()?.bbvaEntries ?? [];
    const filter = bbvaFilter();
    const q = bbvaSearch().trim().toLowerCase();

    return list.filter((entry) => {
      if (filter !== "all" && entry.invoiceMatchStatus !== filter) return false;
      if (!q) return true;
      return (
        entry.description.toLowerCase().includes(q) ||
        entry.supplierName.toLowerCase().includes(q) ||
        Math.abs(entry.amount).toFixed(2).includes(q) ||
        (entry.supplierNote ?? "").toLowerCase().includes(q)
      );
    });
  });

  const filteredInvoices = createMemo(() => {
    const list = data()?.invoices ?? [];
    const filter = invoiceFilter();
    const q = invoiceSearch().trim().toLowerCase();

    return list.filter((inv) => {
      if (filter === "unlinked" && inv.linkedBbvaIds.length > 0) return false;
      if (filter === "linked" && inv.linkedBbvaIds.length === 0) return false;
      if (!q) return true;
      return (
        (inv.supplierName ?? "").toLowerCase().includes(q) ||
        inv.fromName.toLowerCase().includes(q) ||
        (inv.invoiceNumber ?? "").toLowerCase().includes(q) ||
        (inv.supplierNif ?? "").toLowerCase().includes(q) ||
        (inv.totalEur !== null ? inv.totalEur.toFixed(2).includes(q) : false)
      );
    });
  });

  const selectedBbvaTotalEur = createMemo(() => {
    let sum = 0;
    const map = bbvaById();
    for (const id of selectedBbvaIds()) {
      const item = map.get(id);
      if (item) sum += Math.abs(item.amount);
    }
    return Math.round(sum * 100) / 100;
  });

  const selectedInvoicesTotalEur = createMemo(() => {
    let sum = 0;
    const map = invoicesById();
    for (const id of selectedInvoiceIds()) {
      const item = map.get(id);
      if (item && typeof item.totalEur === "number") sum += item.totalEur;
    }
    return Math.round(sum * 100) / 100;
  });

  const selectionDiffEur = createMemo(
    () => Math.round((selectedBbvaTotalEur() - selectedInvoicesTotalEur()) * 100) / 100,
  );

  const toggleBbvaSelection = (id: string) => {
    setSelectedBbvaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleInvoiceSelection = (id: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleLinkSelection = async (bbvaIds = selectedBbvaIds(), invoiceIds = selectedInvoiceIds()) => {
    if (busy() || bbvaIds.length === 0 || invoiceIds.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await props.adminClient.finance.reconcileGroup.mutate({
        bbvaIds,
        invoiceIds,
      });
      setSelectedBbvaIds([]);
      setSelectedInvoiceIds([]);
      setNotice(
        `Vinculado correctamente: ${bbvaIds.length} pago${bbvaIds.length > 1 ? "s" : ""} BBVA ↔ ${invoiceIds.length} factura${invoiceIds.length > 1 ? "s" : ""}.`,
      );
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo realizar la vinculación.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkPair = async (bbvaId: string, invoiceId: string) => {
    if (busy()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await props.adminClient.finance.unlinkReconciliationPair.mutate({ bbvaId, invoiceId });
      setNotice("Vínculo eliminado.");
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo desvincular.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNotRequired = async (entry: AdminBbvaEntry, notRequired: boolean) => {
    if (busy()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await props.adminClient.finance.updateBbvaTax.mutate({
        id: entry.id,
        invoiceNotRequired: notRequired,
      });
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado del gasto.");
    } finally {
      setBusy(false);
    }
  };

  const handleExtractOcr = async (invoiceId: string) => {
    if (extractingId()) return;
    setExtractingId(invoiceId);
    setError(null);
    try {
      await props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      setNotice("Datos extraídos con OCR.");
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo ejecutar OCR en esta factura.");
    } finally {
      setExtractingId(null);
    }
  };

  const handleRunOcrAndReconcile = async () => {
    if (runningAutoOcr()) return;
    cancelAutoOcr = false;
    setRunningAutoOcr(true);
    setError(null);
    setNotice(null);
    setAutoOcrStatus("Preparando OCR...");

    let ocrOk = 0;
    let ocrFailed = 0;
    let linkedGroups = 0;

    try {
      const { fromMs, toMs } = periodState.period();
      const current =
        data() ?? (await props.adminClient.finance.reconciliationOverview.query({ fromMs, toMs }));

      const toExtract = current.invoices.filter(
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
        setAutoOcrStatus("Buscando cruces...");
        const refreshed = await props.adminClient.finance.reconciliationOverview.query({
          fromMs,
          toMs,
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
            // Continue with remaining suggestions
          }
        }
      }

      setAutoOcrStatus("Recalculando BBVA...");
      await props.adminClient.finance.reclassifyBbva.mutate({ fromMs, toMs });

      const prefix = cancelAutoOcr ? "Proceso detenido: " : "OCR + Conciliación completada: ";
      const ocrPart =
        toExtract.length > 0
          ? `${ocrOk}/${toExtract.length} facturas leídas con OCR${ocrFailed > 0 ? ` (${ocrFailed} errores)` : ""}`
          : "0 facturas pendientes de OCR";
      setNotice(`${prefix}${ocrPart} · ${linkedGroups} cruces vinculados automáticamente.`);
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la extracción OCR y conciliación.",
      );
    } finally {
      setRunningAutoOcr(false);
      setAutoOcrStatus(null);
    }
  };

  const handleUploadInvoice = async (file: File) => {
    if (uploading()) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("defaultDateMs", String(periodState.period().fromMs));
      const response = await fetch(
        `${props.apiBaseUrl}/api/admin/finance/supplier-invoices/upload`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo subir la factura.");
      }
      const created = (await response.json()) as SupplierInvoice;
      setSelectedInvoiceIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNotice(`Factura "${created.fileName ?? file.name}" subida y seleccionada.`);
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir la factura.");
    } finally {
      setUploading(false);
    }
  };

  const summary = () => data()?.summary;
  const suggestions = () => data()?.suggestions ?? [];

  return (
    <FinanceShell
      title="Conciliación BBVA ↔ Facturas"
      subtitle="Cruza pagos bancarios con una o varias facturas (1:1, 1:N, N:1) y localiza rápidamente gastos sin justificante"
      apiBaseUrl={props.apiBaseUrl}
      periodState={periodState}
      headerActions={
        <div class="flex flex-wrap items-center gap-1.5">
          <Show
            when={runningAutoOcr()}
            fallback={
              <button
                type="button"
                disabled={busy() || loading()}
                onClick={() => void handleRunOcrAndReconcile()}
                title="Ejecuta OCR en facturas pendientes, vincula automáticamente cruces seguros (1:1, 1:N, N:1) y recalcula BBVA"
                class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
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
              class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              Detener ({autoOcrStatus() ?? "Procesando..."})
            </button>
          </Show>
          <label class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50">
            {uploading() ? "Subiendo factura..." : "+ Subir factura (OCR)"}
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png"
              class="hidden"
              disabled={uploading()}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void handleUploadInvoice(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      }
    >
      {/* KPI Coverage Cards */}
      <Show when={summary()}>
        {(s) => (
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setBbvaFilter("unmatched")}
              class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                bbvaFilter() === "unmatched"
                  ? "border-rose-400 bg-rose-50 ring-1 ring-rose-300"
                  : "border-stone-200 bg-white hover:border-rose-200"
              }`}
            >
              <p class="text-[11px] font-semibold tracking-wide text-rose-700 uppercase">
                Salidas sin factura
              </p>
              <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
                {s().unmatchedCount}
              </p>
              <p class="mt-0.5 text-xs font-medium text-rose-700 tabular-nums">
                {formatEuro(s().unmatchedTotalEur)} sin justificante
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBbvaFilter("partial")}
              class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                bbvaFilter() === "partial"
                  ? "border-amber-400 bg-amber-50 ring-1 ring-amber-300"
                  : "border-stone-200 bg-white hover:border-amber-200"
              }`}
            >
              <p class="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
                Cruce parcial
              </p>
              <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
                {s().partialCount}
              </p>
              <p class="mt-0.5 text-xs font-medium text-amber-700 tabular-nums">
                Faltan {formatEuro(s().partialMissingTotalEur)} por cubrir
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBbvaFilter("matched")}
              class={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                bbvaFilter() === "matched"
                  ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-300"
                  : "border-stone-200 bg-white hover:border-emerald-200"
              }`}
            >
              <p class="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">
                Cobertura de gastos
              </p>
              <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
                {s().coveragePct.toFixed(0)}%
              </p>
              <p class="mt-0.5 text-xs text-stone-500">
                {s().matchedCount} de {s().totalOperationalExpenses} gastos cuadrados
              </p>
            </button>

            <button
              type="button"
              onClick={() => setInvoiceFilter("unlinked")}
              class="cursor-pointer rounded-2xl border border-stone-200 bg-white p-4 text-left transition hover:border-indigo-200"
            >
              <p class="text-[11px] font-semibold tracking-wide text-indigo-700 uppercase">
                Facturas sin pago BBVA
              </p>
              <p class="mt-1 text-2xl font-bold text-stone-900 tabular-nums">
                {s().unlinkedInvoicesCount}
              </p>
              <p class="mt-0.5 text-xs font-medium text-indigo-700 tabular-nums">
                {formatEuro(s().unlinkedInvoicesTotalEur)} en este periodo
              </p>
            </button>
          </div>
        )}
      </Show>

      <Show when={error()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={notice()}>
        {(msg) => (
          <p
            role="status"
            class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
          >
            {msg()}
          </p>
        )}
      </Show>

      {/* Smart 1:1 / 1:N / N:1 Suggestions */}
      <Show when={suggestions().length > 0}>
        <section class="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-indigo-950">
                Coincidencias automáticas detectadas ({suggestions().length})
              </h2>
              <p class="text-[11px] text-indigo-700">
                Incluye cruces 1:1, varios pagos para 1 factura (N:1) y 1 pago que cubre varias
                facturas (1:N).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSuggestions((v) => !v)}
              class="cursor-pointer rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              {showSuggestions() ? "Ocultar sugerencias" : "Ver sugerencias"}
            </button>
          </div>

          <Show when={showSuggestions()}>
            <div class="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
              <For each={suggestions().slice(0, 8)}>
                {(sug) => {
                  const bbvaItems = () =>
                    sug.bbvaIds
                      .map((id) => bbvaById().get(id))
                      .filter((x): x is AdminBbvaEntry => Boolean(x));
                  const invItems = () =>
                    sug.invoiceIds
                      .map((id) => invoicesById().get(id))
                      .filter((x): x is SupplierInvoice => Boolean(x));

                  return (
                    <div class="flex flex-col justify-between gap-2 rounded-xl border border-indigo-200/80 bg-white p-3 text-xs">
                      <div class="space-y-1.5">
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                          <span class="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                            {SUGGESTION_KIND_LABELS[sug.kind]}
                          </span>
                          <span class="text-[11px] font-medium text-stone-500">{sug.reason}</span>
                        </div>

                        <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          <div class="rounded-lg bg-stone-50 p-2">
                            <p class="text-[10px] font-semibold text-stone-500 uppercase">
                              BBVA ({formatEuro(sug.bbvaTotalEur)})
                            </p>
                            <For each={bbvaItems()}>
                              {(b) => (
                                <p class="mt-0.5 truncate text-[11px] text-stone-800">
                                  {formatShortDate(b.date)} · {formatEuro(Math.abs(b.amount))} ·{" "}
                                  {b.supplierName || b.description}
                                </p>
                              )}
                            </For>
                          </div>
                          <div class="rounded-lg bg-emerald-50/50 p-2">
                            <p class="text-[10px] font-semibold text-emerald-700 uppercase">
                              Facturas ({formatEuro(sug.invoicesTotalEur)})
                            </p>
                            <For each={invItems()}>
                              {(inv) => (
                                <p class="mt-0.5 truncate text-[11px] text-stone-800">
                                  {formatShortDate(inv.invoiceDateMs ?? inv.emailDateMs)} ·{" "}
                                  {formatEuro(inv.totalEur ?? 0)} ·{" "}
                                  {inv.supplierName || inv.fromName || "Sin proveedor"}
                                </p>
                              )}
                            </For>
                          </div>
                        </div>
                      </div>

                      <div class="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBbvaIds(sug.bbvaIds);
                            setSelectedInvoiceIds(sug.invoiceIds);
                          }}
                          class="cursor-pointer rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          Revisar en tabla
                        </button>
                        <button
                          type="button"
                          disabled={busy()}
                          onClick={() => void handleLinkSelection(sug.bbvaIds, sug.invoiceIds)}
                          class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
                        >
                          Vincular
                        </button>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </section>
      </Show>

      {/* Active Multi-Select Matching Bar */}
      <Show when={selectedBbvaIds().length > 0 || selectedInvoiceIds().length > 0}>
        <div class="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-900 bg-stone-900 px-4 py-3 text-white shadow-lg">
          <div class="flex flex-wrap items-center gap-3 text-xs">
            <span>
              <strong>{selectedBbvaIds().length}</strong> pago
              {selectedBbvaIds().length === 1 ? "" : "s"} BBVA:{" "}
              <strong class="tabular-nums">{formatEuro(selectedBbvaTotalEur())}</strong>
            </span>
            <span class="text-stone-400">↔</span>
            <span>
              <strong>{selectedInvoiceIds().length}</strong> factura
              {selectedInvoiceIds().length === 1 ? "" : "s"}:{" "}
              <strong class="tabular-nums">{formatEuro(selectedInvoicesTotalEur())}</strong>
            </span>
            <Show when={selectedBbvaIds().length > 0 && selectedInvoiceIds().length > 0}>
              <span
                class={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                  Math.abs(selectionDiffEur()) <= 0.5
                    ? "bg-[#56ab29] text-white"
                    : "bg-amber-400 text-stone-950"
                }`}
              >
                {Math.abs(selectionDiffEur()) <= 0.5
                  ? "Cuadrado ✓"
                  : `Diferencia: ${selectionDiffEur() > 0 ? "+" : ""}${formatEuro(selectionDiffEur())}`}
              </span>
            </Show>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedBbvaIds([]);
                setSelectedInvoiceIds([]);
              }}
              class="cursor-pointer rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-white/10"
            >
              Limpiar
            </button>
            <button
              type="button"
              disabled={
                busy() || selectedBbvaIds().length === 0 || selectedInvoiceIds().length === 0
              }
              onClick={() => void handleLinkSelection()}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy() ? "Vinculando..." : "Vincular selección"}
            </button>
          </div>
        </div>
      </Show>

      {/* Split Workspace: BBVA Outflows (Left) | Supplier Invoices (Right) */}
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT: BBVA Outflows */}
        <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-stone-900">Salidas BBVA</h2>
              <p class="text-[11px] text-stone-500">
                Selecciona uno o varios pagos para cruzarlos con facturas de la derecha.
              </p>
            </div>
            <span class="text-xs font-semibold text-stone-500 tabular-nums">
              {filteredBbva().length} movimientos
            </span>
          </div>

          <div class="mt-3 flex flex-wrap gap-1">
            <For
              each={
                [
                  { id: "unmatched", label: "Sin factura", count: summary()?.unmatchedCount ?? 0 },
                  { id: "partial", label: "Parciales", count: summary()?.partialCount ?? 0 },
                  { id: "matched", label: "Cuadradas", count: summary()?.matchedCount ?? 0 },
                  {
                    id: "not_required",
                    label: "No requiere",
                    count: summary()?.notRequiredCount ?? 0,
                  },
                  { id: "all", label: "Todas", count: data()?.bbvaEntries.length ?? 0 },
                ] as const
              }
            >
              {(pill) => (
                <button
                  type="button"
                  onClick={() => setBbvaFilter(pill.id)}
                  class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    bbvaFilter() === pill.id
                      ? "bg-stone-900 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                  }`}
                >
                  {pill.label} ({pill.count})
                </button>
              )}
            </For>
          </div>

          <input
            type="search"
            aria-label="Buscar salidas BBVA"
            placeholder="Buscar proveedor, concepto o importe..."
            value={bbvaSearch()}
            onInput={(e) => setBbvaSearch(e.currentTarget.value)}
            class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />

          <div class="mt-3 max-h-[620px] space-y-2 overflow-y-auto pr-1">
            <Show
              when={!loading()}
              fallback={
                <p class="py-10 text-center text-xs text-stone-400">Cargando movimientos BBVA...</p>
              }
            >
              <Show
                when={filteredBbva().length > 0}
                fallback={
                  <p class="rounded-xl border border-dashed border-stone-200 py-8 text-center text-xs text-stone-400">
                    No hay movimientos BBVA en esta vista.
                  </p>
                }
              >
                <For each={filteredBbva()}>
                  {(entry) => {
                    const selected = () => selectedBbvaIds().includes(entry.id);
                    const statusMeta = () => MATCH_STATUS_META[entry.invoiceMatchStatus];
                    const typeMeta = () => BBVA_TYPE_META[entry.type];
                    const linkedInvs = () =>
                      entry.linkedInvoiceIds
                        .map((id) => ({ id, inv: invoicesById().get(id) }))
                        .filter((x) => Boolean(x.id));

                    return (
                      <div
                        class={`rounded-xl border p-2.5 transition ${
                          selected()
                            ? "border-[#56ab29] bg-[#56ab29]/5 ring-1 ring-[#56ab29]"
                            : "border-stone-200 bg-white hover:border-stone-300"
                        }`}
                      >
                        <div class="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar movimiento BBVA ${entry.description}`}
                            checked={selected()}
                            onChange={() => toggleBbvaSelection(entry.id)}
                            class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
                          />
                          <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center justify-between gap-1.5">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-semibold text-stone-700">
                                  {formatShortDate(entry.date)}
                                </span>
                                <span
                                  class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusMeta().badgeClass}`}
                                >
                                  {statusMeta().label}
                                </span>
                                <span
                                  class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${typeMeta().badgeClass}`}
                                >
                                  {typeMeta().label}
                                </span>
                              </div>
                              <span class="text-xs font-bold text-stone-900 tabular-nums">
                                {formatEuro(Math.abs(entry.amount))}
                              </span>
                            </div>

                            <p class="mt-1 truncate text-xs font-medium text-stone-900">
                              {entry.supplierName || entry.description}
                            </p>
                            <Show when={entry.supplierName}>
                              <p class="truncate text-[11px] text-stone-400" title={entry.description}>
                                {entry.description}
                              </p>
                            </Show>

                            <Show when={entry.invoiceMatchStatus === "partial"}>
                              <p class="mt-1 text-[11px] font-medium text-amber-700 tabular-nums">
                                Cubierto {formatEuro(entry.linkedInvoicesTotalEur)} de{" "}
                                {formatEuro(Math.abs(entry.amount))} (dif.{" "}
                                {formatEuro(Math.abs(entry.amount) - entry.linkedInvoicesTotalEur)})
                              </p>
                            </Show>

                            {/* Linked Invoices Chips */}
                            <Show when={linkedInvs().length > 0}>
                              <div class="mt-1.5 flex flex-wrap gap-1">
                                <For each={linkedInvs()}>
                                  {({ id, inv }) => (
                                    <span class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900">
                                      <span>
                                        {inv
                                          ? `${inv.supplierName || inv.fromName || "Factura"} · ${formatEuro(inv.totalEur ?? 0)}`
                                          : `Factura #${id.slice(-6)}`}
                                      </span>
                                      <button
                                        type="button"
                                        title="Desvincular factura"
                                        disabled={busy()}
                                        onClick={() => void handleUnlinkPair(entry.id, id)}
                                        class="cursor-pointer font-bold text-rose-600 hover:text-rose-800"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  )}
                                </For>
                              </div>
                            </Show>

                            {/* Quick actions for unmatched / not_required */}
                            <div class="mt-1.5 flex flex-wrap items-center gap-2">
                              <Show when={entry.invoiceMatchStatus === "unmatched"}>
                                <button
                                  type="button"
                                  disabled={busy()}
                                  onClick={() => void handleToggleNotRequired(entry, true)}
                                  class="cursor-pointer text-[10px] font-semibold text-stone-500 hover:text-stone-800 hover:underline"
                                >
                                  Marcar "No requiere factura"
                                </button>
                              </Show>
                              <Show
                                when={
                                  entry.invoiceMatchStatus === "not_required" &&
                                  entry.invoiceNotRequired
                                }
                              >
                                <button
                                  type="button"
                                  disabled={busy()}
                                  onClick={() => void handleToggleNotRequired(entry, false)}
                                  class="cursor-pointer text-[10px] font-semibold text-indigo-600 hover:underline"
                                >
                                  Volver a exigir factura
                                </button>
                              </Show>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </Show>
            </Show>
          </div>
        </section>

        {/* RIGHT: Supplier Invoices */}
        <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-stone-900">Facturas recibidas (±30 días)</h2>
              <p class="text-[11px] text-stone-500">
                Selecciona una o varias facturas para vincularlas con los pagos BBVA marcados.
              </p>
            </div>
            <span class="text-xs font-semibold text-stone-500 tabular-nums">
              {filteredInvoices().length} facturas
            </span>
          </div>

          <div class="mt-3 flex flex-wrap gap-1">
            <For
              each={
                [
                  {
                    id: "unlinked",
                    label: "Sin vincular",
                    count: (data()?.invoices ?? []).filter((i) => i.linkedBbvaIds.length === 0)
                      .length,
                  },
                  {
                    id: "linked",
                    label: "Vinculadas",
                    count: (data()?.invoices ?? []).filter((i) => i.linkedBbvaIds.length > 0).length,
                  },
                  { id: "all", label: "Todas", count: data()?.invoices.length ?? 0 },
                ] as const
              }
            >
              {(pill) => (
                <button
                  type="button"
                  onClick={() => setInvoiceFilter(pill.id)}
                  class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    invoiceFilter() === pill.id
                      ? "bg-stone-900 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                  }`}
                >
                  {pill.label} ({pill.count})
                </button>
              )}
            </For>
          </div>

          <input
            type="search"
            aria-label="Buscar facturas recibidas"
            placeholder="Buscar proveedor, NIF, nº factura o importe..."
            value={invoiceSearch()}
            onInput={(e) => setInvoiceSearch(e.currentTarget.value)}
            class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />

          <div class="mt-3 max-h-[620px] space-y-2 overflow-y-auto pr-1">
            <Show
              when={!loading()}
              fallback={
                <p class="py-10 text-center text-xs text-stone-400">Cargando facturas...</p>
              }
            >
              <Show
                when={filteredInvoices().length > 0}
                fallback={
                  <p class="rounded-xl border border-dashed border-stone-200 py-8 text-center text-xs text-stone-400">
                    No hay facturas en esta vista.
                  </p>
                }
              >
                <For each={filteredInvoices()}>
                  {(inv) => {
                    const selected = () => selectedInvoiceIds().includes(inv.id);
                    const linkedPayments = () =>
                      inv.linkedBbvaIds.map((id) => ({ id, bbva: bbvaById().get(id) }));

                    return (
                      <div
                        class={`rounded-xl border p-2.5 transition ${
                          selected()
                            ? "border-[#56ab29] bg-[#56ab29]/5 ring-1 ring-[#56ab29]"
                            : "border-stone-200 bg-white hover:border-stone-300"
                        }`}
                      >
                        <div class="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar factura ${inv.supplierName ?? inv.fileName ?? inv.id}`}
                            checked={selected()}
                            onChange={() => toggleInvoiceSelection(inv.id)}
                            class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
                          />
                          <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center justify-between gap-1.5">
                              <div class="flex flex-wrap items-center gap-1.5">
                                <span class="truncate text-xs font-bold text-stone-900">
                                  {inv.supplierName || inv.fromName || inv.subject || "Sin emisor"}
                                </span>
                                <Show when={inv.linkedBbvaIds.length > 0}>
                                  <span class="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    {inv.linkedBbvaIds.length === 1
                                      ? "1 pago BBVA"
                                      : `${inv.linkedBbvaIds.length} pagos BBVA`}
                                  </span>
                                </Show>
                              </div>
                              <div class="text-right">
                                <span class="text-xs font-bold text-stone-900 tabular-nums">
                                  {inv.totalEur !== null ? formatEuro(inv.totalEur) : "Sin importe"}
                                </span>
                                <Show when={inv.vatEur !== null}>
                                  <span class="ml-1.5 text-[10px] text-stone-500 tabular-nums">
                                    IVA {formatEuro(inv.vatEur!)}
                                  </span>
                                </Show>
                              </div>
                            </div>

                            <p class="mt-0.5 truncate text-[11px] text-stone-500">
                              {formatShortDate(inv.invoiceDateMs ?? inv.emailDateMs)}
                              {inv.invoiceNumber ? ` · Nº ${inv.invoiceNumber}` : ""}
                              {inv.supplierNif ? ` · ${inv.supplierNif}` : ""}
                            </p>

                            {/* Linked BBVA chips */}
                            <Show when={linkedPayments().length > 0}>
                              <div class="mt-1.5 flex flex-wrap gap-1">
                                <For each={linkedPayments()}>
                                  {({ id, bbva }) => (
                                    <span class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                                      <span>
                                        {bbva
                                          ? `${formatShortDate(bbva.date)} · ${formatEuro(Math.abs(bbva.amount))}`
                                          : `BBVA #${id.slice(-6)}`}
                                      </span>
                                      <button
                                        type="button"
                                        title="Desvincular pago BBVA"
                                        disabled={busy()}
                                        onClick={() => void handleUnlinkPair(id, inv.id)}
                                        class="cursor-pointer font-bold text-rose-600 hover:text-rose-800"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  )}
                                </For>
                              </div>
                            </Show>

                            <div class="mt-1.5 flex flex-wrap items-center gap-2.5">
                              <Show when={inv.fileId}>
                                <a
                                  href={`${props.apiBaseUrl}/api/admin/finance/supplier-invoices/${inv.id}/pdf`}
                                  target="_blank"
                                  rel="noreferrer"
                                  class="text-[10px] font-semibold text-[#3d7c1c] hover:underline"
                                >
                                  Ver PDF ↗
                                </a>
                                <Show when={inv.totalEur === null || inv.extractionStatus !== "parsed"}>
                                  <button
                                    type="button"
                                    disabled={Boolean(extractingId())}
                                    onClick={() => void handleExtractOcr(inv.id)}
                                    class="cursor-pointer text-[10px] font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                                  >
                                    {extractingId() === inv.id ? "Leyendo OCR..." : "Extraer con OCR"}
                                  </button>
                                </Show>
                              </Show>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </Show>
            </Show>
          </div>
        </section>
      </div>
    </FinanceShell>
  );
}
