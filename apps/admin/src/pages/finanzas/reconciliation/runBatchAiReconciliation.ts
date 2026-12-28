import type { AdminApiClient } from "@in-and-out/api-client";
import type { ReconciliationSuggestion, SupplierInvoice } from "@in-and-out/domain";

export interface PeriodRange {
  fromMs: number;
  toMs: number;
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

export async function runBatchAiExtraction(params: {
  adminClient: AdminApiClient;
  invoices: readonly SupplierInvoice[];
  isCancelled: () => boolean;
  onStatusChange: (status: string) => void;
}): Promise<string> {
  let ok = 0;
  let failed = 0;

  for (let i = 0; i < params.invoices.length; i += 1) {
    if (params.isCancelled()) break;
    const invoice = params.invoices[i]!;
    params.onStatusChange(`Leyendo con IA (${i + 1}/${params.invoices.length})...`);
    try {
      await params.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoice.id });
      ok += 1;
    } catch {
      failed += 1;
    }
  }

  const prefix = params.isCancelled() ? "Lectura detenida: " : "Lectura con IA completada: ";
  const failSuffix = failed > 0 ? ` · ${failed} con error` : "";
  return `${prefix}${ok} de ${params.invoices.length} facturas leídas${failSuffix}.`;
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
