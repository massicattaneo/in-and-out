import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminReconciliationOverviewResponse } from "@in-and-out/domain";
import { createSignal, type Accessor } from "solid-js";
import type { useFinancePeriod } from "../../../components/trimestres/FinanceShell";
import { formatLinkSuccessNotice } from "./reconciliationPresentation";
import { runBatchOcrReconciliation, uploadSupplierInvoiceFile } from "./runBatchOcrReconciliation";

type FinancePeriodState = ReturnType<typeof useFinancePeriod>;

export interface ReconciliationFeedbackChannels {
  setError: (message: string | null) => void;
  setNotice: (message: string | null) => void;
  triggerRefresh: () => void;
}

export interface SelectionBindings {
  selectedBbvaIds: Accessor<string[]>;
  selectedInvoiceIds: Accessor<string[]>;
  clearSelection: () => void;
  addSelectedInvoiceId: (invoiceId: string) => void;
}

export function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function createLinkActions(params: {
  getAdminClient: () => AdminApiClient;
  selection: SelectionBindings;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [busy, setBusy] = createSignal(false);

  const runBusyTask = async (task: () => Promise<void>, fallbackError: string) => {
    if (busy()) return;
    setBusy(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    try {
      await task();
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, fallbackError));
    } finally {
      setBusy(false);
    }
  };

  const linkSelection = async (
    bbvaIds = params.selection.selectedBbvaIds(),
    invoiceIds = params.selection.selectedInvoiceIds(),
  ) => {
    if (bbvaIds.length === 0 || invoiceIds.length === 0) return;
    await runBusyTask(async () => {
      await params.getAdminClient().finance.reconcileGroup.mutate({ bbvaIds, invoiceIds });
      params.selection.clearSelection();
      params.feedback.setNotice(formatLinkSuccessNotice(bbvaIds.length, invoiceIds.length));
    }, "No se pudo realizar la vinculación.");
  };

  const unlinkPair = async (bbvaId: string, invoiceId: string) => {
    await runBusyTask(async () => {
      await params.getAdminClient().finance.unlinkReconciliationPair.mutate({ bbvaId, invoiceId });
      params.feedback.setNotice("Vínculo eliminado.");
    }, "No se pudo desvincular.");
  };

  const markEntryNotRequired = async (entryId: string) => {
    await runBusyTask(async () => {
      await params.getAdminClient().finance.updateBbvaTax.mutate({
        id: entryId,
        invoiceNotRequired: true,
      });
    }, "No se pudo actualizar el estado del gasto.");
  };

  const requireInvoiceForEntry = async (entryId: string) => {
    await runBusyTask(async () => {
      await params.getAdminClient().finance.updateBbvaTax.mutate({
        id: entryId,
        invoiceNotRequired: false,
      });
    }, "No se pudo actualizar el estado del gasto.");
  };

  return { busy, linkSelection, unlinkPair, markEntryNotRequired, requireInvoiceForEntry };
}

export function createSingleInvoiceOcrAction(params: {
  getAdminClient: () => AdminApiClient;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [extractingId, setExtractingId] = createSignal<string | null>(null);

  const extractOcr = async (invoiceId: string) => {
    if (extractingId()) return;
    setExtractingId(invoiceId);
    params.feedback.setError(null);
    try {
      await params.getAdminClient().finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      params.feedback.setNotice("Datos extraídos con OCR.");
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(toErrorMessage(err, "No se pudo ejecutar OCR en esta factura."));
    } finally {
      setExtractingId(null);
    }
  };

  return { extractingId, extractOcr };
}

export function createBatchOcrAction(params: {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
  overview: Accessor<AdminReconciliationOverviewResponse | null>;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [runningAutoOcr, setRunningAutoOcr] = createSignal(false);
  const [autoOcrStatus, setAutoOcrStatus] = createSignal<string | null>(null);
  let cancelAutoOcr = false;

  const runOcrAndReconcile = async () => {
    if (runningAutoOcr()) return;
    cancelAutoOcr = false;
    setRunningAutoOcr(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    setAutoOcrStatus("Preparando OCR...");

    try {
      const noticeMessage = await runBatchOcrReconciliation({
        adminClient: params.getAdminClient(),
        period: params.periodState.period(),
        currentOverview: params.overview(),
        isCancelled: () => cancelAutoOcr,
        onStatusChange: setAutoOcrStatus,
      });
      params.feedback.setNotice(noticeMessage);
      params.feedback.triggerRefresh();
    } catch (err: unknown) {
      params.feedback.setError(
        toErrorMessage(err, "No se pudo completar la extracción OCR y conciliación."),
      );
    } finally {
      setRunningAutoOcr(false);
      setAutoOcrStatus(null);
    }
  };

  return {
    runningAutoOcr,
    autoOcrStatus,
    stopAutoOcr: () => {
      cancelAutoOcr = true;
    },
    runOcrAndReconcile,
  };
}

function formatMultiUploadNotice(
  createdCount: number,
  totalCount: number,
  singleFileName?: string,
): string {
  if (totalCount === 1) {
    return `Factura "${singleFileName ?? "factura.pdf"}" subida y seleccionada.`;
  }
  if (createdCount === totalCount) {
    return `${createdCount} facturas subidas y seleccionadas.`;
  }
  return `${createdCount} de ${totalCount} facturas subidas y seleccionadas.`;
}

export function createInvoiceUploadAction(params: {
  getApiBaseUrl: () => string;
  periodState: FinancePeriodState;
  addSelectedInvoiceId: (invoiceId: string) => void;
  feedback: ReconciliationFeedbackChannels;
}) {
  const [uploading, setUploading] = createSignal(false);
  const [uploadStatus, setUploadStatus] = createSignal<string | null>(null);

  const uploadInvoices = async (files: File[]) => {
    if (uploading() || files.length === 0) return;
    setUploading(true);
    params.feedback.setError(null);
    params.feedback.setNotice(null);

    const created: { id: string; fileName: string | null }[] = [];
    const failedMessages: string[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]!;
        setUploadStatus(
          files.length > 1 ? `Subiendo (${i + 1}/${files.length})...` : "Subiendo factura...",
        );
        try {
          const invoice = await uploadSupplierInvoiceFile({
            apiBaseUrl: params.getApiBaseUrl(),
            file,
            defaultDateMs: params.periodState.period().fromMs,
          });
          created.push({ id: invoice.id, fileName: invoice.fileName ?? file.name });
          params.addSelectedInvoiceId(invoice.id);
        } catch (err: unknown) {
          const msg = toErrorMessage(err, "Error al subir la factura.");
          failedMessages.push(files.length > 1 ? `${file.name}: ${msg}` : msg);
        }
      }

      if (created.length > 0) {
        params.feedback.setNotice(
          formatMultiUploadNotice(created.length, files.length, created[0]?.fileName ?? undefined),
        );
        params.feedback.triggerRefresh();
      }
      if (failedMessages.length > 0) {
        params.feedback.setError(failedMessages.join(" · "));
      }
    } finally {
      setUploading(false);
      setUploadStatus(null);
    }
  };

  return { uploading, uploadStatus, uploadInvoices };
}
