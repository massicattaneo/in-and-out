import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminReconciliationOverviewResponse,
  ReconciliationSuggestion,
} from "@in-and-out/domain";
import { createSignal, type Accessor } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import { formatLinkSuccessNotice } from "./reconciliationPresentation";
import {
  formatBatchAiResultNotice,
  linkSuggestedMatchesBatch,
  runBatchAiExtractionByIds,
  selectInvoicesPendingAi,
  type BatchAiExtractionResult,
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

export type RunAiForInvoiceIds = (
  invoiceIds: readonly string[],
) => Promise<BatchAiExtractionResult | null>;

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

  const runAiForInvoiceIds: RunAiForInvoiceIds = async (invoiceIds) => {
    if (runningBatchAi() || invoiceIds.length === 0) return null;
    cancelBatchAi = false;
    setRunningBatchAi(true);
    try {
      const res = await runBatchAiExtractionByIds({
        adminClient: params.getAdminClient(),
        invoiceIds,
        isCancelled: () => cancelBatchAi,
        onStatusChange: setBatchAiStatus,
      });
      params.feedback.triggerRefresh();
      return res;
    } finally {
      setRunningBatchAi(false);
      setBatchAiStatus(null);
    }
  };

  const runPendingAi = async () => {
    const ids = selectInvoicesPendingAi(params.overview()?.invoices ?? []).map((i) => i.id);
    if (ids.length === 0) return;
    params.feedback.setError(null);
    params.feedback.setNotice(null);
    const result = await runAiForInvoiceIds(ids);
    if (result) params.feedback.setNotice(formatBatchAiResultNotice(result));
  };

  return {
    extractingId,
    runningBatchAi,
    batchAiStatus,
    extractWithAi,
    runAiForInvoiceIds,
    runPendingAi,
    stopBatchAi: () => { cancelBatchAi = true; },
  };
}
