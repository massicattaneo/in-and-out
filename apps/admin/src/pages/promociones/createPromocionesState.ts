import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminPromotionDetail, AdminPromotionTargetOption } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import {
  calculateEstimatedDiscount,
  createPromotionDraft,
  filterTargetOptions,
  formatErrorMessage,
  matchesPromotionFilter,
  sortPromotionsByStartDesc,
  type EstimatedPromotionDiscount,
  type PromotionDraft,
  type PromotionStatusFilter,
} from "./promotionDraft";

export type {
  EstimatedPromotionDiscount,
  PromotionDiscountRule,
  PromotionOperator,
  PromotionStatusFilter,
} from "./promotionDraft";

const NEW_ID = "__new__";

interface PromotionLoaderDeps {
  getAdminClient: () => AdminApiClient;
  selectedId: Accessor<string | null>;
  setSelectedId: Setter<string | null>;
  setPromotions: Setter<AdminPromotionDetail[]>;
  setTargets: Setter<AdminPromotionTargetOption[]>;
  selectPromo: (promo: AdminPromotionDetail) => void;
}

interface PromotionMutationDeps {
  getAdminClient: () => AdminApiClient;
  draft: PromotionDraft;
  isCreating: Accessor<boolean>;
  selectedPromo: Accessor<AdminPromotionDetail | null>;
  promotions: Accessor<AdminPromotionDetail[]>;
  setPromotions: Setter<AdminPromotionDetail[]>;
  setSelectedId: Setter<string | null>;
  selectPromo: (promo: AdminPromotionDetail) => void;
  hydrateForm: (promo: AdminPromotionDetail | null) => void;
}

function createPromotionLoader(deps: PromotionLoaderDeps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadPromotions = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await deps.getAdminClient().promotions.list.query();
      deps.setPromotions(res.promotions);
      deps.setTargets(res.targets);
      const current = deps.selectedId();
      if (current && current !== NEW_ID) {
        const found = res.promotions.find((p) => p.id === current) ?? res.promotions[0] ?? null;
        if (found) deps.selectPromo(found);
        else deps.setSelectedId(null);
      } else if (!current && res.promotions[0]) {
        deps.selectPromo(res.promotions[0]);
      }
    } catch (error) {
      setLoadError(formatErrorMessage(error, "No se pudieron cargar las promociones."));
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadPromotions };
}

async function persistPromotionRecord(
  deps: PromotionMutationDeps,
  setSaveSuccess: Setter<string | null>,
) {
  const payload = deps.draft.toPayload();
  if (deps.isCreating()) {
    const created = await deps.getAdminClient().promotions.create.mutate(payload);
    deps.setPromotions((prev) => sortPromotionsByStartDesc([created, ...prev]));
    deps.selectPromo(created);
    setSaveSuccess("Promoción creada correctamente.");
    return;
  }
  const current = deps.selectedPromo();
  if (!current) return;
  const updated = await deps.getAdminClient().promotions.update.mutate({
    id: current.id,
    ...payload,
  });
  deps.setPromotions((prev) =>
    sortPromotionsByStartDesc(prev.map((p) => (p.id === updated.id ? updated : p))),
  );
  deps.hydrateForm(updated);
  setSaveSuccess("Promoción actualizada correctamente.");
}

async function removePromotionRecord(
  deps: PromotionMutationDeps,
  current: AdminPromotionDetail,
  setConfirmDelete: Setter<boolean>,
) {
  await deps.getAdminClient().promotions.delete.mutate({ id: current.id });
  const remaining = deps.promotions().filter((p) => p.id !== current.id);
  deps.setPromotions(remaining);
  setConfirmDelete(false);
  if (remaining[0]) deps.selectPromo(remaining[0]);
  else deps.setSelectedId(null);
}

function createPromotionMutations(deps: PromotionMutationDeps) {
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const clearFeedback = () => {
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await persistPromotionRecord(deps, setSaveSuccess);
    } catch (error) {
      setSaveError(formatErrorMessage(error, "No se pudo guardar la promoción."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = deps.selectedPromo();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await removePromotionRecord(deps, current, setConfirmDelete);
    } catch (error) {
      setSaveError(formatErrorMessage(error, "No se pudo eliminar la promoción."));
    } finally {
      setDeleting(false);
    }
  };

  return {
    saving,
    deleting,
    confirmDelete,
    setConfirmDelete,
    saveError,
    saveSuccess,
    clearFeedback,
    handleSave,
    handleDelete,
  };
}

function createPromotionCatalogView(
  promotions: Accessor<AdminPromotionDetail[]>,
  targets: Accessor<AdminPromotionTargetOption[]>,
  draft: PromotionDraft,
  nowMs: number,
) {
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal<PromotionStatusFilter>("all");

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedPromo = createMemo(() =>
    isCreating() ? null : (promotions().find((p) => p.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedPromo()));

  const filteredPromotions = createMemo(() => {
    const query = search().trim().toLowerCase();
    const filter = statusFilter();
    return promotions().filter((promo) => matchesPromotionFilter(promo, query, filter, nowMs));
  });
  const filteredTargetOptions = createMemo(() =>
    filterTargetOptions(targets(), draft.discount.discounts(), draft.discount.targetSearch()),
  );
  const estimatedDiscount = createMemo<EstimatedPromotionDiscount>(() =>
    calculateEstimatedDiscount(targets(), draft.discount.discounts()),
  );

  return {
    selectedId,
    setSelectedId,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    isCreating,
    selectedPromo,
    hasSelection,
    filteredPromotions,
    filteredTargetOptions,
    estimatedDiscount,
  };
}

export function createPromocionesState(getAdminClient: () => AdminApiClient) {
  const [promotions, setPromotions] = createSignal<AdminPromotionDetail[]>([]);
  const [targets, setTargets] = createSignal<AdminPromotionTargetOption[]>([]);
  const nowMs = Date.now();
  const draft = createPromotionDraft();
  const { isDirty, markClean } = createDirtyTracker(() => draft.serialize());
  const view = createPromotionCatalogView(promotions, targets, draft, nowMs);

  const hydrateForm = (promo: AdminPromotionDetail | null) => {
    draft.applyFromPromotion(promo);
    mutations.clearFeedback();
    markClean();
  };

  const selectPromo = (promo: AdminPromotionDetail) => {
    view.setSelectedId(promo.id);
    hydrateForm(promo);
  };

  const startNew = () => {
    view.setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loader = createPromotionLoader({
    getAdminClient,
    selectedId: view.selectedId,
    setSelectedId: view.setSelectedId,
    setPromotions,
    setTargets,
    selectPromo,
  });
  const mutations = createPromotionMutations({
    getAdminClient,
    draft,
    isCreating: view.isCreating,
    selectedPromo: view.selectedPromo,
    promotions,
    setPromotions,
    setSelectedId: view.setSelectedId,
    selectPromo,
    hydrateForm,
  });

  onMount(() => {
    void loader.loadPromotions();
  });

  return {
    nowMs,
    targets,
    ...view,
    isDirty,
    draft,
    loader,
    mutations,
    selectPromo,
    startNew,
    resetForm: () => hydrateForm(view.isCreating() ? null : view.selectedPromo()),
  };
}
