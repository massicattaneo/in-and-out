import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminReconciliationOverviewResponse, SupplierInvoice } from "@in-and-out/domain";
import { formatBatchOcrNotice } from "./reconciliationPresentation";

const HIGH_CONFIDENCE_SUGGESTION_SCORE = 85;

export interface PeriodRange {
  fromMs: number;
  toMs: number;
}

export interface BatchOcrReconciliationParams {
  adminClient: AdminApiClient;
  period: PeriodRange;
  currentOverview: AdminReconciliationOverviewResponse | null;
  isCancelled: () => boolean;
  onStatusChange: (status: string) => void;
}

interface OcrExtractionStats {
  ocrOk: number;
  ocrFailed: number;
}

interface SuggestionLinkingStats {
  linkedGroups: number;
  linkFailed: number;
}

function selectInvoicesPendingOcr(invoices: readonly SupplierInvoice[]): SupplierInvoice[] {
  return invoices.filter(
    (invoice) =>
      invoice.status !== "discarded" &&
      Boolean(invoice.fileId) &&
      (invoice.extractionStatus !== "parsed" ||
        invoice.totalEur === null ||
        invoice.baseEur === null),
  );
}

async function extractPendingInvoices(params: {
  adminClient: AdminApiClient;
  invoices: readonly SupplierInvoice[];
  isCancelled: () => boolean;
  onStatusChange: (status: string) => void;
}): Promise<OcrExtractionStats> {
  let ocrOk = 0;
  let ocrFailed = 0;

  for (let i = 0; i < params.invoices.length; i += 1) {
    if (params.isCancelled()) break;
    const invoice = params.invoices[i]!;
    params.onStatusChange(`OCR (${i + 1}/${params.invoices.length})...`);
    try {
      await params.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoice.id });
      ocrOk += 1;
    } catch {
      ocrFailed += 1;
    }
  }

  return { ocrOk, ocrFailed };
}

async function linkHighConfidenceSuggestions(params: {
  adminClient: AdminApiClient;
  period: PeriodRange;
  isCancelled: () => boolean;
  onStatusChange: (status: string) => void;
}): Promise<SuggestionLinkingStats> {
  if (params.isCancelled()) return { linkedGroups: 0, linkFailed: 0 };

  params.onStatusChange("Buscando cruces...");
  const refreshed = await params.adminClient.finance.reconciliationOverview.query(params.period);
  const highConfidence = refreshed.suggestions.filter(
    (suggestion) => suggestion.score >= HIGH_CONFIDENCE_SUGGESTION_SCORE,
  );

  let linkedGroups = 0;
  let linkFailed = 0;

  for (let i = 0; i < highConfidence.length; i += 1) {
    if (params.isCancelled()) break;
    const suggestion = highConfidence[i]!;
    params.onStatusChange(`Vinculando (${i + 1}/${highConfidence.length})...`);
    try {
      await params.adminClient.finance.reconcileGroup.mutate({
        bbvaIds: suggestion.bbvaIds,
        invoiceIds: suggestion.invoiceIds,
      });
      linkedGroups += 1;
    } catch {
      linkFailed += 1;
    }
  }

  return { linkedGroups, linkFailed };
}

export async function runBatchOcrReconciliation(
  params: BatchOcrReconciliationParams,
): Promise<string> {
  const overview =
    params.currentOverview ??
    (await params.adminClient.finance.reconciliationOverview.query(params.period));
  const pendingInvoices = selectInvoicesPendingOcr(overview.invoices);

  const ocrStats = await extractPendingInvoices({
    adminClient: params.adminClient,
    invoices: pendingInvoices,
    isCancelled: params.isCancelled,
    onStatusChange: params.onStatusChange,
  });

  const linkStats = await linkHighConfidenceSuggestions({
    adminClient: params.adminClient,
    period: params.period,
    isCancelled: params.isCancelled,
    onStatusChange: params.onStatusChange,
  });

  params.onStatusChange("Recalculando BBVA...");
  await params.adminClient.finance.reclassifyBbva.mutate(params.period);

  return formatBatchOcrNotice({
    cancelled: params.isCancelled(),
    totalToExtract: pendingInvoices.length,
    ocrOk: ocrStats.ocrOk,
    ocrFailed: ocrStats.ocrFailed,
    linkedGroups: linkStats.linkedGroups,
    linkFailed: linkStats.linkFailed,
  });
}

export async function uploadSupplierInvoiceFile(params: {
  apiBaseUrl: string;
  file: File;
  defaultDateMs: number;
}): Promise<SupplierInvoice> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("defaultDateMs", String(params.defaultDateMs));

  const response = await fetch(`${params.apiBaseUrl}/api/admin/finance/supplier-invoices/upload`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "No se pudo subir la factura.");
  }

  return (await response.json()) as SupplierInvoice;
}
