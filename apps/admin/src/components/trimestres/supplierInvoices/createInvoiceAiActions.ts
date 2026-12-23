import type { SupplierInvoice } from "@in-and-out/domain";
import { createSignal, type Accessor, type Setter } from "solid-js";
import type { SupplierInvoicesTabProps } from "../SupplierInvoicesTab";
import type { BatchAiProgress } from "./invoiceFormatting";

async function runBatchAiQueue(params: {
  queue: SupplierInvoice[];
  props: SupplierInvoicesTabProps;
  isCancelled: () => boolean;
  setExtractingAiId: Setter<string | null>;
  setBatchAiProgress: Setter<BatchAiProgress | null>;
  setError: Setter<string | null>;
}) {
  let succeeded = 0;
  let failed = 0;
  let lastError: string | null = null;
  const total = params.queue.length;

  params.setBatchAiProgress({
    current: 0,
    total,
    succeeded: 0,
    failed: 0,
    done: false,
    cancelled: false,
  });

  for (let i = 0; i < total; i += 1) {
    if (params.isCancelled()) break;
    const inv = params.queue[i]!;
    params.setExtractingAiId(inv.id);
    params.setBatchAiProgress({
      current: i + 1,
      total,
      succeeded,
      failed,
      done: false,
      cancelled: false,
    });
    try {
      await params.props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: inv.id });
      succeeded += 1;
    } catch (err) {
      failed += 1;
      lastError = err instanceof Error ? err.message : "Error al extraer factura con IA.";
    }
  }

  params.setExtractingAiId(null);
  params.setBatchAiProgress({
    current: succeeded + failed,
    total,
    succeeded,
    failed,
    done: true,
    cancelled: params.isCancelled(),
  });
  if (lastError && succeeded === 0) params.setError(lastError);
}

export function createInvoiceAiActions(params: {
  props: SupplierInvoicesTabProps;
  pendingWithPdf: Accessor<SupplierInvoice[]>;
  notifyChanged: () => void;
  setError: Setter<string | null>;
}) {
  const [extractingAiId, setExtractingAiId] = createSignal<string | null>(null);
  const [batchAiProgress, setBatchAiProgress] = createSignal<BatchAiProgress | null>(null);
  let cancelBatchAi = false;

  const extractWithAi = async (invoiceId: string) => {
    if (extractingAiId()) return;
    setExtractingAiId(invoiceId);
    params.setError(null);
    try {
      await params.props.adminClient.finance.extractSupplierInvoiceWithAi.mutate({ id: invoiceId });
      params.notifyChanged();
    } catch (err) {
      params.setError(
        err instanceof Error ? err.message : "No se pudieron extraer los datos con IA.",
      );
    } finally {
      setExtractingAiId(null);
    }
  };

  const batchExtractPendingWithAi = async () => {
    const queue = params.pendingWithPdf();
    if (queue.length === 0 || extractingAiId()) return;

    cancelBatchAi = false;
    params.setError(null);
    await runBatchAiQueue({
      queue,
      props: params.props,
      isCancelled: () => cancelBatchAi,
      setExtractingAiId,
      setBatchAiProgress,
      setError: params.setError,
    });
    params.notifyChanged();
  };

  return {
    extractingAiId,
    batchAiProgress,
    extractWithAi,
    batchExtractPendingWithAi,
    stopBatchAi: () => {
      cancelBatchAi = true;
    },
  };
}
