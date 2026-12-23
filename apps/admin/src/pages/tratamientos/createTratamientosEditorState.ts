import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminTreatmentDetail, AdminTreatmentEquipmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, onMount } from "solid-js";
import { createTreatmentFormState } from "./createTreatmentFormState";
import {
  buildTreatmentSavePayload,
  filterTreatmentsCatalog,
  mergeTreatmentTypeOption,
  NEW_TREATMENT_ID,
  sortTreatmentsCatalog,
  type TreatmentFormDraft,
} from "./treatmentFormDraft";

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

function createCatalogFilterSignals() {
  const [treatments, setTreatments] = createSignal<AdminTreatmentDetail[]>([]);
  const [equipments, setEquipments] = createSignal<AdminTreatmentEquipmentOption[]>([]);
  const [types, setTypes] = createSignal<string[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [filterType, setFilterType] = createSignal("");
  const [filterOnlineOnly, setFilterOnlineOnly] = createSignal(false);

  const isCreating = createMemo(() => selectedId() === NEW_TREATMENT_ID);
  const selectedTreatment = createMemo(() =>
    isCreating() ? null : (treatments().find((t) => t.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedTreatment()));
  const filteredTreatments = createMemo(() =>
    filterTreatmentsCatalog({
      treatments: treatments(),
      query: search(),
      filterType: filterType(),
      onlineOnly: filterOnlineOnly(),
    }),
  );

  return {
    treatments,
    setTreatments,
    equipments,
    setEquipments,
    types,
    setTypes,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    filterType,
    setFilterType,
    filterOnlineOnly,
    setFilterOnlineOnly,
    isCreating,
    selectedTreatment,
    hasSelection,
    filteredTreatments,
  };
}

type EditorFeedbackSignals = ReturnType<typeof createEditorFeedbackSignals>;
type CatalogFilterSignals = ReturnType<typeof createCatalogFilterSignals>;

function applyLoadedSelection(params: {
  treatments: AdminTreatmentDetail[];
  currentId: string | null;
  selectTreatment: (treatment: AdminTreatmentDetail) => void;
  clearSelection: () => void;
}): void {
  const { treatments, currentId, selectTreatment, clearSelection } = params;
  if (currentId === NEW_TREATMENT_ID) return;
  if (currentId) {
    const found = treatments.find((t) => t.id === currentId) ?? treatments[0] ?? null;
    if (found) selectTreatment(found);
    else clearSelection();
    return;
  }
  if (treatments[0]) selectTreatment(treatments[0]);
}

async function loadTreatmentsCatalog(params: {
  adminClient: AdminApiClient;
  feedback: EditorFeedbackSignals;
  catalog: CatalogFilterSignals;
  selectTreatment: (treatment: AdminTreatmentDetail) => void;
}): Promise<void> {
  const { adminClient, feedback, catalog, selectTreatment } = params;
  feedback.setLoading(true);
  feedback.setLoadError(null);
  try {
    const res = await adminClient.treatments.list.query();
    catalog.setTreatments(res.treatments);
    catalog.setEquipments(res.equipments);
    catalog.setTypes(res.types);
    applyLoadedSelection({
      treatments: res.treatments,
      currentId: catalog.selectedId(),
      selectTreatment,
      clearSelection: () => catalog.setSelectedId(null),
    });
  } catch (error) {
    feedback.setLoadError(
      error instanceof Error ? error.message : "No se pudieron cargar los tratamientos.",
    );
  } finally {
    feedback.setLoading(false);
  }
}

async function persistTreatmentDraft(params: {
  adminClient: AdminApiClient;
  feedback: EditorFeedbackSignals;
  catalog: CatalogFilterSignals;
  draft: TreatmentFormDraft;
  selectTreatment: (treatment: AdminTreatmentDetail) => void;
  hydrateForm: (treatment: AdminTreatmentDetail | null) => void;
}): Promise<void> {
  const { adminClient, feedback, catalog, draft, selectTreatment, hydrateForm } = params;
  feedback.setSaving(true);
  feedback.setSaveError(null);
  feedback.setSaveSuccess(null);
  const payload = buildTreatmentSavePayload(draft);

  try {
    if (catalog.isCreating()) {
      const created = await adminClient.treatments.create.mutate(payload);
      catalog.setTreatments((prev) => sortTreatmentsCatalog([...prev, created]));
      catalog.setTypes((prev) => mergeTreatmentTypeOption(prev, created.type));
      selectTreatment(created);
      feedback.setSaveSuccess("Tratamiento creado correctamente.");
      return;
    }

    const current = catalog.selectedTreatment();
    if (!current) return;
    const updated = await adminClient.treatments.update.mutate({ id: current.id, ...payload });
    catalog.setTreatments((prev) =>
      sortTreatmentsCatalog(prev.map((t) => (t.id === updated.id ? updated : t))),
    );
    catalog.setTypes((prev) => mergeTreatmentTypeOption(prev, updated.type));
    hydrateForm(updated);
    feedback.setSaveSuccess("Tratamiento actualizado correctamente.");
  } catch (error) {
    feedback.setSaveError(
      error instanceof Error ? error.message : "No se pudo guardar el tratamiento.",
    );
  } finally {
    feedback.setSaving(false);
  }
}

async function deleteTreatmentRecord(params: {
  adminClient: AdminApiClient;
  feedback: EditorFeedbackSignals;
  catalog: CatalogFilterSignals;
  selectTreatment: (treatment: AdminTreatmentDetail) => void;
}): Promise<void> {
  const { adminClient, feedback, catalog, selectTreatment } = params;
  const current = catalog.selectedTreatment();
  if (!current) return;
  feedback.setDeleting(true);
  feedback.setSaveError(null);
  try {
    await adminClient.treatments.delete.mutate({ id: current.id });
    const remaining = catalog.treatments().filter((t) => t.id !== current.id);
    catalog.setTreatments(remaining);
    feedback.setConfirmDelete(false);
    if (remaining[0]) selectTreatment(remaining[0]);
    else catalog.setSelectedId(null);
  } catch (error) {
    feedback.setSaveError(
      error instanceof Error ? error.message : "No se pudo eliminar el tratamiento.",
    );
  } finally {
    feedback.setDeleting(false);
  }
}

export function createTratamientosEditorState(getAdminClient: () => AdminApiClient) {
  const feedback = createEditorFeedbackSignals();
  const catalog = createCatalogFilterSignals();
  const form = createTreatmentFormState();

  const hydrateForm = (treatment: AdminTreatmentDetail | null) => {
    form.hydrate(treatment);
    feedback.resetFeedback();
  };
  const selectTreatment = (treatment: AdminTreatmentDetail) => {
    catalog.setSelectedId(treatment.id);
    hydrateForm(treatment);
  };
  const startNew = () => {
    catalog.setSelectedId(NEW_TREATMENT_ID);
    hydrateForm(null);
  };

  const reloadCatalog = () =>
    loadTreatmentsCatalog({ adminClient: getAdminClient(), feedback, catalog, selectTreatment });

  onMount(() => {
    void reloadCatalog();
  });

  const handleSave = (event: SubmitEvent) => {
    event.preventDefault();
    return persistTreatmentDraft({
      adminClient: getAdminClient(),
      feedback,
      catalog,
      draft: form.readDraft(),
      selectTreatment,
      hydrateForm,
    });
  };
  const handleDelete = () =>
    deleteTreatmentRecord({ adminClient: getAdminClient(), feedback, catalog, selectTreatment });

  return {
    ...feedback,
    ...catalog,
    form,
    hydrateForm,
    selectTreatment,
    startNew,
    reloadCatalog,
    handleSave,
    handleDelete,
  };
}
