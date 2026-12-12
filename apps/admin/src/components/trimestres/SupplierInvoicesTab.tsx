import type { AdminApiClient } from "@in-and-out/api-client";
import {
  BBVA_VAT_PROFILES,
  type AdminEmailSyncStatusResponse,
  type AdminListSupplierInvoicesResponse,
  type AdminSyncEmailInvoicesResponse,
  type BbvaVatProfile,
  type SupplierInvoice,
  type SupplierInvoiceMailbox,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

export interface SupplierInvoicesTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  fromMs: number;
  toMs: number;
  quarterKey?: string;
  periodLabel: string;
  refreshNonce: number;
  fullWidth?: boolean;
  onInvoicesChanged: () => void;
}

type InvoiceFilterTab =
  | "all"
  | "pending_review"
  | "confirmed"
  | "unlinked"
  | "missing_attachment"
  | "discarded";

const VAT_PROFILE_LABELS: Record<BbvaVatProfile, string> = {
  standard_21: "IVA 21%",
  reduced_10: "IVA 10%",
  super_reduced_4: "IVA 4%",
  rent_21_irpf_19: "Alquiler (21% - 19% IRPF)",
  professional_21_irpf_15: "Profesional (21% - 15% IRPF)",
  intra_eu_isp: "Intracomunitaria (ISP 0%)",
  exempt_0: "Exento 0%",
  non_deductible: "No deducible",
};

const MAILBOX_LABELS: Record<SupplierInvoiceMailbox, string> = {
  facturas: "facturas@",
  info: "info@",
  manual: "Manual",
};

function formatEur(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

function formatDateEs(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function toDateInputValue(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromDateInputValue(raw: string): number | null {
  if (!raw) return null;
  const parts = raw.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!, 12, 0, 0);
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : null;
}

export function SupplierInvoicesTab(props: SupplierInvoicesTabProps) {
  const [syncStatus, setSyncStatus] = createSignal<AdminEmailSyncStatusResponse | null>(null);
  const [listData, setListData] = createSignal<AdminListSupplierInvoicesResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  const [filterTab, setFilterTab] = createSignal<InvoiceFilterTab>("pending_review");
  const [mailboxFilter, setMailboxFilter] = createSignal<SupplierInvoiceMailbox | "all">("all");
  const [selectedId, setSelectedId] = createSignal<string | null>(null);

  const [syncing, setSyncing] = createSignal(false);
  const [syncSummary, setSyncSummary] = createSignal<AdminSyncEmailInvoicesResponse | null>(null);
  const [uploading, setUploading] = createSignal(false);
  const [exportingZip, setExportingZip] = createSignal(false);
  const [savingId, setSavingId] = createSignal<string | null>(null);
  const [extractingAiId, setExtractingAiId] = createSignal<string | null>(null);
  const [batchAiProgress, setBatchAiProgress] = createSignal<{
    current: number;
    total: number;
    succeeded: number;
    failed: number;
    done: boolean;
    cancelled: boolean;
  } | null>(null);
  let cancelBatchAi = false;

  // Detail form state
  const [formSupplier, setFormSupplier] = createSignal("");
  const [formNif, setFormNif] = createSignal("");
  const [formNumber, setFormNumber] = createSignal("");
  const [formDate, setFormDate] = createSignal("");
  const [formProfile, setFormProfile] = createSignal<BbvaVatProfile>("standard_21");
  const [formBase, setFormBase] = createSignal("");
  const [formVat, setFormVat] = createSignal("");
  const [formIrpf, setFormIrpf] = createSignal("");
  const [formTotal, setFormTotal] = createSignal("");
  const [formVatLines, setFormVatLines] = createSignal<
    Array<{ rate: number; baseEur: string; vatEur: string }>
  >([]);

  // Authenticated PDF preview blob URL
  const [pdfBlobUrl, setPdfBlobUrl] = createSignal<string | null>(null);
  const [loadingPdf, setLoadingPdf] = createSignal(false);

  const [localNonce, setLocalNonce] = createSignal(0);

  // Load mailbox sync status
  createEffect(() => {
    void localNonce();
    let cancelled = false;
    void props.adminClient.finance.emailSyncStatus
      .query()
      .then((res) => {
        if (!cancelled) setSyncStatus(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  });

  // Load invoices for current period
  createEffect(() => {
    const fromMs = props.fromMs;
    const toMs = props.toMs;
    void props.refreshNonce;
    void localNonce();
    let cancelled = false;

    setLoading(true);
    setError(null);
    void props.adminClient.finance.listSupplierInvoices
      .query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setListData(res);
        // Auto-switch from pending_review to all if pending is empty and there are other items
        if (
          filterTab() === "pending_review" &&
          res.counts.pendingReview === 0 &&
          res.counts.all > 0
        ) {
          setFilterTab("all");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "No se pudieron cargar las facturas recibidas.",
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

  const filteredItems = createMemo<SupplierInvoice[]>(() => {
    const items = listData()?.items ?? [];
    const tab = filterTab();
    const mb = mailboxFilter();
    return items.filter((inv) => {
      if (mb !== "all" && inv.mailbox !== mb) return false;
      if (tab === "all") return inv.status !== "discarded";
      if (tab === "unlinked") return inv.status !== "discarded" && !inv.linkedBbvaId;
      return inv.status === tab;
    });
  });

  const selectedInvoice = createMemo<SupplierInvoice | null>(() => {
    const id = selectedId();
    if (!id) return null;
    return (listData()?.items ?? []).find((i) => i.id === id) ?? null;
  });

  // Sync form fields & PDF preview when selected invoice changes
  createEffect(() => {
    const inv = selectedInvoice();
    if (!inv) {
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    setFormSupplier(inv.supplierName ?? inv.fromName ?? "");
    setFormNif(inv.supplierNif ?? "");
    setFormNumber(inv.invoiceNumber ?? "");
    setFormDate(toDateInputValue(inv.invoiceDateMs ?? inv.emailDateMs));
    setFormProfile(inv.vatProfile);
    setFormBase(inv.baseEur !== null ? String(inv.baseEur) : "");
    setFormVat(inv.vatEur !== null ? String(inv.vatEur) : "");
    setFormIrpf(inv.irpfEur !== null ? String(inv.irpfEur) : "");
    setFormTotal(inv.totalEur !== null ? String(inv.totalEur) : "");
    setFormVatLines(
      inv.vatLines.map((l) => ({
        rate: l.rate,
        baseEur: String(l.baseEur),
        vatEur: String(l.vatEur),
      })),
    );

    if (!inv.fileId) {
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    setLoadingPdf(true);
    const token = props.getBearerToken();
    void fetch(`${props.apiBaseUrl}/api/admin/finance/supplier-invoices/${inv.id}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (cancelled) return;
        const nextUrl = blob ? URL.createObjectURL(blob) : null;
        setPdfBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });

    return () => {
      cancelled = true;
    };
  });

  onCleanup(() => {
    const current = pdfBlobUrl();
    if (current) URL.revokeObjectURL(current);
  });

  const handleSyncEmails = async () => {
    if (syncing()) return;
    setSyncing(true);
    setError(null);
    setSyncSummary(null);
    try {
      const res = await props.adminClient.finance.syncEmailInvoices.mutate({
        fromMs: props.fromMs,
        toMs: props.toMs,
      });
      setSyncSummary(res);
      setLocalNonce((n) => n + 1);
      props.onInvoicesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al sincronizar los correos.");
    } finally {
      setSyncing(false);
    }
  };

  const handleUploadFile = async (file: File, attachToInvoiceId?: string) => {
    if (uploading()) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (attachToInvoiceId) {
        formData.append("attachToInvoiceId", attachToInvoiceId);
      } else {
        formData.append("defaultDateMs", String(props.fromMs));
      }
      const token = props.getBearerToken();
      const response = await fetch(
        `${props.apiBaseUrl}/api/admin/finance/supplier-invoices/upload`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo subir la factura.");
      }
      const created = (await response.json()) as SupplierInvoice;
      setLocalNonce((n) => n + 1);
      setSelectedId(created.id);
      props.onInvoicesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir el archivo.");
    } finally {
      setUploading(false);
    }
  };

  const handleExportGestoriaZip = async () => {
    if (exportingZip()) return;
    setExportingZip(true);
    setError(null);
    try {
      const token = props.getBearerToken();
      const response = await fetch(
        `${props.apiBaseUrl}/api/admin/finance/supplier-invoices/export`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            fromMs: props.fromMs,
            toMs: props.toMs,
            quarterKey: props.quarterKey,
            periodLabel: props.periodLabel,
          }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el ZIP para la gestoría.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safePeriod = props.periodLabel.replace(/[^a-zA-Z0-9._-]+/g, "-") || "Trimestre";
      link.download = `Trimestre-${safePeriod}-InAndOut.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el paquete ZIP.");
    } finally {
      setExportingZip(false);
    }
  };

  const syncTotalsFromVatLines = (
    lines: Array<{ rate: number; baseEur: string; vatEur: string }>,
  ) => {
    setFormVatLines(lines);
    if (lines.length === 0) return;
    const sumBase =
      Math.round(lines.reduce((acc, l) => acc + (parseOptionalNumber(l.baseEur) ?? 0), 0) * 100) /
      100;
    const sumVat =
      Math.round(lines.reduce((acc, l) => acc + (parseOptionalNumber(l.vatEur) ?? 0), 0) * 100) /
      100;
    const irpf = parseOptionalNumber(formIrpf()) ?? 0;
    const total = Math.round(Math.max(0, sumBase + sumVat - irpf) * 100) / 100;
    setFormBase(String(sumBase));
    setFormVat(String(sumVat));
    setFormTotal(String(total));
  };

  const handleAddVatLine = () => {
    const current = formVatLines();
    const preferredOrder = [21, 10, 4, 0];
    if (current.length === 0) {
      const existingBase = parseOptionalNumber(formBase());
      const existingVat = parseOptionalNumber(formVat());
      if (existingBase !== null && existingBase > 0) {
        const inferredRate =
          existingVat !== null
            ? ([21, 10, 4, 0].find(
                (r) => Math.abs(Math.round((existingVat / existingBase) * 100) - r) <= 1,
              ) ?? 21)
            : 21;
        const nextRate = preferredOrder.find((r) => r !== inferredRate) ?? 10;
        syncTotalsFromVatLines([
          {
            rate: inferredRate,
            baseEur: String(existingBase),
            vatEur: String(existingVat ?? Math.round(existingBase * inferredRate) / 100),
          },
          { rate: nextRate, baseEur: "0", vatEur: "0" },
        ]);
        return;
      }
      syncTotalsFromVatLines([
        { rate: 21, baseEur: "0", vatEur: "0" },
        { rate: 10, baseEur: "0", vatEur: "0" },
      ]);
      return;
    }

    const used = new Set(current.map((l) => l.rate));
    const nextRate = preferredOrder.find((r) => !used.has(r)) ?? 0;
    syncTotalsFromVatLines([...current, { rate: nextRate, baseEur: "0", vatEur: "0" }]);
  };

  const handleUpdateVatLine = (
    idx: number,
    patch: Partial<{ rate: number; baseEur: string; vatEur: string }>,
    autoCalcVat = false,
  ) => {
    const next = formVatLines().map((line, i) => {
      if (i !== idx) return line;
      const merged = { ...line, ...patch };
      if (autoCalcVat) {
        const base = parseOptionalNumber(merged.baseEur) ?? 0;
        merged.vatEur = String(Math.round(base * (merged.rate / 100) * 100) / 100);
      }
      return merged;
    });
    syncTotalsFromVatLines(next);
  };

  const handleRemoveVatLine = (idx: number) => {
    const next = formVatLines().filter((_, i) => i !== idx);
    syncTotalsFromVatLines(next);
  };

  const handleSaveSelected = async (
    overrideStatus?: SupplierInvoice["status"],
    advanceToNextPending = false,
  ) => {
    const inv = selectedInvoice();
    if (!inv || savingId()) return;
    setSavingId(inv.id);
    setError(null);
    try {
      const parsedVatLines: SupplierInvoiceVatLine[] = formVatLines()
        .map((l) => ({
          rate: l.rate,
          baseEur: parseOptionalNumber(l.baseEur) ?? 0,
          vatEur: parseOptionalNumber(l.vatEur) ?? 0,
        }))
        .filter((l) => l.baseEur > 0 || l.vatEur > 0);

      const visibleBeforeReload = filteredItems();
      const currentIdx = visibleBeforeReload.findIndex((item) => item.id === inv.id);

      await props.adminClient.finance.updateSupplierInvoice.mutate({
        id: inv.id,
        status: overrideStatus ?? inv.status,
        supplierName: formSupplier().trim() || null,
        supplierNif: formNif().trim().toUpperCase() || null,
        invoiceNumber: formNumber().trim() || null,
        invoiceDateMs: fromDateInputValue(formDate()),
        vatProfile: formProfile(),
        baseEur: parseOptionalNumber(formBase()),
        vatEur: parseOptionalNumber(formVat()),
        irpfEur: parseOptionalNumber(formIrpf()),
        totalEur: parseOptionalNumber(formTotal()),
        vatLines: parsedVatLines,
      });
      if (advanceToNextPending) {
        const nextCandidate =
          (currentIdx >= 0 ? visibleBeforeReload[currentIdx + 1] : undefined) ??
          visibleBeforeReload.find((item) => item.id !== inv.id) ??
          null;
        setSelectedId(nextCandidate?.id ?? null);
      }
      setLocalNonce((n) => n + 1);
      props.onInvoicesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la factura.");
    } finally {
      setSavingId(null);
    }
  };

  const handleExtractWithAi = async (invoiceId: string) => {
    if (extractingAiId()) return;
    setExtractingAiId(invoiceId);
    setError(null);
    try {
      await props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      setLocalNonce((n) => n + 1);
      props.onInvoicesChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudieron extraer los datos con IA.",
      );
    } finally {
      setExtractingAiId(null);
    }
  };

  const pendingWithPdf = createMemo(() =>
    (listData()?.items ?? []).filter(
      (inv) => inv.status === "pending_review" && Boolean(inv.fileId),
    ),
  );

  const handleBatchExtractPendingWithAi = async () => {
    const queue = pendingWithPdf();
    if (queue.length === 0 || extractingAiId()) return;

    cancelBatchAi = false;
    setError(null);
    let succeeded = 0;
    let failed = 0;
    let lastError: string | null = null;

    setBatchAiProgress({
      current: 0,
      total: queue.length,
      succeeded: 0,
      failed: 0,
      done: false,
      cancelled: false,
    });

    for (let i = 0; i < queue.length; i += 1) {
      if (cancelBatchAi) break;
      const inv = queue[i]!;
      setExtractingAiId(inv.id);
      setBatchAiProgress({
        current: i + 1,
        total: queue.length,
        succeeded,
        failed,
        done: false,
        cancelled: false,
      });

      try {
        await props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: inv.id });
        succeeded += 1;
      } catch (err) {
        failed += 1;
        lastError =
          err instanceof Error ? err.message : "Error al extraer factura con IA.";
      }
    }

    setExtractingAiId(null);
    setBatchAiProgress({
      current: succeeded + failed,
      total: queue.length,
      succeeded,
      failed,
      done: true,
      cancelled: cancelBatchAi,
    });
    if (lastError && succeeded === 0) {
      setError(lastError);
    }
    setLocalNonce((n) => n + 1);
    props.onInvoicesChanged();
  };

  const handleStopBatchAi = () => {
    cancelBatchAi = true;
  };

  const handleLinkBbva = async (invoiceId: string, bbvaId: string | null) => {
    if (savingId()) return;
    setSavingId(invoiceId);
    setError(null);
    try {
      await props.adminClient.finance.updateSupplierInvoice.mutate({
        id: invoiceId,
        linkedBbvaId: bbvaId,
      });
      setLocalNonce((n) => n + 1);
      props.onInvoicesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo vincular el movimiento BBVA.");
    } finally {
      setSavingId(null);
    }
  };

  const counts = () =>
    listData()?.counts ?? {
      all: 0,
      pendingReview: 0,
      confirmed: 0,
      unlinked: 0,
      missingAttachment: 0,
      discarded: 0,
    };

  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-stone-900">Facturas recibidas (Email)</h2>
          <p class="text-[11px] text-stone-500">
            Extrae PDFs de facturas@ y info@, verifica IVA y vincula con BBVA.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={syncing()}
            onClick={() => void handleSyncEmails()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {syncing() ? "Sincronizando..." : "Sincronizar correos"}
          </button>

          <Show
            when={batchAiProgress() && !batchAiProgress()!.done}
            fallback={
              <button
                type="button"
                disabled={
                  Boolean(extractingAiId()) ||
                  pendingWithPdf().length === 0 ||
                  syncStatus()?.aiAvailable === false
                }
                title={
                  syncStatus()?.aiAvailable === false
                    ? "Configura Ollama o GEMINI_API_KEY para activar la lectura con IA"
                    : `Procesar en secuencia ${pendingWithPdf().length} facturas pendientes con PDF`
                }
                onClick={() => void handleBatchExtractPendingWithAi()}
                class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Leer pendientes con IA ({pendingWithPdf().length})
              </button>
            }
          >
            <button
              type="button"
              onClick={handleStopBatchAi}
              class="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              Detener IA ({batchAiProgress()!.current}/{batchAiProgress()!.total})
            </button>
          </Show>

          <label class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50">
            {uploading() ? "Subiendo..." : "Subir factura"}
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png"
              class="hidden"
              disabled={uploading()}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                if (file) void handleUploadFile(file);
                e.currentTarget.value = "";
              }}
            />
          </label>

          <button
            type="button"
            disabled={exportingZip()}
            onClick={() => void handleExportGestoriaZip()}
            class="cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exportingZip() ? "Generando ZIP..." : "Paquete gestoría (ZIP)"}
          </button>
        </div>
      </div>

      {/* Mailbox Status Bar */}
      <Show when={syncStatus()}>
        {(status) => (
          <div class="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-[11px]">
            <For each={status().mailboxes}>
              {(mb) => (
                <span
                  class={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ${
                    mb.configured
                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                      : "bg-stone-200/70 text-stone-600"
                  }`}
                >
                  <span
                    class={`h-1.5 w-1.5 rounded-full ${mb.configured ? "bg-emerald-500" : "bg-stone-400"}`}
                  />
                  {mb.mailbox}@ {mb.configured ? "conectada" : "no configurada"}
                </span>
              )}
            </For>
            <Show when={status().aiFallbackEnabled}>
              <span class="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-indigo-200">
                OCR IA activo
              </span>
            </Show>
          </div>
        )}
      </Show>

      <Show when={syncSummary()}>
        {(summary) => (
          <div class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <p class="font-semibold">
              Sincronización completada: {summary().totalImported} importadas ·{" "}
              {summary().totalScanned} escaneadas · {summary().totalSkippedDuplicate} duplicadas ·{" "}
              {summary().totalDiscardedNoise} ruido descartado.
            </p>
            <For each={summary().runs.filter((r) => Boolean(r.error))}>
              {(r) => (
                <p class="mt-1 text-[11px] text-amber-800">
                  {r.mailbox}@: {r.error}
                </p>
              )}
            </For>
          </div>
        )}
      </Show>

      <Show when={batchAiProgress()}>
        {(prog) => (
          <div
            class={`rounded-xl border px-3 py-2 text-xs ${
              prog().done
                ? "border-indigo-200 bg-indigo-50 text-indigo-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <Show
              when={prog().done}
              fallback={
                <p class="font-semibold">
                  Procesando facturas pendientes con IA: {prog().current} de {prog().total} (
                  {prog().succeeded} leídas{prog().failed > 0 ? ` · ${prog().failed} errores` : ""}
                  )...
                </p>
              }
            >
              <p class="font-semibold">
                {prog().cancelled ? "Proceso IA detenido: " : "Lectura con IA completada: "}
                {prog().succeeded} de {prog().total} facturas actualizadas
                {prog().failed > 0 ? ` · ${prog().failed} con error` : ""}.
              </p>
            </Show>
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

      {/* Filter Pills */}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1">
          <For
            each={
              [
                { id: "pending_review", label: "Pendientes", count: counts().pendingReview },
                { id: "confirmed", label: "Confirmadas", count: counts().confirmed },
                { id: "unlinked", label: "Sin vincular", count: counts().unlinked },
                {
                  id: "missing_attachment",
                  label: "Falta adjunto",
                  count: counts().missingAttachment,
                },
                { id: "all", label: "Todas", count: counts().all },
                { id: "discarded", label: "Descartadas", count: counts().discarded },
              ] as const
            }
          >
            {(pill) => (
              <button
                type="button"
                onClick={() => setFilterTab(pill.id)}
                class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  filterTab() === pill.id
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {pill.label} ({pill.count})
              </button>
            )}
          </For>
        </div>

        <select
          aria-label="Filtrar por casilla"
          value={mailboxFilter()}
          onChange={(e) =>
            setMailboxFilter(e.currentTarget.value as SupplierInvoiceMailbox | "all")
          }
          class="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700"
        >
          <option value="all">Todas las casillas</option>
          <option value="facturas">facturas@</option>
          <option value="info">info@</option>
          <option value="manual">Manual</option>
        </select>
      </div>

      {/* Invoices List + Detail Split Layout */}
      <div class={props.fullWidth ? "grid grid-cols-1 gap-5 lg:grid-cols-12" : "space-y-4"}>
        <div class={props.fullWidth ? "lg:col-span-5" : ""}>
          <Show
            when={!loading()}
            fallback={<p class="py-6 text-center text-xs text-stone-400">Cargando facturas...</p>}
          >
            <Show
              when={filteredItems().length > 0}
              fallback={
                <div class="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-xs text-stone-500">
                  No hay facturas en esta vista para el periodo seleccionado. Pulsa{" "}
                  <strong>Sincronizar correos</strong> o sube una factura manualmente.
                </div>
              }
            >
              <div
                class={`space-y-1.5 overflow-y-auto pr-1 ${
                  props.fullWidth ? "max-h-[680px]" : "max-h-72"
                }`}
              >
                <For each={filteredItems()}>
                  {(inv) => {
                    const isSelected = () => selectedId() === inv.id;
                    return (
                      <button
                        type="button"
                        onClick={() => setSelectedId(isSelected() ? null : inv.id)}
                        class={`w-full cursor-pointer rounded-xl border p-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#56ab29]/5 ring-1 ring-[#56ab29]"
                            : "border-stone-200 bg-white hover:border-stone-300"
                        }`}
                      >
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <span class="truncate text-xs font-semibold text-stone-900">
                                {inv.supplierName || inv.fromName || inv.subject || "Sin emisor"}
                              </span>
                              <span class="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                {MAILBOX_LABELS[inv.mailbox]}
                              </span>
                              <Show when={inv.linkedBbvaId}>
                                <span class="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  BBVA ✓
                                </span>
                              </Show>
                              <Show when={inv.vatLines.length > 1}>
                                <span class="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                                  {inv.vatLines.map((l) => `${l.rate}%`).join("+")}
                                </span>
                              </Show>
                              <Show when={inv.status === "missing_attachment"}>
                                <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Falta PDF
                                </span>
                              </Show>
                            </div>
                            <p class="mt-0.5 truncate text-[11px] text-stone-500">
                              {formatDateEs(inv.invoiceDateMs ?? inv.emailDateMs)}
                              {inv.invoiceNumber ? ` · Nº ${inv.invoiceNumber}` : ""}
                              {inv.supplierNif ? ` · ${inv.supplierNif}` : ""}
                            </p>
                          </div>
                          <div class="shrink-0 text-right">
                            <p class="text-xs font-bold text-stone-900">
                              {formatEur(inv.totalEur)}
                            </p>
                            <p class="text-[10px] text-stone-500">IVA {formatEur(inv.vatEur)}</p>
                          </div>
                        </div>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </Show>
        </div>

        {/* Selected Invoice Detail & Quick Review Panel */}
        <div class={props.fullWidth ? "lg:col-span-7" : ""}>
          <Show
            when={selectedInvoice()}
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
              <div class="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <p class="truncate text-xs font-bold text-stone-900">
                      Revisión: {inv().supplierName || inv().fromName || inv().fileName || "Factura"}
                    </p>
                    <p class="truncate text-[11px] text-stone-500">
                      {inv().fromEmail || "Subida manual"} · {inv().subject}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    class="cursor-pointer rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-200"
                  >
                    Cerrar
                  </button>
                </div>

                {/* PDF Preview or Attach Missing PDF */}
                <Show
                  when={inv().fileId}
                  fallback={
                    <div class="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <span>Este correo no contenía un PDF adjunto.</span>
                      <label class="cursor-pointer rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700">
                        Adjuntar PDF
                        <input
                          type="file"
                          accept=".pdf,image/jpeg,image/png"
                          class="hidden"
                          onChange={(e) => {
                            const f = e.currentTarget.files?.[0];
                            if (f) void handleUploadFile(f, inv().id);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                    </div>
                  }
                >
                  <div class="space-y-1.5">
                    <Show
                      when={!loadingPdf() && pdfBlobUrl()}
                      fallback={
                        <div class="flex h-40 items-center justify-center rounded-lg border border-stone-200 bg-white text-xs text-stone-400">
                          Cargando vista previa PDF...
                        </div>
                      }
                    >
                      {(url) => (
                        <iframe
                          title={`Vista previa ${inv().fileName ?? "factura"}`}
                          src={url()}
                          class={`w-full rounded-lg border border-stone-200 bg-white ${
                            props.fullWidth ? "h-[420px]" : "h-60"
                          }`}
                        />
                      )}
                    </Show>
                    <Show when={pdfBlobUrl()}>
                      {(url) => (
                        <div class="flex justify-end">
                          <a
                            href={url()}
                            target="_blank"
                            rel="noreferrer"
                            class="text-[11px] font-semibold text-[#3d7c1c] hover:underline"
                          >
                            Abrir PDF en nueva pestaña ↗
                          </a>
                        </div>
                      )}
                    </Show>
                  </div>
                </Show>

                {/* Fiscal Metadata Form */}
                <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <label class="col-span-2 space-y-0.5 sm:col-span-2">
                    <span class="text-[10px] font-semibold text-stone-500">Proveedor</span>
                    <input
                      type="text"
                      value={formSupplier()}
                      onInput={(e) => setFormSupplier(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">NIF / CIF</span>
                    <input
                      type="text"
                      value={formNif()}
                      onInput={(e) => setFormNif(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs uppercase"
                    />
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">Nº Factura</span>
                    <input
                      type="text"
                      value={formNumber()}
                      onInput={(e) => setFormNumber(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5 sm:col-span-2">
                    <span class="text-[10px] font-semibold text-stone-500">Fecha factura</span>
                    <input
                      type="date"
                      value={formDate()}
                      onInput={(e) => setFormDate(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5 sm:col-span-2">
                    <span class="text-[10px] font-semibold text-stone-500">Perfil IVA</span>
                    <select
                      value={formProfile()}
                      onChange={(e) => setFormProfile(e.currentTarget.value as BbvaVatProfile)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs"
                    >
                      <For each={BBVA_VAT_PROFILES}>
                        {(profile) => <option value={profile}>{VAT_PROFILE_LABELS[profile]}</option>}
                      </For>
                    </select>
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">Base (€)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={formBase()}
                      onInput={(e) => setFormBase(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">Cuota IVA (€)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={formVat()}
                      onInput={(e) => setFormVat(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">IRPF (€)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={formIrpf()}
                      onInput={(e) => setFormIrpf(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label class="space-y-0.5">
                    <span class="text-[10px] font-semibold text-stone-500">Total (€)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={formTotal()}
                      onInput={(e) => setFormTotal(e.currentTarget.value)}
                      class="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </label>
                </div>

                {/* Multi-VAT Breakdown Section */}
                <div class="rounded-lg border border-stone-200 bg-white p-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-bold text-stone-800">
                      Desglose IVA (varios tipos)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddVatLine}
                      class="cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      + Añadir tipo IVA
                    </button>
                  </div>

                  <Show
                    when={formVatLines().length > 0}
                    fallback={
                      <p class="mt-1 text-[10px] text-stone-400">
                        Usa "+ Añadir tipo IVA" si la factura combina distintos tipos (ej. 21% +
                        10% + 0%).
                      </p>
                    }
                  >
                    <div class="mt-2 space-y-1.5">
                      <For each={formVatLines()}>
                        {(line, idx) => (
                          <div class="grid grid-cols-12 items-center gap-1.5 text-xs">
                            <select
                              aria-label={`Tipo IVA línea ${idx() + 1}`}
                              value={line.rate}
                              onChange={(e) =>
                                handleUpdateVatLine(
                                  idx(),
                                  { rate: Number(e.currentTarget.value) },
                                  true,
                                )
                              }
                              class="col-span-3 rounded-md border border-stone-200 bg-white px-1.5 py-1 text-[11px] font-semibold"
                            >
                              <option value={21}>21%</option>
                              <option value={10}>10%</option>
                              <option value={4}>4%</option>
                              <option value={0}>0% (Exento)</option>
                            </select>
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Base línea ${idx() + 1}`}
                              placeholder="Base €"
                              value={line.baseEur}
                              onInput={(e) =>
                                handleUpdateVatLine(
                                  idx(),
                                  { baseEur: e.currentTarget.value },
                                  true,
                                )
                              }
                              class="col-span-4 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px]"
                            />
                            <input
                              type="number"
                              step="0.01"
                              aria-label={`Cuota IVA línea ${idx() + 1}`}
                              placeholder="IVA €"
                              value={line.vatEur}
                              onInput={(e) =>
                                handleUpdateVatLine(
                                  idx(),
                                  { vatEur: e.currentTarget.value },
                                  false,
                                )
                              }
                              class="col-span-4 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              aria-label={`Eliminar línea ${idx() + 1}`}
                              onClick={() => handleRemoveVatLine(idx())}
                              class="col-span-1 cursor-pointer rounded-md py-1 text-center text-xs font-bold text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>

                {/* BBVA Matching Section */}
                <div class="rounded-lg border border-stone-200 bg-white p-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-bold text-stone-800">
                      Vinculación con gasto BBVA
                    </span>
                    <Show when={inv().linkedBbvaId}>
                      <button
                        type="button"
                        disabled={Boolean(savingId())}
                        onClick={() => void handleLinkBbva(inv().id, null)}
                        class="cursor-pointer text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Desvincular
                      </button>
                    </Show>
                  </div>

                  <Show
                    when={!inv().linkedBbvaId}
                    fallback={
                      <p class="mt-1 text-[11px] font-medium text-emerald-700">
                        ✓ Vinculada al movimiento BBVA. El cálculo IVA del trimestre usa esta
                        factura.
                      </p>
                    }
                  >
                    <Show
                      when={inv().suggestedBbvaMatches.length > 0}
                      fallback={
                        <p class="mt-1 text-[11px] text-stone-400">
                          Sin coincidencias automáticas en BBVA (±18 días). Ajusta importe/fecha y
                          guarda.
                        </p>
                      }
                    >
                      <div class="mt-1.5 space-y-1">
                        <For each={inv().suggestedBbvaMatches}>
                          {(match) => (
                            <div class="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-2 py-1.5 text-[11px]">
                              <div class="min-w-0 flex-1">
                                <p class="truncate font-medium text-stone-800">
                                  {match.description}
                                </p>
                                <p class="text-[10px] text-stone-500">
                                  {formatDateEs(match.date)} · {formatEur(Math.abs(match.amount))}{" "}
                                  · {match.reason}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(savingId())}
                                onClick={() => void handleLinkBbva(inv().id, match.bbvaId)}
                                class="shrink-0 cursor-pointer rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700"
                              >
                                Vincular
                              </button>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>
                  </Show>
                </div>

                {/* Action Buttons */}
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(savingId())}
                    onClick={() => void handleSaveSelected("discarded", true)}
                    class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Descartar y siguiente
                  </button>

                  <div class="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(savingId())}
                      onClick={() => void handleSaveSelected(undefined, false)}
                      class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      Guardar
                    </button>
                    <Show when={inv().fileId}>
                      <button
                        type="button"
                        disabled={
                          Boolean(extractingAiId()) || syncStatus()?.aiAvailable === false
                        }
                        title={
                          syncStatus()?.aiAvailable === false
                            ? "Configura GEMINI_API_KEY en el servidor para activar la lectura con IA"
                            : "Extraer proveedor, fechas, importes y desglose IVA con Gemini IA"
                        }
                        onClick={() => void handleExtractWithAi(inv().id)}
                        class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {extractingAiId() === inv().id ? "Leyendo con IA..." : "Leer con IA"}
                      </button>
                    </Show>
                    <button
                      type="button"
                      disabled={Boolean(savingId())}
                      onClick={() => void handleSaveSelected("confirmed", true)}
                      class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#499322]"
                    >
                      Confirmar y siguiente
                    </button>
                  </div>
                </div>
              </div>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
