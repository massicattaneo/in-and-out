import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminSupplierListItem, AdminUpsertSupplierInput } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import {
  matchesSupplierFilter,
  supplierHasAnyContact,
  type SupplierListFilter,
} from "./supplierPresentation";

export interface CreateSuppliersPageStateParams {
  getAdminClient: () => AdminApiClient;
  periodState: FinancePeriodState;
}

function formatError(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

async function enrichOneSupplierSafely(
  adminClient: AdminApiClient,
  supplierId: string,
): Promise<"enriched" | "unchanged" | "failed"> {
  try {
    const res = await adminClient.finance.suppliers.enrichFromInvoices.mutate({ id: supplierId });
    return res.foundFields.length > 0 ? "enriched" : "unchanged";
  } catch {
    return "failed";
  }
}

function createSupplierBatchWebEnrichAction(params: {
  getAdminClient: () => AdminApiClient;
  getMissingContactSuppliers: () => AdminSupplierListItem[];
  setError: (v: string | null) => void;
  setNotice: (v: string | null) => void;
  triggerRefresh: () => void;
}) {
  const [runningBatchWeb, setRunningBatchWeb] = createSignal(false);
  const [batchWebStatus, setBatchWebStatus] = createSignal<string | null>(null);
  let cancelBatch = false;

  const runBatchWebEnrich = async () => {
    const targets = params.getMissingContactSuppliers();
    if (runningBatchWeb() || targets.length === 0) return;
    cancelBatch = false;
    setRunningBatchWeb(true);
    params.setError(null);
    params.setNotice(null);

    let enrichedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < targets.length && !cancelBatch; i += 1) {
        const supplier = targets[i]!;
        setBatchWebStatus(`${i + 1}/${targets.length} · ${supplier.name.slice(0, 22)}`);
        const outcome = await enrichOneSupplierSafely(params.getAdminClient(), supplier.id);
        if (outcome === "enriched") enrichedCount += 1;
        if (outcome === "failed") failedCount += 1;
        if (i < targets.length - 1 && !cancelBatch) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
      }
      params.triggerRefresh();
      const errSuffix = failedCount > 0 ? ` · ${failedCount} errores` : "";
      params.setNotice(
        `Extracción desde facturas finalizada: ${enrichedCount} proveedores completados${errSuffix}${cancelBatch ? " (detenida)" : ""}.`,
      );
    } finally {
      setRunningBatchWeb(false);
      setBatchWebStatus(null);
    }
  };

  return {
    runningBatchWeb,
    batchWebStatus,
    runBatchWebEnrich,
    stopBatchWebEnrich: () => {
      cancelBatch = true;
    },
  };
}

interface SupplierMutationDeps {
  getAdminClient: () => AdminApiClient;
  setError: Setter<string | null>;
  setNotice: Setter<string | null>;
  setEditingSupplier: Setter<AdminSupplierListItem | "new" | null>;
  triggerRefresh: () => void;
}

function createSupplierWriteActions(params: SupplierMutationDeps) {
  const [saving, setSaving] = createSignal(false);

  const saveSupplier = async (input: AdminUpsertSupplierInput): Promise<boolean> => {
    if (saving()) return false;
    setSaving(true);
    params.setError(null);
    try {
      await params.getAdminClient().finance.suppliers.upsert.mutate(input);
      params.setNotice("Proveedor guardado.");
      params.setEditingSupplier(null);
      params.triggerRefresh();
      return true;
    } catch (err) {
      params.setError(formatError(err, "No se pudo guardar el proveedor."));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deleteSupplier = async (id: string) => {
    if (saving()) return;
    setSaving(true);
    params.setError(null);
    try {
      await params.getAdminClient().finance.suppliers.delete.mutate({ id });
      params.setNotice("Proveedor eliminado.");
      params.setEditingSupplier(null);
      params.triggerRefresh();
    } catch (err) {
      params.setError(formatError(err, "No se pudo eliminar el proveedor."));
    } finally {
      setSaving(false);
    }
  };

  return { saving, saveSupplier, deleteSupplier };
}

function createSupplierSyncAndEnrichActions(params: SupplierMutationDeps) {
  const [syncing, setSyncing] = createSignal(false);
  const [enrichingId, setEnrichingId] = createSignal<string | null>(null);

  const syncFromHistory = async () => {
    if (syncing()) return;
    setSyncing(true);
    params.setError(null);
    params.setNotice(null);
    try {
      const res = await params.getAdminClient().finance.suppliers.syncFromHistory.mutate();
      params.setNotice(
        `Sincronización completada: ${res.createdCount} nuevos · ${res.updatedCount} actualizados (${res.totalSuppliers} en total).`,
      );
      params.triggerRefresh();
    } catch (err) {
      params.setError(formatError(err, "No se pudo sincronizar el directorio de proveedores."));
    } finally {
      setSyncing(false);
    }
  };

  const enrichSingleFromInvoices = async (supplier: AdminSupplierListItem) => {
    if (enrichingId()) return;
    setEnrichingId(supplier.id);
    params.setError(null);
    params.setNotice(null);
    try {
      const res = await params.getAdminClient().finance.suppliers.enrichFromInvoices.mutate({
        id: supplier.id,
      });
      params.setNotice(
        res.foundFields.length > 0
          ? `${supplier.name}: encontrado en ${res.scannedInvoicesCount} facturas (${res.foundFields.join(", ")}).`
          : `${supplier.name}: sin nuevos contactos en ${res.scannedInvoicesCount} facturas.`,
      );
      params.triggerRefresh();
    } catch (err) {
      params.setError(formatError(err, "No se pudo buscar en las facturas del proveedor."));
    } finally {
      setEnrichingId(null);
    }
  };

  return { syncing, enrichingId, syncFromHistory, enrichSingleFromInvoices };
}

function createSupplierMutations(params: SupplierMutationDeps) {
  return {
    ...createSupplierWriteActions(params),
    ...createSupplierSyncAndEnrichActions(params),
  };
}

function createSuppliersQuery(
  params: CreateSuppliersPageStateParams,
  refreshNonce: Accessor<number>,
  setError: Setter<string | null>,
) {
  const [items, setItems] = createSignal<AdminSupplierListItem[]>([]);
  const [aiAvailable, setAiAvailable] = createSignal(false);
  const [loading, setLoading] = createSignal(true);

  createEffect(() => {
    const { fromMs, toMs } = params.periodState.period();
    void refreshNonce();
    let cancelled = false;
    setLoading(true);
    setError(null);

    void params
      .getAdminClient()
      .finance.suppliers.list.query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setAiAvailable(res.aiAvailable);
      })
      .catch((err) => {
        if (!cancelled) setError(formatError(err, "No se pudieron cargar los proveedores."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return { items, aiAvailable, loading };
}

export function createSuppliersPageState(params: CreateSuppliersPageStateParams) {
  const [refreshNonce, setRefreshNonce] = createSignal(0);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<SupplierListFilter>("all");
  const [search, setSearch] = createSignal("");
  const [editingSupplier, setEditingSupplier] = createSignal<AdminSupplierListItem | "new" | null>(
    null,
  );
  const [requestSupplierKey, setRequestSupplierKey] = createSignal<string | null>(null);

  const triggerRefresh = () => setRefreshNonce((n) => n + 1);
  const query = createSuppliersQuery(params, refreshNonce, setError);
  const filteredItems = createMemo(() =>
    query.items().filter((item) => matchesSupplierFilter(item, filter(), search())),
  );
  const missingContactItems = createMemo(() =>
    query.items().filter((item) => !supplierHasAnyContact(item)),
  );
  const mutations = createSupplierMutations({
    getAdminClient: params.getAdminClient,
    setError,
    setNotice,
    setEditingSupplier,
    triggerRefresh,
  });
  const batchWeb = createSupplierBatchWebEnrichAction({
    getAdminClient: params.getAdminClient,
    getMissingContactSuppliers: () => missingContactItems(),
    setError,
    setNotice,
    triggerRefresh,
  });

  return {
    ...query,
    filteredItems,
    missingContactItems,
    error,
    notice,
    filter,
    setFilter,
    search,
    setSearch,
    editingSupplier,
    setEditingSupplier,
    requestSupplierKey,
    setRequestSupplierKey,
    triggerRefresh,
    ...mutations,
    ...batchWeb,
  };
}
