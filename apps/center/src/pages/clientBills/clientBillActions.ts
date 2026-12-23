import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopBillInfoInputSchema,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { createSignal, type Accessor } from "solid-js";

export interface BillEmailActionParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  clientId: Accessor<string>;
  selectedDay: Accessor<DesktopClientBillDay | null>;
}

export function createBillEmailAction(params: BillEmailActionParams) {
  const [confirmOpen, setConfirmOpen] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [success, setSuccess] = createSignal<string | null>(null);

  const openConfirm = () => {
    setError(null);
    setConfirmOpen(true);
  };

  const closeConfirm = () => {
    if (!sending()) {
      setConfirmOpen(false);
      setError(null);
    }
  };

  const clearStatus = () => {
    setError(null);
    setSuccess(null);
  };

  const clearSuccess = () => {
    setSuccess(null);
  };

  const confirmSend = async () => {
    const day = params.selectedDay();
    const id = params.clientId();
    if (!day || !id || sending()) return;

    setSending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await params.getDesktopClient().clients.sendBillEmail.mutate({
        clientId: id,
        dateStr: day.dateStr,
      });
      setConfirmOpen(false);
      setSuccess(`Factura ${res.billNumber} enviada a ${res.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el correo.");
    } finally {
      setSending(false);
    }
  };

  return {
    confirmOpen,
    sending,
    error,
    success,
    openConfirm,
    closeConfirm,
    clearStatus,
    clearSuccess,
    confirmSend,
  };
}

export interface BillSaveActionParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  clientId: Accessor<string>;
  selectedDay: Accessor<DesktopClientBillDay | null>;
  trimmedFields: Accessor<DesktopBillInfo>;
  clearEmailSuccess: () => void;
  onBillSaved: (savedDay: DesktopClientBillDay) => void;
}

export function createBillSaveAction(params: BillSaveActionParams) {
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [previewRevision, setPreviewRevision] = createSignal(0);

  const clearStatus = () => {
    setError(null);
    setNotice(null);
  };

  const saveBill = async (event: SubmitEvent) => {
    event.preventDefault();
    const day = params.selectedDay();
    const id = params.clientId();
    if (!day || !id || saving()) return;

    const parsed = desktopBillInfoInputSchema.safeParse(params.trimmedFields());
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Completa todos los datos de facturación.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    params.clearEmailSuccess();
    try {
      const result = await params.getDesktopClient().clients.saveBillInfo.mutate({
        clientId: id,
        dateStr: day.dateStr,
        billInfo: parsed.data,
      });
      params.onBillSaved(result.day);
      setPreviewRevision((n) => n + 1);
      setNotice(`Factura Nº ${result.day.billNumber} guardada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la factura.");
    } finally {
      setSaving(false);
    }
  };

  return { saving, error, notice, previewRevision, clearStatus, saveBill };
}

export interface ClientBillsLoaderParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  clearTransientNotices: () => void;
  onLoaded: (
    detail: DesktopClientDetail,
    loadedDays: DesktopClientBillDay[],
    fallbackDetails: DesktopBillInfo | null,
  ) => void;
  onLoadFailed: () => void;
}

export function createClientBillsLoader(params: ClientBillsLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  let requestSeq = 0;

  const loadClientBills = async (id: string) => {
    if (!id) return;
    const seq = ++requestSeq;
    setLoading(true);
    setLoadError(null);
    params.clearTransientNotices();
    try {
      const desktopClient = params.getDesktopClient();
      const [detail, billDaysRes] = await Promise.all([
        desktopClient.clients.byId.query({ id }),
        desktopClient.clients.billDays.query({ clientId: id }),
      ]);
      if (seq !== requestSeq) return;
      params.onLoaded(detail, billDaysRes.days, billDaysRes.lastBillInfo);
    } catch (err) {
      if (seq !== requestSeq) return;
      params.onLoadFailed();
      setLoadError(
        err instanceof Error ? err.message : "No se pudieron cargar las facturas del cliente.",
      );
    } finally {
      if (seq === requestSeq) {
        setLoading(false);
      }
    }
  };

  return { loading, loadError, loadClientBills };
}
