import type {
  AdminEmailSyncStatusResponse,
  AdminListSupplierInvoicesResponse,
  AdminSyncEmailInvoicesResponse,
  SupplierInvoice,
  SupplierInvoiceMailbox,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import type { SupplierInvoicesTabProps } from "../SupplierInvoicesTab";
import { createInvoiceAiActions } from "./createInvoiceAiActions";
import { createInvoiceReviewForm } from "./createInvoiceReviewForm";
import {
  buildUpdateInvoiceInput,
  EMPTY_INVOICE_COUNTS,
  filterSupplierInvoices,
  findNextInvoiceCandidate,
  type InvoiceFilterTab,
  type InvoiceFormSnapshot,
} from "./invoiceFormatting";
import { exportGestoriaZipArchive, uploadSupplierInvoiceFile } from "./invoiceRequests";

function createEmailSyncStatusQuery(props: SupplierInvoicesTabProps, localNonce: Accessor<number>) {
  const [syncStatus, setSyncStatus] = createSignal<AdminEmailSyncStatusResponse | null>(null);

  createEffect(() => {
    void localNonce();
    let cancelled = false;
    void props.adminClient.finance.emailSyncStatus
      .query()
      .then((res) => {
        if (!cancelled) setSyncStatus(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  });

  return syncStatus;
}

function createInvoiceListQuery(params: {
  props: SupplierInvoicesTabProps;
  localNonce: Accessor<number>;
  filterTab: Accessor<InvoiceFilterTab>;
  setFilterTab: Setter<InvoiceFilterTab>;
  setError: Setter<string | null>;
}) {
  const [invoiceList, setInvoiceList] = createSignal<AdminListSupplierInvoicesResponse | null>(
    null,
  );
  const [loading, setLoading] = createSignal(true);

  createEffect(() => {
    const fromMs = params.props.fromMs;
    const toMs = params.props.toMs;
    void params.props.refreshNonce;
    void params.localNonce();
    let cancelled = false;

    setLoading(true);
    params.setError(null);
    void params.props.adminClient.finance.listSupplierInvoices
      .query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setInvoiceList(res);
        if (
          params.filterTab() === "pending_review" &&
          res.counts.pendingReview === 0 &&
          res.counts.all > 0
        ) {
          params.setFilterTab("all");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          params.setError(
            err instanceof Error ? err.message : "No se pudieron cargar las facturas recibidas.",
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

  return { invoiceList, loading };
}

function createInvoiceListDerivations(params: {
  invoiceList: Accessor<AdminListSupplierInvoicesResponse | null>;
  filterTab: Accessor<InvoiceFilterTab>;
  mailboxFilter: Accessor<SupplierInvoiceMailbox | "all">;
  selectedId: Accessor<string | null>;
}) {
  const filteredItems = createMemo(() =>
    filterSupplierInvoices(
      params.invoiceList()?.items ?? [],
      params.filterTab(),
      params.mailboxFilter(),
    ),
  );
  const selectedInvoice = createMemo<SupplierInvoice | null>(() => {
    const id = params.selectedId();
    return id ? ((params.invoiceList()?.items ?? []).find((i) => i.id === id) ?? null) : null;
  });
  const pendingWithPdf = createMemo(() =>
    (params.invoiceList()?.items ?? []).filter(
      (inv) => inv.status === "pending_review" && Boolean(inv.fileId),
    ),
  );
  const counts = () => params.invoiceList()?.counts ?? EMPTY_INVOICE_COUNTS;

  return { filteredItems, selectedInvoice, pendingWithPdf, counts };
}

function createEmailSyncAction(params: {
  props: SupplierInvoicesTabProps;
  notifyChanged: () => void;
  setError: Setter<string | null>;
}) {
  const [syncing, setSyncing] = createSignal(false);
  const [syncSummary, setSyncSummary] = createSignal<AdminSyncEmailInvoicesResponse | null>(null);

  const syncEmails = async () => {
    if (syncing()) return;
    setSyncing(true);
    params.setError(null);
    setSyncSummary(null);
    try {
      const res = await params.props.adminClient.finance.syncEmailInvoices.mutate({
        fromMs: params.props.fromMs,
        toMs: params.props.toMs,
      });
      setSyncSummary(res);
      params.notifyChanged();
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al sincronizar los correos.");
    } finally {
      setSyncing(false);
    }
  };

  return { syncing, syncSummary, syncEmails };
}

function createFileTransferActions(params: {
  props: SupplierInvoicesTabProps;
  notifyChanged: () => void;
  setSelectedId: Setter<string | null>;
  setError: Setter<string | null>;
}) {
  const [uploading, setUploading] = createSignal(false);
  const [exportingZip, setExportingZip] = createSignal(false);

  const uploadFile = async (file: File, attachToInvoiceId?: string) => {
    if (uploading()) return;
    setUploading(true);
    params.setError(null);
    try {
      const created = await uploadSupplierInvoiceFile({
        apiBaseUrl: params.props.apiBaseUrl,
        file,
        defaultDateMs: params.props.fromMs,
        attachToInvoiceId,
      });
      params.setSelectedId(created.id);
      params.notifyChanged();
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al subir el archivo.");
    } finally {
      setUploading(false);
    }
  };

  const exportGestoriaZip = async () => {
    if (exportingZip()) return;
    setExportingZip(true);
    params.setError(null);
    try {
      await exportGestoriaZipArchive({
        apiBaseUrl: params.props.apiBaseUrl,
        fromMs: params.props.fromMs,
        toMs: params.props.toMs,
        quarterKey: params.props.quarterKey,
        periodLabel: params.props.periodLabel,
      });
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al descargar el paquete ZIP.");
    } finally {
      setExportingZip(false);
    }
  };

  return { uploading, exportingZip, uploadFile, exportGestoriaZip };
}

interface InvoiceMutationParams {
  props: SupplierInvoicesTabProps;
  selectedInvoice: Accessor<SupplierInvoice | null>;
  filteredItems: Accessor<SupplierInvoice[]>;
  readFormSnapshot: () => InvoiceFormSnapshot;
  setSelectedId: Setter<string | null>;
  notifyChanged: () => void;
  setError: Setter<string | null>;
}

function createInvoiceMutationActions(params: InvoiceMutationParams) {
  const [savingId, setSavingId] = createSignal<string | null>(null);

  const runSavingMutation = async (
    invoiceId: string,
    fallbackError: string,
    action: () => Promise<void>,
  ) => {
    if (savingId()) return;
    setSavingId(invoiceId);
    params.setError(null);
    try {
      await action();
      params.notifyChanged();
    } catch (err) {
      params.setError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setSavingId(null);
    }
  };

  const saveWithOptions = (options: {
    statusOverride?: SupplierInvoice["status"];
    advanceToNext?: boolean;
  }) => {
    const inv = params.selectedInvoice();
    if (!inv) return Promise.resolve();
    const visibleBeforeReload = params.filteredItems();
    const payload = buildUpdateInvoiceInput({
      invoice: inv,
      form: params.readFormSnapshot(),
      statusOverride: options.statusOverride,
    });
    return runSavingMutation(inv.id, "No se pudo guardar la factura.", async () => {
      await params.props.adminClient.finance.updateSupplierInvoice.mutate(payload);
      if (options.advanceToNext) {
        params.setSelectedId(findNextInvoiceCandidate(visibleBeforeReload, inv.id)?.id ?? null);
      }
    });
  };

  const linkBbva = (invoiceId: string, bbvaId: string | null) =>
    runSavingMutation(invoiceId, "No se pudo vincular el movimiento BBVA.", async () => {
      await params.props.adminClient.finance.updateSupplierInvoice.mutate({
        id: invoiceId,
        linkedBbvaId: bbvaId,
      });
    });

  return {
    savingId,
    saveInvoice: () => saveWithOptions({}),
    confirmAndAdvance: () => saveWithOptions({ statusOverride: "confirmed", advanceToNext: true }),
    discardAndAdvance: () => saveWithOptions({ statusOverride: "discarded", advanceToNext: true }),
    linkBbva,
  };
}

function createTabControls(props: SupplierInvoicesTabProps) {
  const [error, setError] = createSignal<string | null>(null);
  const [filterTab, setFilterTab] = createSignal<InvoiceFilterTab>("pending_review");
  const [mailboxFilter, setMailboxFilter] = createSignal<SupplierInvoiceMailbox | "all">("all");
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [localNonce, setLocalNonce] = createSignal(0);

  const notifyChanged = () => {
    setLocalNonce((n) => n + 1);
    props.onInvoicesChanged();
  };

  return {
    error,
    setError,
    filterTab,
    setFilterTab,
    mailboxFilter,
    setMailboxFilter,
    selectedId,
    setSelectedId,
    localNonce,
    notifyChanged,
  };
}

export function createSupplierInvoicesState(props: SupplierInvoicesTabProps) {
  const controls = createTabControls(props);
  const { setError, setFilterTab, setSelectedId, notifyChanged } = controls;

  const syncStatus = createEmailSyncStatusQuery(props, controls.localNonce);
  const { invoiceList, loading } = createInvoiceListQuery({
    props,
    localNonce: controls.localNonce,
    filterTab: controls.filterTab,
    setFilterTab,
    setError,
  });
  const derived = createInvoiceListDerivations({
    invoiceList,
    filterTab: controls.filterTab,
    mailboxFilter: controls.mailboxFilter,
    selectedId: controls.selectedId,
  });
  const reviewForm = createInvoiceReviewForm({
    apiBaseUrl: () => props.apiBaseUrl,
    selectedInvoice: derived.selectedInvoice,
  });
  const emailSync = createEmailSyncAction({ props, notifyChanged, setError });
  const fileTransfer = createFileTransferActions({ props, notifyChanged, setSelectedId, setError });
  const ai = createInvoiceAiActions({
    props,
    pendingWithPdf: derived.pendingWithPdf,
    notifyChanged,
    setError,
  });
  const mutations = createInvoiceMutationActions({
    props,
    selectedInvoice: derived.selectedInvoice,
    filteredItems: derived.filteredItems,
    readFormSnapshot: reviewForm.readSnapshot,
    setSelectedId,
    notifyChanged,
    setError,
  });

  return {
    error: controls.error,
    filterTab: controls.filterTab,
    setFilterTab,
    mailboxFilter: controls.mailboxFilter,
    setMailboxFilter: controls.setMailboxFilter,
    selectedId: controls.selectedId,
    setSelectedId,
    syncStatus,
    loading,
    reviewForm,
    ...derived,
    ...emailSync,
    ...fileTransfer,
    ...ai,
    ...mutations,
  };
}
