import type { AdminApiClient } from "@in-and-out/api-client";
import {
  stripTrailingSlashes,
  type AdminWorkerDetail,
  type AdminWorkerTreatmentOption,
} from "@in-and-out/domain";

export interface WorkerTreatmentAssignment {
  id: string;
  duration: number;
}

export interface WorkerFormState {
  id: string | null;
  index: number | null;
  fullName: string;
  label: string;
  email: string;
  photo: string;
  breakTimeDuration: number;
  autoAcceptHours: boolean;
  accessBlocked: boolean;
  isWaitingList: boolean;
  deleted: boolean;
  treatments: WorkerTreatmentAssignment[];
}

export type WorkerSelectionOutcome =
  { kind: "selected"; worker: AdminWorkerDetail } | { kind: "keep-new" } | { kind: "empty" };

export const BREAK_OPTIONS = [
  { value: 0, label: "Sin pausa (0 min)" },
  { value: 0.25, label: "15 minutos (0.25 h)" },
  { value: 0.5, label: "30 minutos (0.5 h)" },
  { value: 0.75, label: "45 minutos (0.75 h)" },
  { value: 1, label: "1 hora (1 h)" },
] as const;

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function createEmptyWorkerForm(): WorkerFormState {
  return {
    id: null,
    index: null,
    fullName: "",
    label: "",
    email: "",
    photo: "",
    breakTimeDuration: 0.5,
    autoAcceptHours: false,
    accessBlocked: false,
    isWaitingList: false,
    deleted: false,
    treatments: [],
  };
}

export function workerToForm(worker: AdminWorkerDetail): WorkerFormState {
  return {
    id: worker.id,
    index: worker.index,
    fullName: worker.fullName,
    label: worker.label,
    email: worker.email,
    photo: worker.photo,
    breakTimeDuration: worker.breakTimeDuration,
    autoAcceptHours: worker.autoAcceptHours,
    accessBlocked: worker.accessBlocked,
    isWaitingList: worker.isWaitingList,
    deleted: worker.deleted,
    treatments: worker.treatments.map((t) => ({ id: t.id, duration: t.duration })),
  };
}

export function resolveWorkerPhotoUrl(photo: string, apiBaseUrl: string): string {
  if (!photo) return "";
  if (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("data:")) {
    return photo;
  }
  const base = stripTrailingSlashes(apiBaseUrl);
  const path = photo.startsWith("/") ? photo : `/${photo}`;
  return `${base}${path}`;
}

export function pickWorkerAfterLoad(
  workers: AdminWorkerDetail[],
  targetId: string | "new" | null,
): WorkerSelectionOutcome {
  if (targetId && targetId !== "new") {
    const found = workers.find((w) => w.id === targetId);
    if (found) return { kind: "selected", worker: found };
  }
  if (targetId === "new") return { kind: "keep-new" };

  const first = workers[0];
  return first ? { kind: "selected", worker: first } : { kind: "empty" };
}

export function filterWorkersByQuery(
  workers: AdminWorkerDetail[],
  query: string,
): AdminWorkerDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return workers;
  return workers.filter((w) =>
    [w.label, w.fullName, w.email, w.id].join(" ").toLowerCase().includes(normalized),
  );
}

export function filterAvailableTreatments(
  allTreatments: AdminWorkerTreatmentOption[],
  assignedTreatments: WorkerTreatmentAssignment[],
  query: string,
): AdminWorkerTreatmentOption[] {
  const assignedIds = new Set(assignedTreatments.map((t) => t.id));
  const normalized = query.trim().toLowerCase();
  return allTreatments.filter((t) => {
    if (!t.active || assignedIds.has(t.id)) return false;
    if (!normalized) return true;
    return t.title.toLowerCase().includes(normalized) || t.id.toLowerCase().includes(normalized);
  });
}

export function appendTreatmentToForm(
  form: WorkerFormState,
  treatment: AdminWorkerTreatmentOption,
): WorkerFormState {
  if (form.treatments.some((t) => t.id === treatment.id)) return form;
  const defaultDuration = Math.max(15, Math.round((treatment.averageDuration || 30) / 15) * 15);
  return {
    ...form,
    treatments: [...form.treatments, { id: treatment.id, duration: defaultDuration }],
  };
}

export function adjustTreatmentDurationInForm(
  form: WorkerFormState,
  treatmentId: string,
  deltaMinutes: number,
): WorkerFormState {
  return {
    ...form,
    treatments: form.treatments.map((item) =>
      item.id === treatmentId
        ? { ...item, duration: Math.max(15, item.duration + deltaMinutes) }
        : item,
    ),
  };
}

export function removeTreatmentFromForm(
  form: WorkerFormState,
  treatmentId: string,
): WorkerFormState {
  return {
    ...form,
    treatments: form.treatments.filter((item) => item.id !== treatmentId),
  };
}

export function validateWorkerPhotoFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Formato no soportado. Usa JPEG, PNG o WebP.";
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
    return "La imagen no puede superar los 5 MB.";
  }
  return null;
}

export async function uploadWorkerPhoto(apiBaseUrl: string, file: File): Promise<string> {
  const uploadBody = new FormData();
  uploadBody.append("file", file);
  const base = stripTrailingSlashes(apiBaseUrl);
  const response = await fetch(`${base}/api/admin/workers/photo`, {
    method: "POST",
    credentials: "include",
    body: uploadBody,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    path?: string;
    error?: string;
  };
  if (!response.ok || !payload.path) {
    throw new Error(payload.error ?? "No se pudo subir la imagen");
  }
  return payload.path;
}

export async function persistWorkerForm(
  adminClient: AdminApiClient,
  current: WorkerFormState,
): Promise<{ savedId: string; message: string }> {
  const payload = {
    fullName: current.fullName.trim(),
    label: current.label.trim(),
    email: current.email.trim(),
    photo: current.photo.trim(),
    breakTimeDuration: current.breakTimeDuration,
    autoAcceptHours: current.autoAcceptHours,
    accessBlocked: current.accessBlocked,
    isWaitingList: current.isWaitingList,
    treatments: current.treatments,
  };

  if (current.id === null) {
    const created = await adminClient.workers.create.mutate(payload);
    return { savedId: created.id, message: "Empleado creado correctamente" };
  }

  const updated = await adminClient.workers.update.mutate({
    id: current.id,
    ...payload,
  });
  return {
    savedId: updated.id,
    message: current.accessBlocked
      ? "Cambios guardados y sesiones activas del empleado cerradas"
      : "Cambios guardados correctamente",
  };
}
