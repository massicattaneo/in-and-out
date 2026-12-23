import type { AdminApiClient } from "@in-and-out/api-client";

interface ReclassifySummaryInput {
  scanned: number;
  updated: number;
  detectedSalaries: number;
}

export function formatReclassifySummary(res: ReclassifySummaryInput): string {
  if (res.updated === 0) {
    return `Revisados ${res.scanned} movimientos: tipologías actualizadas y reglas IVA reaplicadas.`;
  }
  const salaryPart =
    res.detectedSalaries > 0 ? ` (${res.detectedSalaries} detectados como nómina)` : "";
  return `Recalculados ${res.updated} de ${res.scanned} movimientos${salaryPart}.`;
}

interface PendingOcrInvoice {
  id: string;
  status: string;
  fileId?: string | null;
  extractionStatus: string;
  totalEur: number | null;
  baseEur: number | null;
}

function findInvoicesPendingOcr<T extends PendingOcrInvoice>(invoices: readonly T[]): T[] {
  return invoices.filter(
    (inv) =>
      inv.status !== "discarded" &&
      Boolean(inv.fileId) &&
      (inv.extractionStatus !== "parsed" || inv.totalEur === null || inv.baseEur === null),
  );
}

async function tryExtractInvoice(adminClient: AdminApiClient, id: string): Promise<boolean> {
  try {
    await adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id });
    return true;
  } catch {
    return false;
  }
}

async function extractPendingInvoices(params: {
  adminClient: AdminApiClient;
  invoices: readonly PendingOcrInvoice[];
  shouldCancel: () => boolean;
  onStatus: (status: string) => void;
}): Promise<{ ok: number; failed: number }> {
  let ok = 0;
  let failed = 0;

  for (let i = 0; i < params.invoices.length; i += 1) {
    if (params.shouldCancel()) break;
    const inv = params.invoices[i]!;
    params.onStatus(`OCR (${i + 1}/${params.invoices.length})...`);
    const succeeded = await tryExtractInvoice(params.adminClient, inv.id);
    if (succeeded) {
      ok += 1;
    } else {
      failed += 1;
    }
  }

  return { ok, failed };
}

interface HighConfidenceSuggestion {
  score: number;
  bbvaIds: string[];
  invoiceIds: string[];
}

async function tryReconcileSuggestion(
  adminClient: AdminApiClient,
  suggestion: HighConfidenceSuggestion,
): Promise<boolean> {
  try {
    await adminClient.finance.reconcileGroup.mutate({
      bbvaIds: suggestion.bbvaIds,
      invoiceIds: suggestion.invoiceIds,
    });
    return true;
  } catch {
    return false;
  }
}

async function reconcileHighConfidenceSuggestions(params: {
  adminClient: AdminApiClient;
  fromMs: number;
  toMs: number;
  shouldCancel: () => boolean;
  onStatus: (status: string) => void;
}): Promise<{ linked: number; failed: number }> {
  params.onStatus("Buscando cruces BBVA ↔ Facturas...");
  const refreshed = await params.adminClient.finance.reconciliationOverview.query({
    fromMs: params.fromMs,
    toMs: params.toMs,
  });

  const highConfidence = refreshed.suggestions.filter((s) => s.score >= 85);
  let linked = 0;
  let failed = 0;

  for (let i = 0; i < highConfidence.length; i += 1) {
    if (params.shouldCancel()) break;
    const suggestion = highConfidence[i]!;
    params.onStatus(`Vinculando (${i + 1}/${highConfidence.length})...`);
    const succeeded = await tryReconcileSuggestion(params.adminClient, suggestion);
    if (succeeded) {
      linked += 1;
    } else {
      failed += 1;
    }
  }

  return { linked, failed };
}

function formatAutoReconcileSummary(params: {
  cancelled: boolean;
  totalToExtract: number;
  ocrOk: number;
  ocrFailed: number;
  linkedGroups: number;
  linkFailed: number;
  unmatchedCount: number;
}): string {
  const prefix = params.cancelled ? "Proceso detenido: " : "OCR + Conciliación completada: ";
  const ocrErrorSuffix = params.ocrFailed > 0 ? ` (${params.ocrFailed} errores)` : "";
  const ocrPart =
    params.totalToExtract > 0
      ? `${params.ocrOk}/${params.totalToExtract} facturas leídas con OCR${ocrErrorSuffix}`
      : "0 facturas pendientes de OCR";
  const linkPart =
    params.linkFailed > 0
      ? `${params.linkedGroups} cruces vinculados (${params.linkFailed} errores al vincular)`
      : `${params.linkedGroups} cruces vinculados automáticamente`;
  return `${prefix}${ocrPart} · ${linkPart} · ${params.unmatchedCount} salidas sin factura.`;
}

export interface RunAutoOcrAndReconcileParams {
  adminClient: AdminApiClient;
  fromMs: number;
  toMs: number;
  shouldCancel: () => boolean;
  onStatus: (status: string) => void;
}

export async function runAutoOcrAndReconcile(
  params: RunAutoOcrAndReconcileParams,
): Promise<string> {
  params.onStatus("Analizando facturas y movimientos BBVA...");
  const overview = await params.adminClient.finance.reconciliationOverview.query({
    fromMs: params.fromMs,
    toMs: params.toMs,
  });

  const toExtract = findInvoicesPendingOcr(overview.invoices);
  const ocrResult = await extractPendingInvoices({
    adminClient: params.adminClient,
    invoices: toExtract,
    shouldCancel: params.shouldCancel,
    onStatus: params.onStatus,
  });

  const linkResult = params.shouldCancel()
    ? { linked: 0, failed: 0 }
    : await reconcileHighConfidenceSuggestions({
        adminClient: params.adminClient,
        fromMs: params.fromMs,
        toMs: params.toMs,
        shouldCancel: params.shouldCancel,
        onStatus: params.onStatus,
      });

  params.onStatus("Recalculando IVA y clasificación BBVA...");
  await params.adminClient.finance.reclassifyBbva.mutate({
    fromMs: params.fromMs,
    toMs: params.toMs,
  });

  const finalOverview = await params.adminClient.finance.reconciliationOverview.query({
    fromMs: params.fromMs,
    toMs: params.toMs,
  });

  return formatAutoReconcileSummary({
    cancelled: params.shouldCancel(),
    totalToExtract: toExtract.length,
    ocrOk: ocrResult.ok,
    ocrFailed: ocrResult.failed,
    linkedGroups: linkResult.linked,
    linkFailed: linkResult.failed,
    unmatchedCount: finalOverview.summary.unmatchedCount,
  });
}

export interface ExportBbvaXlsxParams {
  apiBaseUrl: string;
  fromMs: number;
  toMs: number;
  checkedIds: string[];
  periodLabel: string;
}

export async function exportBbvaEntriesXlsx(params: ExportBbvaXlsxParams): Promise<void> {
  const response = await fetch(`${params.apiBaseUrl}/api/admin/finance/bbva-export`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fromMs: params.fromMs,
      toMs: params.toMs,
      checkedIds: params.checkedIds,
      periodLabel: params.periodLabel,
    }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "No se pudo exportar el archivo XLSX.");
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Gastos BBVA In&Out ${params.periodLabel}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
