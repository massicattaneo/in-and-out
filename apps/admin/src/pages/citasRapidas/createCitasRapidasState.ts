import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminProcessDetail, AdminProcessTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import {
  createCitaRapidaFormActions,
  createCitaRapidaFormSignals,
  filterAvailableTreatments,
  filterCitasRapidasByQuery,
  NEW_CITA_RAPIDA_ID,
  sortCitasRapidasBySummary,
  syncSelectionAfterLoad,
  type CitaRapidaFormSignals,
} from "./citaRapidaDraft";

interface CitaRapidaMutationStatus {
  saving: Accessor<boolean>;
  setSaving: Setter<boolean>;
  deleting: Accessor<boolean>;
  setDeleting: Setter<boolean>;
  confirmDelete: Accessor<boolean>;
  setConfirmDelete: Setter<boolean>;
  saveError: Accessor<string | null>;
  setSaveError: Setter<string | null>;
  saveSuccess: Accessor<string | null>;
  setSaveSuccess: Setter<string | null>;
  resetFeedback: () => void;
}

function createCitaRapidaMutationStatus(): CitaRapidaMutationStatus {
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

interface CitaRapidaSaveParams {
  getAdminClient: () => AdminApiClient;
  isCreating: Accessor<boolean>;
  selectedCita: Accessor<AdminProcessDetail | null>;
  fields: CitaRapidaFormSignals;
  status: CitaRapidaMutationStatus;
  setItems: Setter<AdminProcessDetail[]>;
  selectCita: (item: AdminProcessDetail) => void;
  hydrateForm: (item: AdminProcessDetail | null) => void;
}

function createCitaRapidaSaveAction(params: CitaRapidaSaveParams) {
  const persistNewCita = async () => {
    const created = await params.getAdminClient().processes.create.mutate({
      summary: params.fields.summary().trim(),
      duration: params.fields.duration(),
      treatments: params.fields.selectedTreatments(),
    });
    params.setItems((prev) => sortCitasRapidasBySummary([...prev, created]));
    params.selectCita(created);
    params.status.setSaveSuccess("Cita rápida creada correctamente.");
  };

  const persistUpdatedCita = async (current: AdminProcessDetail) => {
    const updated = await params.getAdminClient().processes.update.mutate({
      processId: current.processId,
      summary: params.fields.summary().trim(),
      duration: params.fields.duration(),
      treatments: params.fields.selectedTreatments(),
    });
    params.setItems((prev) =>
      sortCitasRapidasBySummary(
        prev.map((item) => (item.processId === updated.processId ? updated : item)),
      ),
    );
    params.hydrateForm(updated);
    params.status.setSaveSuccess("Cita rápida actualizada correctamente.");
  };

  return async (event: SubmitEvent) => {
    event.preventDefault();
    params.status.setSaving(true);
    params.status.setSaveError(null);
    params.status.setSaveSuccess(null);

    try {
      if (params.isCreating()) {
        await persistNewCita();
        return;
      }
      const current = params.selectedCita();
      if (!current) return;
      await persistUpdatedCita(current);
    } catch (error) {
      params.status.setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar la cita rápida.",
      );
    } finally {
      params.status.setSaving(false);
    }
  };
}

interface CitaRapidaDeleteParams {
  getAdminClient: () => AdminApiClient;
  selectedCita: Accessor<AdminProcessDetail | null>;
  items: Accessor<AdminProcessDetail[]>;
  setItems: Setter<AdminProcessDetail[]>;
  status: CitaRapidaMutationStatus;
  selectCita: (item: AdminProcessDetail) => void;
  clearSelection: () => void;
}

function createCitaRapidaDeleteAction(params: CitaRapidaDeleteParams) {
  return async () => {
    const current = params.selectedCita();
    if (!current) return;
    params.status.setDeleting(true);
    params.status.setSaveError(null);
    try {
      await params.getAdminClient().processes.delete.mutate({ processId: current.processId });
      const remaining = params.items().filter((item) => item.processId !== current.processId);
      params.setItems(remaining);
      params.status.setConfirmDelete(false);
      if (remaining[0]) params.selectCita(remaining[0]);
      else params.clearSelection();
    } catch (error) {
      params.status.setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar la cita rápida.",
      );
    } finally {
      params.status.setDeleting(false);
    }
  };
}

interface CitasRapidasLoaderParams {
  getAdminClient: () => AdminApiClient;
  selectedId: Accessor<number | null>;
  setItems: Setter<AdminProcessDetail[]>;
  setTreatments: Setter<AdminProcessTreatmentOption[]>;
  selectCita: (item: AdminProcessDetail) => void;
  clearSelection: () => void;
}

function createCitasRapidasLoader(params: CitasRapidasLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadCitasRapidas = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await params.getAdminClient().processes.list.query();
      params.setItems(response.processes);
      params.setTreatments(response.treatments);
      syncSelectionAfterLoad({
        currentId: params.selectedId(),
        items: response.processes,
        onSelect: params.selectCita,
        onClear: params.clearSelection,
      });
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar las citas rápidas.",
      );
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadCitasRapidas };
}

interface CitasRapidasCatalogParams {
  items: Accessor<AdminProcessDetail[]>;
  treatments: Accessor<AdminProcessTreatmentOption[]>;
  selectedId: Accessor<number | null>;
  search: Accessor<string>;
  fields: CitaRapidaFormSignals;
}

function createCitasRapidasDerived(params: CitasRapidasCatalogParams) {
  const isCreating = createMemo(() => params.selectedId() === NEW_CITA_RAPIDA_ID);
  const selectedCita = createMemo(() =>
    isCreating()
      ? null
      : (params.items().find((item) => item.processId === params.selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedCita()));
  const filteredItems = createMemo(() =>
    filterCitasRapidasByQuery(params.items(), params.search()),
  );
  const filteredTreatmentOptions = createMemo(() =>
    filterAvailableTreatments(
      params.treatments(),
      params.fields.selectedTreatments(),
      params.fields.treatmentSearch(),
    ),
  );

  return { isCreating, selectedCita, hasSelection, filteredItems, filteredTreatmentOptions };
}

interface CitaRapidaMutationsParams {
  getAdminClient: () => AdminApiClient;
  isCreating: Accessor<boolean>;
  selectedCita: Accessor<AdminProcessDetail | null>;
  items: Accessor<AdminProcessDetail[]>;
  setItems: Setter<AdminProcessDetail[]>;
  fields: CitaRapidaFormSignals;
  status: CitaRapidaMutationStatus;
  selectCita: (item: AdminProcessDetail) => void;
  clearSelection: () => void;
  hydrateForm: (item: AdminProcessDetail | null) => void;
}

function createCitaRapidaMutations(params: CitaRapidaMutationsParams) {
  const handleSave = createCitaRapidaSaveAction(params);
  const handleDelete = createCitaRapidaDeleteAction(params);
  return { handleSave, handleDelete };
}

export function createCitasRapidasState(getAdminClient: () => AdminApiClient) {
  const [items, setItems] = createSignal<AdminProcessDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminProcessTreatmentOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<number | null>(null);
  const [search, setSearch] = createSignal("");

  const fields = createCitaRapidaFormSignals();
  const status = createCitaRapidaMutationStatus();
  const form = createCitaRapidaFormActions(fields, status.resetFeedback);
  const derived = createCitasRapidasDerived({ items, treatments, selectedId, search, fields });

  const clearSelection = () => setSelectedId(null);
  const selectCita = (item: AdminProcessDetail) => {
    setSelectedId(item.processId);
    form.hydrate(item);
  };
  const startNew = () => {
    setSelectedId(NEW_CITA_RAPIDA_ID);
    form.hydrate(null);
  };
  const resetForm = () => form.hydrate(derived.isCreating() ? null : derived.selectedCita());

  const loader = createCitasRapidasLoader({
    getAdminClient,
    selectedId,
    setItems,
    setTreatments,
    selectCita,
    clearSelection,
  });
  const mutations = createCitaRapidaMutations({
    getAdminClient,
    isCreating: derived.isCreating,
    selectedCita: derived.selectedCita,
    items,
    setItems,
    fields,
    status,
    selectCita,
    clearSelection,
    hydrateForm: form.hydrate,
  });

  onMount(() => {
    void loader.loadCitasRapidas();
  });

  return {
    ...loader,
    ...derived,
    ...mutations,
    treatments,
    selectedId,
    search,
    setSearch,
    fields,
    form,
    status,
    selectCita,
    startNew,
    clearSelection,
    resetForm,
  };
}
