import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { createEffect, createSignal, type Accessor, type Setter } from "solid-js";
import type { QuarterBillsTabProps } from "../QuarterBillsTab";

export type QuarterBillsBusyAction = "related" | "emit" | "pdf" | "carryover" | null;

function parseCarryOverAmount(rawInput: string): number {
  const parsed = Number.parseFloat(rawInput.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

async function requestBillsPdfBlob(params: {
  apiBaseUrl: string;
  billNumbers: string[];
  periodLabel: string;
}): Promise<Blob> {
  const response = await fetch(`${params.apiBaseUrl}/api/admin/finance/bills-pdf`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      billNumbers: params.billNumbers,
      periodLabel: params.periodLabel,
    }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "No se pudo generar el PDF de facturas.");
  }

  return response.blob();
}

function triggerBillsPdfDownload(blob: Blob, periodLabel: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `facturas-${periodLabel.replace(/\s+/g, "-")}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function createQuarterPreviewQuery(params: {
  props: QuarterBillsTabProps;
  setCarryOverInput: Setter<string>;
  setError: Setter<string | null>;
}) {
  const [preview, setPreview] = createSignal<AdminQuarterPreviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);

  createEffect(() => {
    const fromMs = params.props.fromMs;
    const toMs = params.props.toMs;
    const quarterKey = params.props.quarterKey;
    void params.props.refreshNonce;
    let cancelled = false;

    setLoading(true);
    params.setError(null);

    void params.props.adminClient.finance.quarterPreview
      .query({ fromMs, toMs, quarterKey })
      .then((res) => {
        if (!cancelled) {
          setPreview(res);
          params.setCarryOverInput(String(res.vatSummary.carryOverCreditEur));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          params.setError(
            err instanceof Error ? err.message : "No se pudo cargar el resumen de facturas.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return { preview, loading };
}

function createSaveCarryOverAction(params: {
  props: QuarterBillsTabProps;
  carryOverInput: Accessor<string>;
  busyAction: Accessor<QuarterBillsBusyAction>;
  setBusyAction: Setter<QuarterBillsBusyAction>;
  setError: Setter<string | null>;
  setStatusMessage: Setter<string | null>;
}) {
  return async () => {
    const quarterKey = params.props.quarterKey;
    if (!quarterKey || params.busyAction()) return;
    const amount = parseCarryOverAmount(params.carryOverInput());

    params.setBusyAction("carryover");
    params.setError(null);
    params.setStatusMessage(null);
    try {
      await params.props.adminClient.finance.updateQuarterTaxSettings.mutate({
        quarterKey,
        carryOverVatCreditEur: amount,
      });
      params.setStatusMessage("IVA a compensar actualizado.");
      params.props.onBillsUpdated();
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al guardar el IVA a compensar.");
    } finally {
      params.setBusyAction(null);
    }
  };
}

function createGenerateBillsAction(params: {
  props: QuarterBillsTabProps;
  busyAction: Accessor<QuarterBillsBusyAction>;
  setBusyAction: Setter<QuarterBillsBusyAction>;
  setConfirmEmitOpen: Setter<boolean>;
  setError: Setter<string | null>;
  setStatusMessage: Setter<string | null>;
}) {
  return async (ids: string[], mode: "related" | "emit") => {
    if (ids.length === 0 || params.busyAction()) return;
    params.setBusyAction(mode);
    params.setError(null);
    params.setStatusMessage(null);
    try {
      const res = await params.props.adminClient.finance.generateBills.mutate({ ids });
      params.setConfirmEmitOpen(false);
      params.setStatusMessage(
        mode === "related"
          ? `Relacionadas actualizadas (${res.updatedEntries} movimientos).`
          : `Facturas generadas correctamente (${res.generatedBills} nuevas facturas, ${res.updatedEntries} movimientos).`,
      );
      params.props.onBillsUpdated();
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al generar las facturas.");
    } finally {
      params.setBusyAction(null);
    }
  };
}

function createDownloadBillsPdfAction(params: {
  props: QuarterBillsTabProps;
  preview: Accessor<AdminQuarterPreviewResponse | null>;
  busyAction: Accessor<QuarterBillsBusyAction>;
  setBusyAction: Setter<QuarterBillsBusyAction>;
  setError: Setter<string | null>;
  setStatusMessage: Setter<string | null>;
}) {
  return async () => {
    const currentPreview = params.preview();
    if (!currentPreview || currentPreview.allBillNumbers.length === 0 || params.busyAction()) {
      return;
    }
    params.setBusyAction("pdf");
    params.setError(null);
    params.setStatusMessage(null);
    try {
      const blob = await requestBillsPdfBlob({
        apiBaseUrl: params.props.apiBaseUrl,
        billNumbers: currentPreview.allBillNumbers,
        periodLabel: params.props.periodLabel,
      });
      triggerBillsPdfDownload(blob, params.props.periodLabel);
      params.setStatusMessage("PDF de facturas descargado.");
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al descargar el PDF.");
    } finally {
      params.setBusyAction(null);
    }
  };
}

export function createQuarterBillsState(props: QuarterBillsTabProps) {
  const [error, setError] = createSignal<string | null>(null);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [busyAction, setBusyAction] = createSignal<QuarterBillsBusyAction>(null);
  const [confirmEmitOpen, setConfirmEmitOpen] = createSignal(false);
  const [carryOverInput, setCarryOverInput] = createSignal("0");

  const { preview, loading } = createQuarterPreviewQuery({
    props,
    setCarryOverInput,
    setError,
  });

  const saveCarryOver = createSaveCarryOverAction({
    props,
    carryOverInput,
    busyAction,
    setBusyAction,
    setError,
    setStatusMessage,
  });

  const generateBills = createGenerateBillsAction({
    props,
    busyAction,
    setBusyAction,
    setConfirmEmitOpen,
    setError,
    setStatusMessage,
  });

  const downloadBillsPdf = createDownloadBillsPdfAction({
    props,
    preview,
    busyAction,
    setBusyAction,
    setError,
    setStatusMessage,
  });

  return {
    preview,
    loading,
    error,
    statusMessage,
    busyAction,
    confirmEmitOpen,
    setConfirmEmitOpen,
    carryOverInput,
    setCarryOverInput,
    saveCarryOver,
    generateBills,
    downloadBillsPdf,
  };
}
