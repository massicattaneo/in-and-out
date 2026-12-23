import type { AdminApiClient } from "@in-and-out/api-client";
import { createSignal } from "solid-js";
import {
  exportBbvaEntriesXlsx,
  formatReclassifySummary,
  runAutoOcrAndReconcile,
} from "./bbvaAutoReconcile";

export interface BbvaBatchActionsContext {
  getAdminClient: () => AdminApiClient;
  getFromMs: () => number;
  getToMs: () => number;
  getPeriodLabel: () => string;
  getApiBaseUrl: () => string;
  getHasEntries: () => boolean;
  getReconciledIds: () => string[];
  onReclassified: () => void;
  setActionError: (message: string | null) => void;
}

async function executeReclassifyBatch(params: {
  ctx: BbvaBatchActionsContext;
  setReclassifying: (value: boolean) => void;
  setReclassifyNotice: (value: string | null) => void;
}): Promise<void> {
  params.setReclassifying(true);
  params.ctx.setActionError(null);
  params.setReclassifyNotice(null);
  try {
    const res = await params.ctx.getAdminClient().finance.reclassifyBbva.mutate({
      fromMs: params.ctx.getFromMs(),
      toMs: params.ctx.getToMs(),
    });
    params.setReclassifyNotice(formatReclassifySummary(res));
    params.ctx.onReclassified();
  } catch (err) {
    params.ctx.setActionError(
      err instanceof Error ? err.message : "No se pudieron recalcular los movimientos BBVA.",
    );
  } finally {
    params.setReclassifying(false);
  }
}

async function executeAutoOcrBatch(params: {
  ctx: BbvaBatchActionsContext;
  shouldCancel: () => boolean;
  setRunningAutoOcr: (value: boolean) => void;
  setAutoOcrStatus: (value: string | null) => void;
  setReclassifyNotice: (value: string | null) => void;
}): Promise<void> {
  params.setRunningAutoOcr(true);
  params.ctx.setActionError(null);
  params.setReclassifyNotice(null);
  try {
    const summary = await runAutoOcrAndReconcile({
      adminClient: params.ctx.getAdminClient(),
      fromMs: params.ctx.getFromMs(),
      toMs: params.ctx.getToMs(),
      shouldCancel: params.shouldCancel,
      onStatus: params.setAutoOcrStatus,
    });
    params.setReclassifyNotice(summary);
    params.ctx.onReclassified();
  } catch (err) {
    params.ctx.setActionError(
      err instanceof Error ? err.message : "No se pudo completar la extracción OCR y conciliación.",
    );
  } finally {
    params.setRunningAutoOcr(false);
    params.setAutoOcrStatus(null);
  }
}

async function executeXlsxExportBatch(params: {
  ctx: BbvaBatchActionsContext;
  setExporting: (value: boolean) => void;
  setExportError: (value: string | null) => void;
}): Promise<void> {
  params.setExporting(true);
  params.setExportError(null);
  try {
    await exportBbvaEntriesXlsx({
      apiBaseUrl: params.ctx.getApiBaseUrl(),
      fromMs: params.ctx.getFromMs(),
      toMs: params.ctx.getToMs(),
      checkedIds: params.ctx.getReconciledIds(),
      periodLabel: params.ctx.getPeriodLabel(),
    });
  } catch (err) {
    params.setExportError(err instanceof Error ? err.message : "Error al exportar XLSX.");
  } finally {
    params.setExporting(false);
  }
}

export function createBbvaBatchActions(ctx: BbvaBatchActionsContext) {
  const [exporting, setExporting] = createSignal(false);
  const [exportError, setExportError] = createSignal<string | null>(null);
  const [reclassifying, setReclassifying] = createSignal(false);
  const [reclassifyNotice, setReclassifyNotice] = createSignal<string | null>(null);
  const [runningAutoOcr, setRunningAutoOcr] = createSignal(false);
  const [autoOcrStatus, setAutoOcrStatus] = createSignal<string | null>(null);
  let cancelAutoOcr = false;

  const handleReclassify = async () => {
    if (reclassifying()) return;
    await executeReclassifyBatch({ ctx, setReclassifying, setReclassifyNotice });
  };

  const handleRunOcrAndReconcile = async () => {
    if (runningAutoOcr()) return;
    cancelAutoOcr = false;
    await executeAutoOcrBatch({
      ctx,
      shouldCancel: () => cancelAutoOcr,
      setRunningAutoOcr,
      setAutoOcrStatus,
      setReclassifyNotice,
    });
  };

  const handleExportXlsx = async () => {
    if (exporting() || !ctx.getHasEntries()) return;
    await executeXlsxExportBatch({ ctx, setExporting, setExportError });
  };

  return {
    exporting,
    exportError,
    reclassifying,
    reclassifyNotice,
    runningAutoOcr,
    autoOcrStatus,
    cancelAutoOcrRun: () => {
      cancelAutoOcr = true;
    },
    handleReclassify,
    handleRunOcrAndReconcile,
    handleExportXlsx,
  };
}
