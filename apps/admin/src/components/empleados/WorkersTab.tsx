import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminWorkerDetail, AdminWorkerTreatmentOption } from "@in-and-out/domain";
import { createEffect, createSignal } from "solid-js";
import { WorkerAppGuideModal } from "./workers/WorkerAppGuideModal";
import { WorkerDeleteDialog } from "./workers/WorkerDeleteDialog";
import { WorkerDetailForm } from "./workers/WorkerDetailForm";
import { WorkerMasterList } from "./workers/WorkerMasterList";
import {
  adjustTreatmentDurationInForm,
  appendTreatmentToForm,
  createEmptyWorkerForm,
  persistWorkerForm,
  pickWorkerAfterLoad,
  removeTreatmentFromForm,
  workerToForm,
  type WorkerFormState,
} from "./workers/workerForm";

export interface WorkersTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  onManageHolidays?: (workerIndex: number) => void;
}

export function WorkersTab(props: WorkersTabProps) {
  const [includeDeleted, setIncludeDeleted] = createSignal(false);
  const [workers, setWorkers] = createSignal<AdminWorkerDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminWorkerTreatmentOption[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [selectedId, setSelectedId] = createSignal<string | "new" | null>(null);
  const [form, setForm] = createSignal<WorkerFormState>(createEmptyWorkerForm());
  const [saving, setSaving] = createSignal(false);
  const [saveMessage, setSaveMessage] = createSignal<string | null>(null);
  const [formError, setFormError] = createSignal<string | null>(null);
  const [photoError, setPhotoError] = createSignal<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [guideInitialIds, setGuideInitialIds] = createSignal<string[] | null>(null);

  const loadWorkers = async (selectWorkerId?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.workers.list.query({ includeDeleted: includeDeleted() });
      setWorkers(res.workers);
      setTreatments(res.treatments);
      const outcome = pickWorkerAfterLoad(res.workers, selectWorkerId ?? selectedId());
      if (outcome.kind === "selected") {
        setSelectedId(outcome.worker.id);
        setForm(workerToForm(outcome.worker));
      } else if (outcome.kind === "empty") {
        setSelectedId(null);
        setForm(createEmptyWorkerForm());
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudieron cargar los empleados");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    includeDeleted();
    void loadWorkers();
  });

  const applySelection = (nextId: string | "new", nextForm: WorkerFormState) => {
    setSelectedId(nextId);
    setForm(nextForm);
    setFormError(null);
    setSaveMessage(null);
    setPhotoError(null);
  };

  const mutateForm = (updater: (prev: WorkerFormState) => WorkerFormState) => {
    setForm(updater);
    setSaveMessage(null);
  };

  const updateField = <K extends keyof WorkerFormState>(key: K, value: WorkerFormState[K]) => {
    mutateForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: SubmitEvent) => {
    e.preventDefault();
    const current = form();
    if (!current.fullName.trim() || !current.label.trim()) {
      setFormError("Nombre completo y nombre de calendario son obligatorios");
      return;
    }
    setSaving(true);
    setFormError(null);
    setSaveMessage(null);
    try {
      const result = await persistWorkerForm(props.adminClient, current);
      await loadWorkers(result.savedId);
      setSaveMessage(result.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudieron guardar los cambios");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const id = form().id;
    if (!id) return;
    setDeleting(true);
    setFormError(null);
    try {
      await props.adminClient.workers.delete.mutate({ id });
      setConfirmDeleteOpen(false);
      setSelectedId(null);
      await loadWorkers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo eliminar el empleado");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div class="grid min-h-0 grid-cols-1 gap-5 lg:h-full lg:grid-cols-12">
      <WorkerMasterList
        workers={workers()}
        selectedId={selectedId()}
        includeDeleted={includeDeleted()}
        loading={loading()}
        loadError={loadError()}
        onIncludeDeletedChange={setIncludeDeleted}
        onStartNewWorker={() => applySelection("new", createEmptyWorkerForm())}
        onOpenAppGuide={() => setGuideInitialIds([])}
        onSelectWorker={(worker) => applySelection(worker.id, workerToForm(worker))}
      />
      <WorkerDetailForm
        selectedId={selectedId()}
        form={form()}
        allTreatments={treatments()}
        apiBaseUrl={props.apiBaseUrl}
        saving={saving()}
        formError={formError()}
        saveMessage={saveMessage()}
        photoError={photoError()}
        onManageHolidays={props.onManageHolidays}
        onSendAppGuideToWorker={(workerId) => setGuideInitialIds([workerId])}
        onRequestDelete={() => setConfirmDeleteOpen(true)}
        onFieldChange={updateField}
        onPhotoErrorChange={setPhotoError}
        onPhotoUploaded={(path) => updateField("photo", path)}
        onRemovePhoto={() => updateField("photo", "")}
        onAddTreatment={(t) => mutateForm((prev) => appendTreatmentToForm(prev, t))}
        onAdjustTreatmentDuration={(id, delta) =>
          mutateForm((prev) => adjustTreatmentDurationInForm(prev, id, delta))
        }
        onRemoveTreatment={(id) => mutateForm((prev) => removeTreatmentFromForm(prev, id))}
        onSubmit={(e) => void handleSave(e)}
      />
      <WorkerDeleteDialog
        open={confirmDeleteOpen()}
        workerName={form().fullName || form().label}
        deleting={deleting()}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
      <WorkerAppGuideModal
        open={guideInitialIds() !== null}
        workers={workers()}
        initialWorkerIds={guideInitialIds() ?? []}
        adminClient={props.adminClient}
        onClose={() => setGuideInitialIds(null)}
        onSent={(summary) => {
          setGuideInitialIds(null);
          setSaveMessage(summary);
        }}
      />
    </div>
  );
}
