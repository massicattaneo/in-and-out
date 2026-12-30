import type { AdminApiClient } from "@in-and-out/api-client";
import {
  findDuplicateSupplierClusters,
  type AdminSupplierListItem,
  type AdminUpsertSupplierInput,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import type { FinancePeriodState } from "../../../components/trimestres/FinanceShell";
import {
  matchesSupplierFilter,
  supplierActiveInPeriod,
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
  setSelectedIds: Setter<string[]>;
  setFilter: Setter<SupplierListFilter>;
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
      if (!input.id) params.setFilter("all");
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

function createSupplierMergeActions(params: SupplierMutationDeps) {
  const [merging, setMerging] = createSignal(false);

  const mergeSuppliers = async (targetId: string, sourceIds: string[]): Promise<boolean> => {
    if (merging() || sourceIds.length === 0) return false;
    setMerging(true);
    params.setError(null);
    params.setNotice(null);
    try {
      const res = await params
        .getAdminClient()
        .finance.suppliers.merge.mutate({ targetId, sourceIds });
      params.setNotice(
        `Fusión completada en «${res.supplier.name}»: ${res.mergedCount} ${
          res.mergedCount === 1 ? "duplicado absorbido" : "duplicados absorbidos"
        }.`,
      );
      params.setSelectedIds([]);
      params.setEditingSupplier(null);
      params.triggerRefresh();
      return true;
    } catch (err) {
      params.setError(formatError(err, "No se pudieron fusionar los proveedores."));
      return false;
    } finally {
      setMerging(false);
    }
  };

  const deduplicateSuppliers = async () => {
    if (merging()) return;
    setMerging(true);
    params.setError(null);
    params.setNotice(null);
    try {
      const res = await params.getAdminClient().finance.suppliers.deduplicate.mutate();
      params.setNotice(
        res.removedSuppliersCount > 0
          ? `Duplicados fusionados: ${res.mergedGroupsCount} grupos · ${res.removedSuppliersCount} registros unificados (${res.totalSuppliers} en total).`
          : "No se encontraron proveedores duplicados para fusionar.",
      );
      params.setSelectedIds([]);
      params.triggerRefresh();
    } catch (err) {
      params.setError(formatError(err, "No se pudieron fusionar los duplicados."));
    } finally {
      setMerging(false);
    }
  };

  return { merging, mergeSuppliers, deduplicateSuppliers };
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
      const mergedSuffix = res.mergedCount > 0 ? ` · ${res.mergedCount} fusionados` : "";
      params.setNotice(
        `Sincronización completada: ${res.createdCount} nuevos · ${res.updatedCount} actualizados${mergedSuffix} (${res.totalSuppliers} en total).`,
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
    ...createSupplierMergeActions(params),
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

function createDerivedSupplierViews(
  items: Accessor<AdminSupplierListItem[]>,
  filter: Accessor<SupplierListFilter>,
  search: Accessor<string>,
  selectedIds: Accessor<string[]>,
) {
  const filteredItems = createMemo(() =>
    items().filter((item) => matchesSupplierFilter(item, filter(), search())),
  );
  const periodItems = createMemo(() => items().filter((item) => supplierActiveInPeriod(item)));
  const missingContactItems = createMemo(() => {
    const scope = filter() === "all" ? items() : periodItems();
    return scope.filter((item) => !supplierHasAnyContact(item));
  });
  const duplicateClusters = createMemo(() => findDuplicateSupplierClusters(items()));
  const selectedSuppliers = createMemo(() => {
    const picked = new Set(selectedIds());
    return items().filter((item) => picked.has(item.id));
  });
  return { filteredItems, periodItems, missingContactItems, duplicateClusters, selectedSuppliers };
}

export function createSuppliersPageState(params: CreateSuppliersPageStateParams) {
  const [refreshNonce, setRefreshNonce] = createSignal(0);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<SupplierListFilter>("period");
  const [search, setSearch] = createSignal("");
  const [editingSupplier, setEditingSupplier] = createSignal<AdminSupplierListItem | "new" | null>(
    null,
  );
  const [requestSupplierKey, setRequestSupplierKey] = createSignal<string | null>(null);
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);

  const triggerRefresh = () => setRefreshNonce((n) => n + 1);
  const query = createSuppliersQuery(params, refreshNonce, setError);
  const derived = createDerivedSupplierViews(query.items, filter, search, selectedIds);
  const toggleSelectSupplier = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  const clearSelection = () => setSelectedIds([]);

  const mutations = createSupplierMutations({
    getAdminClient: params.getAdminClient,
    setError,
    setNotice,
    setEditingSupplier,
    setSelectedIds,
    setFilter,
    triggerRefresh,
  });
  const batchWeb = createSupplierBatchWebEnrichAction({
    getAdminClient: params.getAdminClient,
    getMissingContactSuppliers: () => derived.missingContactItems(),
    setError,
    setNotice,
    triggerRefresh,
  });

  return {
    ...query,
    ...derived,
    selectedIds,
    toggleSelectSupplier,
    clearSelection,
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
