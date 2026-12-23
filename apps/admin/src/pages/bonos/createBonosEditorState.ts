import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBonusDetail, AdminBonusTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import {
  buildBonusSavePayload,
  filterBonusesByQuery,
  NEW_BONUS_ID,
  sortBonusesByTitle,
  type BonusFormDraft,
} from "./bonusFormDraft";
import { createBonusFormState, type BonusFormState } from "./createBonusFormState";

interface LoadBonusesParams {
  adminClient: AdminApiClient;
  currentSelectedId: string | null;
  setLoading: Setter<boolean>;
  setLoadError: Setter<string | null>;
  setBonuses: Setter<AdminBonusDetail[]>;
  setTreatments: Setter<AdminBonusTreatmentOption[]>;
  selectBonus: (bonus: AdminBonusDetail) => void;
  clearSelection: () => void;
}

interface SaveBonusParams {
  adminClient: AdminApiClient;
  isCreating: boolean;
  selectedBonus: AdminBonusDetail | null;
  draft: BonusFormDraft;
  setSaving: Setter<boolean>;
  setSaveError: Setter<string | null>;
  setSaveSuccess: Setter<string | null>;
  setBonuses: Setter<AdminBonusDetail[]>;
  selectBonus: (bonus: AdminBonusDetail) => void;
  hydrateForm: (bonus: AdminBonusDetail | null) => void;
}

interface DeleteBonusParams {
  adminClient: AdminApiClient;
  selectedBonus: AdminBonusDetail | null;
  bonuses: Accessor<AdminBonusDetail[]>;
  setDeleting: Setter<boolean>;
  setSaveError: Setter<string | null>;
  setBonuses: Setter<AdminBonusDetail[]>;
  setConfirmDelete: Setter<boolean>;
  selectBonus: (bonus: AdminBonusDetail) => void;
  clearSelection: () => void;
}

function applyLoadedSelection(params: {
  bonuses: AdminBonusDetail[];
  currentId: string | null;
  selectBonus: (bonus: AdminBonusDetail) => void;
  clearSelection: () => void;
}): void {
  const { bonuses, currentId, selectBonus, clearSelection } = params;
  if (currentId === NEW_BONUS_ID) return;
  if (currentId) {
    const found = bonuses.find((b) => b.id === currentId) ?? bonuses[0] ?? null;
    if (found) selectBonus(found);
    else clearSelection();
    return;
  }
  if (bonuses[0]) selectBonus(bonuses[0]);
}

async function loadBonusesCatalog(params: LoadBonusesParams): Promise<void> {
  params.setLoading(true);
  params.setLoadError(null);
  try {
    const res = await params.adminClient.bonuses.list.query();
    params.setBonuses(res.bonuses);
    params.setTreatments(res.treatments);
    applyLoadedSelection({
      bonuses: res.bonuses,
      currentId: params.currentSelectedId,
      selectBonus: params.selectBonus,
      clearSelection: params.clearSelection,
    });
  } catch (error) {
    params.setLoadError(
      error instanceof Error ? error.message : "No se pudieron cargar los bonos.",
    );
  } finally {
    params.setLoading(false);
  }
}

async function persistBonusDraft(params: SaveBonusParams): Promise<void> {
  params.setSaving(true);
  params.setSaveError(null);
  params.setSaveSuccess(null);
  const payload = buildBonusSavePayload(params.draft);

  try {
    if (params.isCreating) {
      const created = await params.adminClient.bonuses.create.mutate(payload);
      params.setBonuses((prev) => sortBonusesByTitle([...prev, created]));
      params.selectBonus(created);
      params.setSaveSuccess("Bono creado correctamente.");
      return;
    }

    const current = params.selectedBonus;
    if (!current) return;
    const updated = await params.adminClient.bonuses.update.mutate({ id: current.id, ...payload });
    params.setBonuses((prev) =>
      sortBonusesByTitle(prev.map((b) => (b.id === updated.id ? updated : b))),
    );
    params.hydrateForm(updated);
    params.setSaveSuccess("Bono actualizado correctamente.");
  } catch (error) {
    params.setSaveError(error instanceof Error ? error.message : "No se pudo guardar el bono.");
  } finally {
    params.setSaving(false);
  }
}

async function deleteBonusRecord(params: DeleteBonusParams): Promise<void> {
  const current = params.selectedBonus;
  if (!current) return;
  params.setDeleting(true);
  params.setSaveError(null);
  try {
    await params.adminClient.bonuses.delete.mutate({ id: current.id });
    const remaining = params.bonuses().filter((b) => b.id !== current.id);
    params.setBonuses(remaining);
    params.setConfirmDelete(false);
    if (remaining[0]) params.selectBonus(remaining[0]);
    else params.clearSelection();
  } catch (error) {
    params.setSaveError(error instanceof Error ? error.message : "No se pudo eliminar el bono.");
  } finally {
    params.setDeleting(false);
  }
}

function createEditorFeedbackSignals() {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const resetFeedback = () => {
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  return {
    loading,
    setLoading,
    loadError,
    setLoadError,
    saving,
    setSaving,
    deleting,
    setDeleting,
    confirmDelete,
    setConfirmDelete,
    saveError,
    setSaveError,
    saveSuccess,
    setSaveSuccess,
    resetFeedback,
  };
}

type EditorFeedbackSignals = ReturnType<typeof createEditorFeedbackSignals>;

function createCatalogSelectionState() {
  const [bonuses, setBonuses] = createSignal<AdminBonusDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminBonusTreatmentOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const isCreating = createMemo(() => selectedId() === NEW_BONUS_ID);
  const selectedBonus = createMemo(() =>
    isCreating() ? null : (bonuses().find((b) => b.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedBonus()));
  const filteredBonuses = createMemo(() => filterBonusesByQuery(bonuses(), search()));

  return {
    bonuses,
    setBonuses,
    treatments,
    setTreatments,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    isCreating,
    selectedBonus,
    hasSelection,
    filteredBonuses,
  };
}

type CatalogSelectionState = ReturnType<typeof createCatalogSelectionState>;

function createCatalogCommands(params: {
  getAdminClient: () => AdminApiClient;
  feedback: EditorFeedbackSignals;
  catalog: CatalogSelectionState;
  form: BonusFormState;
  hydrateForm: (bonus: AdminBonusDetail | null) => void;
  selectBonus: (bonus: AdminBonusDetail) => void;
}) {
  const { getAdminClient, feedback, catalog, form, hydrateForm, selectBonus } = params;
  const clearSelection = () => catalog.setSelectedId(null);

  const reloadCatalog = () =>
    loadBonusesCatalog({
      adminClient: getAdminClient(),
      currentSelectedId: catalog.selectedId(),
      setLoading: feedback.setLoading,
      setLoadError: feedback.setLoadError,
      setBonuses: catalog.setBonuses,
      setTreatments: catalog.setTreatments,
      selectBonus,
      clearSelection,
    });

  const handleSave = (event: SubmitEvent) => {
    event.preventDefault();
    return persistBonusDraft({
      adminClient: getAdminClient(),
      isCreating: catalog.isCreating(),
      selectedBonus: catalog.selectedBonus(),
      draft: form.readDraft(),
      setSaving: feedback.setSaving,
      setSaveError: feedback.setSaveError,
      setSaveSuccess: feedback.setSaveSuccess,
      setBonuses: catalog.setBonuses,
      selectBonus,
      hydrateForm,
    });
  };

  const handleDelete = () =>
    deleteBonusRecord({
      adminClient: getAdminClient(),
      selectedBonus: catalog.selectedBonus(),
      bonuses: catalog.bonuses,
      setDeleting: feedback.setDeleting,
      setSaveError: feedback.setSaveError,
      setBonuses: catalog.setBonuses,
      setConfirmDelete: feedback.setConfirmDelete,
      selectBonus,
      clearSelection,
    });

  return { reloadCatalog, handleSave, handleDelete };
}

export function createBonosEditorState(getAdminClient: () => AdminApiClient) {
  const feedback = createEditorFeedbackSignals();
  const catalog = createCatalogSelectionState();
  const form = createBonusFormState(catalog.treatments);

  const hydrateForm = (bonus: AdminBonusDetail | null) => {
    form.hydrate(bonus);
    feedback.resetFeedback();
  };

  const selectBonus = (bonus: AdminBonusDetail) => {
    catalog.setSelectedId(bonus.id);
    hydrateForm(bonus);
  };

  const startNew = () => {
    catalog.setSelectedId(NEW_BONUS_ID);
    hydrateForm(null);
  };

  const commands = createCatalogCommands({
    getAdminClient,
    feedback,
    catalog,
    form,
    hydrateForm,
    selectBonus,
  });

  onMount(() => {
    void commands.reloadCatalog();
  });

  return {
    ...feedback,
    ...catalog,
    ...commands,
    form,
    hydrateForm,
    selectBonus,
    startNew,
  };
}
