import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminUpdateSupplierInvoiceInput, SupplierInvoice } from "@in-and-out/domain";
import { createSignal } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import {
  exportGestoriaZipArchive,
  uploadSupplierInvoiceFile,
} from "../../../components/trimestres/supplierInvoices/invoiceRequests";
import {
  toErrorMessage,
  type ReconciliationFeedbackChannels,
  type RunAiForInvoiceIds,
} from "./reconciliationMutations";
import type { BatchAiExtractionResult } from "./runBatchAiReconciliation";

function formatTwoPhaseNotice(params: {
  prefix: string;
  savedCount: number;
  aiResult: BatchAiExtractionResult | null;
}): string {
  const { prefix, savedCount, aiResult } = params;
  const savedLabel =
    savedCount === 1 ? "1 factura guardada" : `${savedCount} facturas guardadas`;
  if (!aiResult || aiResult.total === 0) return `${prefix}${savedLabel}.`;

  const pending = Math.max(0, aiResult.total - aiResult.ok);
  if (pending === 0 && !aiResult.cancelled) {
    return `${prefix}${savedLabel} y ${aiResult.ok === 1 ? "leída con IA" : "leídas con IA"}.`;
  }
  return `${prefix}${savedLabel} · ${aiResult.ok} leídas con IA · ${pending} pendientes (reintenta con «Leer con IA»).`;
}

function collectUploadedIdsNeedingAi(
  saved: readonly SupplierInvoice[],
  attachToInvoiceId?: string,
): string[] {
  return Array.from(
    new Set(
      saved
        .filter(
          (inv) =>
            inv.id === attachToInvoiceId ||
            inv.extractionStatus !== "parsed" ||
            inv.totalEur === null ||
            inv.baseEur === null,
        )
        .map((inv) => inv.id),
    ),
  );
}

function createEmailSyncAction(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
  runAiForInvoiceIds: RunAiForInvoiceIds;
}) {
  const [syncingEmails, setSyncingEmails] = createSignal(false);

  const syncEmails = async () => {
    if (syncingEmails()) return;
    setSyncingEmails(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);

    let summary: {
      importedInvoiceIds: string[];
      totalImported: number;
      totalScanned: number;
      totalSkippedAlreadySynced?: number;
    } | null = null;
    try {
      const { fromMs, toMs } = params.periodState.period();
      summary = await params.getAdminClient().finance.syncEmailInvoices.mutate({ fromMs, toMs });
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudieron sincronizar los correos."));
    } finally {
      setSyncingEmails(false);
    }

    if (!summary) return;
    const importedIds = summary.importedInvoiceIds ?? [];
    const skippedSync = summary.totalSkippedAlreadySynced ?? 0;
    const skippedSuffix = skippedSync > 0 ? ` · ${skippedSync} ya sincronizados omitidos` : "";
    if (importedIds.length === 0) {
      params.feedback.setNotice(
        summary.totalScanned === 0 && skippedSync === 0
          ? "Emails al día: periodo ya sincronizado, sin correos nuevos."
          : `Emails sincronizados: 0 facturas nuevas (${summary.totalScanned} nuevos revisados${skippedSuffix}).`,
      );
      return;
    }

    const aiResult = await params.runAiForInvoiceIds(importedIds);
    params.feedback.setNotice(
      formatTwoPhaseNotice({
        prefix: `Emails sincronizados (${summary.totalScanned} nuevos${skippedSuffix}): `,
        savedCount: summary.totalImported,
        aiResult,
      }),
    );
  };

  return { syncingEmails, syncEmails };
}

async function uploadBatchFilesToDb(params: {
  files: readonly File[];
  apiBaseUrl: string;
  defaultDateMs: number;
  attachToInvoiceId?: string;
  onStatusChange: (status: string) => void;
}): Promise<{ saved: SupplierInvoice[]; failedMessages: string[] }> {
  const saved: SupplierInvoice[] = [];
  const failedMessages: string[] = [];

  for (let i = 0; i < params.files.length; i += 1) {
    const file = params.files[i]!;
    params.onStatusChange(
      params.files.length > 1
        ? `Guardando facturas (${i + 1}/${params.files.length})...`
        : "Guardando factura...",
    );
    try {
      const invoice = await uploadSupplierInvoiceFile({
        apiBaseUrl: params.apiBaseUrl,
        file,
        defaultDateMs: params.defaultDateMs,
        attachToInvoiceId: i === 0 ? params.attachToInvoiceId : undefined,
      });
      saved.push(invoice);
    } catch (err: unknown) {
      const msg = toErrorMessage(err, "Error al subir la factura.");
      failedMessages.push(params.files.length > 1 ? `${file.name}: ${msg}` : msg);
    }
  }

  return { saved, failedMessages };
}

function createInvoiceUploadAction(params: {
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
  runAiForInvoiceIds: RunAiForInvoiceIds;
}) {
  const [uploading, setUploading] = createSignal(false);
  const [uploadStatus, setUploadStatus] = createSignal<string | null>(null);

  const uploadInvoices = async (files: File[], attachToInvoiceId?: string) => {
    if (uploading() || files.length === 0) return;
    setUploading(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);

    let batchResult: { saved: SupplierInvoice[]; failedMessages: string[] };
    try {
      batchResult = await uploadBatchFilesToDb({
        files,
        apiBaseUrl: params.getApiBaseUrl(),
        defaultDateMs: params.periodState.period().fromMs,
        attachToInvoiceId,
        onStatusChange: setUploadStatus,
      });
    } finally {
      setUploading(false);
      setUploadStatus(null);
    }

    if (batchResult.failedMessages.length > 0) {
      params.feedback.setError(batchResult.failedMessages.join(" · "));
    }
    if (batchResult.saved.length === 0) return;

    params.feedback.triggerRefresh();
    const idsToScan = collectUploadedIdsNeedingAi(batchResult.saved, attachToInvoiceId);
    const aiResult = idsToScan.length > 0 ? await params.runAiForInvoiceIds(idsToScan) : null;
    params.feedback.setNotice(
      formatTwoPhaseNotice({ prefix: "", savedCount: batchResult.saved.length, aiResult }),
    );
  };

  return { uploading, uploadStatus, uploadInvoices };
}

function createRecalculateRulesAction(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [recalculatingRules, setRecalculatingRules] = createSignal(false);

  const recalculateRules = async () => {
    if (recalculatingRules()) return;
    setRecalculatingRules(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    try {
      const year = new Date(params.periodState.period().toMs).getUTCFullYear();
      const fromMs = Date.UTC(year, 0, 1, 0, 0, 0);
      const toMs = Date.UTC(year, 11, 31, 23, 59, 59, 999);
      const res = await params.getAdminClient().finance.reclassifyBbva.mutate({ fromMs, toMs });
      const salarySuffix = res.detectedSalaries > 0 ? ` (${res.detectedSalaries} nóminas)` : "";
      params.feedback.setNotice(
        `Reglas recalculadas (${year}): ${res.scanned} movimientos revisados · ${res.updated} actualizados${salarySuffix}.`,
      );
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudieron recalcular las reglas."));
    } finally {
      setRecalculatingRules(false);
    }
  };

  return { recalculatingRules, recalculateRules };
}

function createZipAndSaveActions(params: {
  getAdminClient: () => AdminApiClient;
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [exportingZip, setExportingZip] = createSignal(false);
  const [savingInvoice, setSavingInvoice] = createSignal(false);

  const exportGestoriaZip = async () => {
    if (exportingZip()) return;
    setExportingZip(true);
    params.feedback.setError(null);
    try {
      const { fromMs, toMs, periodLabel } = params.periodState.period();
      await exportGestoriaZipArchive({
        apiBaseUrl: params.getApiBaseUrl(),
        fromMs,
        toMs,
        quarterKey: params.periodState.activeQuarterKey(),
        periodLabel,
      });
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudo generar el ZIP de gestoría."));
    } finally {
      setExportingZip(false);
    }
  };

  const saveInvoiceDetails = async (input: AdminUpdateSupplierInvoiceInput) => {
    if (savingInvoice()) return false;
    setSavingInvoice(true);
    params.feedback.setError(null);
    try {
      await params.getAdminClient().finance.updateSupplierInvoice.mutate(input);
      params.feedback.setNotice(
        input.status === "discarded" ? "Factura descartada." : "Factura actualizada.",
      );
      params.feedback.triggerRefresh();
      return true;
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudo guardar la factura."));
      return false;
    } finally {
      setSavingInvoice(false);
    }
  };

  return { exportingZip, savingInvoice, exportGestoriaZip, saveInvoiceDetails };
}

export function createInvoiceOperations(params: {
  getAdminClient: () => AdminApiClient;
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
  runAiForInvoiceIds: RunAiForInvoiceIds;
}) {
  return {
    ...createEmailSyncAction(params),
    ...createInvoiceUploadAction(params),
    ...createRecalculateRulesAction(params),
    ...createZipAndSaveActions(params),
  };
}
