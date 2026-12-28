import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminReconciliationOverviewResponse,
  AdminUpdateSupplierInvoiceInput,
  ReconciliationSuggestion,
} from "@in-and-out/domain";
import { createSignal, type Accessor } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import {
  exportGestoriaZipArchive,
  uploadSupplierInvoiceFile,
} from "../../../components/trimestres/supplierInvoices/invoiceRequests";
import { formatLinkSuccessNotice } from "./reconciliationPresentation";
import {
  linkSuggestedMatchesBatch,
  runBatchAiExtraction,
  selectInvoicesPendingAi,
} from "./runBatchAiReconciliation";

export interface ReconciliationFeedbackChannels {
  setError: (message: string | null) => void;
  setNotice: (message: string | null) => void;
  triggerRefresh: () => void;
}

export interface SelectionBindings {
  selectedBbvaIds: Accessor<string[]>;
  selectedInvoiceIds: Accessor<string[]>;
  clearSelection: () => void;
}

export function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function createBusyRunner(feedback: ReconciliationFeedbackChannels) {
  const [busy, setBusy] = createSignal(false);
  const [batchLinkStatus, setBatchLinkStatus] = createSignal<string | null>(null);

  const runBusyTask = async (task: () => Promise<void>, fallbackError: string) => {
    if (busy()) return;
    setBusy(true);
    feedback.setError(null);
    feedback.setNotice(null);
    try {
      await task();
      feedback.triggerRefresh();
    } catch (err: unknown) {
      feedback.setError(toErrorMessage(err, fallbackError));
    } finally {
      setBusy(false);
      setBatchLinkStatus(null);
    }
  };

  return { busy, batchLinkStatus, setBatchLinkStatus, runBusyTask };
}

function formatAutoReconcileNotice(res: {
  removedDuplicates: number;
  linkedGroups: number;
}): string {
  const parts: string[] = [];
  if (res.removedDuplicates > 0) {
    parts.push(
      `${res.removedDuplicates} ${res.removedDuplicates === 1 ? "duplicado eliminado" : "duplicados eliminados"}`,
    );
  }
  if (res.linkedGroups > 0) {
    parts.push(
      `${res.linkedGroups} ${res.linkedGroups === 1 ? "cruce vinculado" : "cruces vinculados"}`,
    );
  }
  return parts.length > 0
    ? `Conciliación completada: ${parts.join(" · ")}.`
    : "Todo limpio: sin duplicados ni nuevos cruces automáticos.";
}

function createBbvaFlagActions(
  getAdminClient: () => AdminApiClient,
  runBusyTask: (task: () => Promise<void>, fallbackError: string) => Promise<void>,
) {
  const updateFlag = (
    entryId: string,
    payload: { invoiceNotRequired?: boolean; invoiceDifferenceAccepted?: boolean },
  ) =>
    runBusyTask(async () => {
      await getAdminClient().finance.updateBbvaTax.mutate({ id: entryId, ...payload });
    }, "No se pudo actualizar el estado del gasto.");

  return {
    markEntryNotRequired: (entryId: string) => updateFlag(entryId, { invoiceNotRequired: true }),
    requireInvoiceForEntry: (entryId: string) => updateFlag(entryId, { invoiceNotRequired: false }),
    acceptEntryDifference: (entryId: string) =>
      updateFlag(entryId, { invoiceDifferenceAccepted: true }),
    revertEntryDifference: (entryId: string) =>
      updateFlag(entryId, { invoiceDifferenceAccepted: false }),
  };
}

export function createLinkActions(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  selection: SelectionBindings;
  feedback: ReconciliationFeedbackChannels;
}) {
  const runner = createBusyRunner(params.feedback);

  const linkSelection = (
    bbvaIds = params.selection.selectedBbvaIds(),
    invoiceIds = params.selection.selectedInvoiceIds(),
    acceptDifference?: boolean,
  ) =>
    bbvaIds.length === 0 || invoiceIds.length === 0
      ? Promise.resolve()
      : runner.runBusyTask(async () => {
          await params.getAdminClient().finance.reconcileGroup.mutate({
            bbvaIds,
            invoiceIds,
            ...(acceptDifference ? { acceptDifference: true } : {}),
          });
          params.selection.clearSelection();
          params.feedback.setNotice(formatLinkSuccessNotice(bbvaIds.length, invoiceIds.length));
        }, "No se pudo realizar la vinculación.");

  const linkAllSuggestions = (suggestions: readonly ReconciliationSuggestion[]) =>
    suggestions.length === 0
      ? Promise.resolve()
      : runner.runBusyTask(async () => {
          const msg = await linkSuggestedMatchesBatch({
            adminClient: params.getAdminClient(),
            period: params.periodState.period(),
            suggestions,
            onStatusChange: runner.setBatchLinkStatus,
          });
          params.selection.clearSelection();
          params.feedback.setNotice(msg);
        }, "No se pudieron vincular las coincidencias.");

  const unlinkPair = (bbvaId: string, invoiceId: string) =>
    runner.runBusyTask(async () => {
      await params.getAdminClient().finance.unlinkReconciliationPair.mutate({ bbvaId, invoiceId });
      params.feedback.setNotice("Vínculo eliminado.");
    }, "No se pudo desvincular.");

  const autoReconcile = () =>
    runner.runBusyTask(async () => {
      runner.setBatchLinkStatus("Conciliando...");
      const res = await params
        .getAdminClient()
        .finance.autoReconcile.mutate(params.periodState.period());
      params.selection.clearSelection();
      params.feedback.setNotice(formatAutoReconcileNotice(res));
    }, "No se pudo completar la conciliación automática.");

  return {
    busy: runner.busy,
    batchLinkStatus: runner.batchLinkStatus,
    linkSelection,
    linkAllSuggestions,
    autoReconcile,
    unlinkPair,
    ...createBbvaFlagActions(params.getAdminClient, runner.runBusyTask),
  };
}

export function createAiExtractionActions(params: {
  getAdminClient: () => AdminApiClient;
  overview: Accessor<AdminReconciliationOverviewResponse | null>;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [extractingId, setExtractingId] = createSignal<string | null>(null);
  const [runningBatchAi, setRunningBatchAi] = createSignal(false);
  const [batchAiStatus, setBatchAiStatus] = createSignal<string | null>(null);
  let cancelBatchAi = false;

  const extractWithAi = async (invoiceId: string) => {
    if (extractingId() || runningBatchAi()) return;
    setExtractingId(invoiceId);
    params.feedback.setError(null);
    try {
      await params.getAdminClient().finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      params.feedback.setNotice("Datos extraídos con IA.");
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudo leer la factura con IA."));
    } finally {
      setExtractingId(null);
    }
  };

  const runPendingAi = async () => {
    if (runningBatchAi()) return;
    const pending = selectInvoicesPendingAi(params.overview()?.invoices ?? []);
    if (pending.length === 0) return;

    cancelBatchAi = false;
    setRunningBatchAi(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    try {
      const msg = await runBatchAiExtraction({
        adminClient: params.getAdminClient(),
        invoices: pending,
        isCancelled: () => cancelBatchAi,
        onStatusChange: setBatchAiStatus,
      });
      params.feedback.setNotice(msg);
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "Error al leer facturas pendientes con IA."));
    } finally {
      setRunningBatchAi(false);
      setBatchAiStatus(null);
    }
  };

  return {
    extractingId,
    runningBatchAi,
    batchAiStatus,
    extractWithAi,
    runPendingAi,
    stopBatchAi: () => {
      cancelBatchAi = true;
    },
  };
}

function createEmailSyncAction(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [syncingEmails, setSyncingEmails] = createSignal(false);

  const syncEmails = async () => {
    if (syncingEmails()) return;
    setSyncingEmails(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    try {
      const { fromMs, toMs } = params.periodState.period();
      const summary = await params.getAdminClient().finance.syncEmailInvoices.mutate({
        fromMs,
        toMs,
      });
      params.feedback.setNotice(
        `Emails sincronizados: ${summary.totalImported} facturas nuevas (${summary.totalScanned} correos revisados).`,
      );
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudieron sincronizar los correos."));
    } finally {
      setSyncingEmails(false);
    }
  };

  return { syncingEmails, syncEmails };
}

function createInvoiceUploadAction(params: {
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [uploading, setUploading] = createSignal(false);
  const [uploadStatus, setUploadStatus] = createSignal<string | null>(null);

  const uploadInvoices = async (files: File[], attachToInvoiceId?: string) => {
    if (uploading() || files.length === 0) return;
    setUploading(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    let okCount = 0;
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]!;
        setUploadStatus(
          files.length > 1
            ? `Subiendo y leyendo IA (${i + 1}/${files.length})...`
            : "Subiendo y leyendo con IA...",
        );
        try {
          await uploadSupplierInvoiceFile({
            apiBaseUrl: params.getApiBaseUrl(),
            file,
            defaultDateMs: params.periodState.period().fromMs,
            attachToInvoiceId: i === 0 ? attachToInvoiceId : undefined,
          });
          okCount += 1;
        } catch (err: unknown) {
          const msg = toErrorMessage(err, "Error al subir la factura.");
          failedMessages.push(files.length > 1 ? `${file.name}: ${msg}` : msg);
        }
      }

      if (okCount > 0) {
        params.feedback.setNotice(
          okCount === 1
            ? "Factura subida y procesada con IA."
            : `${okCount} facturas subidas y procesadas con IA.`,
        );
        params.feedback.triggerRefresh();
      }
      if (failedMessages.length > 0) params.feedback.setError(failedMessages.join(" · "));
    } finally {
      setUploading(false);
      setUploadStatus(null);
    }
  };

  return { uploading, uploadStatus, uploadInvoices };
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
}) {
  return {
    ...createEmailSyncAction(params),
    ...createInvoiceUploadAction(params),
    ...createZipAndSaveActions(params),
  };
}
