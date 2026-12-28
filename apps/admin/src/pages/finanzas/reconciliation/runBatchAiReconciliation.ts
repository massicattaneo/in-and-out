import type { AdminApiClient } from "@in-and-out/api-client";
import type { ReconciliationSuggestion, SupplierInvoice } from "@in-and-out/domain";

export interface PeriodRange {
  fromMs: number;
  toMs: number;
}

export interface BatchAiExtractionResult {
  ok: number;
  failed: number;
  total: number;
  cancelled: boolean;
}

export function selectInvoicesPendingAi(invoices: readonly SupplierInvoice[]): SupplierInvoice[] {
  return invoices.filter(
    (invoice) =>
      invoice.status !== "discarded" &&
      Boolean(invoice.fileId) &&
      (invoice.extractionStatus !== "parsed" ||
        invoice.totalEur === null ||
        invoice.baseEur === null),
  );
}

export async function runBatchAiExtractionByIds(params: {
  adminClient: AdminApiClient;
  invoiceIds: readonly string[];
  isCancelled: () => boolean;
  onStatusChange: (status: string) => void;
}): Promise<BatchAiExtractionResult> {
  let ok = 0;
  let failed = 0;
  const total = params.invoiceIds.length;

  for (let i = 0; i < total; i += 1) {
    if (params.isCancelled()) break;
    const invoiceId = params.invoiceIds[i]!;
    params.onStatusChange(`Leyendo con IA (${i + 1}/${total})...`);
    try {
      await params.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      ok += 1;
    } catch {
      failed += 1;
    }
  }

  return { ok, failed, total, cancelled: params.isCancelled() };
}

export function formatBatchAiResultNotice(result: BatchAiExtractionResult): string {
  const prefix = result.cancelled ? "Lectura detenida: " : "Lectura con IA completada: ";
  const pending = Math.max(0, result.total - result.ok);
  const failSuffix =
    pending > 0 ? ` · ${pending} pendientes (reintenta con «Leer con IA»)` : "";
  return `${prefix}${result.ok} de ${result.total} facturas leídas${failSuffix}.`;
}

export async function linkSuggestedMatchesBatch(params: {
  adminClient: AdminApiClient;
  period: PeriodRange;
  suggestions: readonly ReconciliationSuggestion[];
  onStatusChange: (status: string) => void;
}): Promise<string> {
  let linked = 0;
  let failed = 0;

  for (let i = 0; i < params.suggestions.length; i += 1) {
    const suggestion = params.suggestions[i]!;
    params.onStatusChange(`Vinculando (${i + 1}/${params.suggestions.length})...`);
    try {
      await params.adminClient.finance.reconcileGroup.mutate({
        bbvaIds: suggestion.bbvaIds,
        invoiceIds: suggestion.invoiceIds,
        ...(suggestion.acceptDifference ? { acceptDifference: true } : {}),
      });
      linked += 1;
    } catch {
      failed += 1;
    }
  }

  if (linked > 0) {
    await params.adminClient.finance.reclassifyBbva.mutate(params.period);
  }

  if (failed > 0) {
    return `${linked} coincidencias vinculadas (${failed} con error).`;
  }
  return `${linked} ${linked === 1 ? "coincidencia vinculada" : "coincidencias vinculadas"} automáticamente.`;
}
