import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminWorkerDetail,
  AdminWorkerTreatmentOption,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";

export interface WorkersTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  onManageHolidays?: (workerIndex: number) => void;
}

interface WorkerFormState {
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
  treatments: Array<{ id: string; duration: number }>;
}

const BREAK_OPTIONS = [
  { value: 0, label: "Sin pausa (0 min)" },
  { value: 0.25, label: "15 minutos (0.25 h)" },
  { value: 0.5, label: "30 minutos (0.5 h)" },
  { value: 0.75, label: "45 minutos (0.75 h)" },
  { value: 1, label: "1 hora (1 h)" },
] as const;

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function createEmptyForm(): WorkerFormState {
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

function workerToForm(worker: AdminWorkerDetail): WorkerFormState {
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

function resolvePhotoUrl(photo: string, apiBaseUrl: string): string {
  if (!photo) return "";
  if (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("data:")) {
    return photo;
  }
  const base = apiBaseUrl.replace(/\/+$/, "");
  const path = photo.startsWith("/") ? photo : `/${photo}`;
  return `${base}${path}`;
}

export function WorkersTab(props: WorkersTabProps) {
  const [includeDeleted, setIncludeDeleted] = createSignal(false);
  const [workers, setWorkers] = createSignal<AdminWorkerDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminWorkerTreatmentOption[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [searchQuery, setSearchQuery] = createSignal("");
  const [treatmentSearch, setTreatmentSearch] = createSignal("");

  const [selectedId, setSelectedId] = createSignal<string | "new" | null>(null);
  const [form, setForm] = createSignal<WorkerFormState>(createEmptyForm());
  const [saving, setSaving] = createSignal(false);
  const [saveMessage, setSaveMessage] = createSignal<string | null>(null);
  const [formError, setFormError] = createSignal<string | null>(null);

  // Photo upload state
  const [uploadingPhoto, setUploadingPhoto] = createSignal(false);
  const [photoError, setPhotoError] = createSignal<string | null>(null);
  const [dragActive, setDragActive] = createSignal(false);
  let fileInputRef: HTMLInputElement | undefined;

  // Delete modal state
  const [confirmDeleteOpen, setConfirmDeleteOpen] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);

  const loadWorkers = async (selectWorkerId?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.workers.list.query({
        includeDeleted: includeDeleted(),
      });
      setWorkers(res.workers);
      setTreatments(res.treatments);

      const targetId = selectWorkerId ?? selectedId();
      if (targetId && targetId !== "new") {
        const found = res.workers.find((w) => w.id === targetId);
        if (found) {
          setSelectedId(found.id);
          setForm(workerToForm(found));
          return;
        }
      }
      if (targetId === "new") return;

      const first = res.workers[0];
      if (first) {
        setSelectedId(first.id);
        setForm(workerToForm(first));
      } else {
        setSelectedId(null);
        setForm(createEmptyForm());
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

  const filteredWorkers = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    const list = workers();
    if (!q) return list;
    return list.filter((w) =>
      [w.label, w.fullName, w.email, w.id].join(" ").toLowerCase().includes(q),
    );
  });

  const treatmentTitleMap = createMemo(() => {
    const map = new Map<string, AdminWorkerTreatmentOption>();
    for (const t of treatments()) {
      map.set(t.id, t);
    }
    return map;
  });

  const availableTreatmentsToAdd = createMemo(() => {
    const assignedIds = new Set(form().treatments.map((t) => t.id));
    const q = treatmentSearch().trim().toLowerCase();
    return treatments().filter((t) => {
      if (!t.active) return false;
      if (assignedIds.has(t.id)) return false;
      if (!q) return true;
      return t.title.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
    });
  });

  const selectWorker = (worker: AdminWorkerDetail) => {
    setSelectedId(worker.id);
    setForm(workerToForm(worker));
    setFormError(null);
    setSaveMessage(null);
    setPhotoError(null);
  };

  const startNewWorker = () => {
    setSelectedId("new");
    setForm(createEmptyForm());
    setFormError(null);
    setSaveMessage(null);
    setPhotoError(null);
  };

  const updateField = <K extends keyof WorkerFormState>(key: K, value: WorkerFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaveMessage(null);
  };

  const addTreatment = (treatment: AdminWorkerTreatmentOption) => {
    const defaultDuration = Math.max(
      15,
      Math.round((treatment.averageDuration || 30) / 15) * 15,
    );
    setForm((prev) => {
      if (prev.treatments.some((t) => t.id === treatment.id)) return prev;
      return {
        ...prev,
        treatments: [...prev.treatments, { id: treatment.id, duration: defaultDuration }],
      };
    });
    setSaveMessage(null);
  };

  const adjustTreatmentDuration = (treatmentId: string, deltaMinutes: number) => {
    setForm((prev) => ({
      ...prev,
      treatments: prev.treatments.map((item) =>
        item.id === treatmentId
          ? { ...item, duration: Math.max(15, item.duration + deltaMinutes) }
          : item,
      ),
    }));
    setSaveMessage(null);
  };

  const removeTreatment = (treatmentId: string) => {
    setForm((prev) => ({
      ...prev,
      treatments: prev.treatments.filter((item) => item.id !== treatmentId),
    }));
    setSaveMessage(null);
  };

  const handlePhotoUpload = async (file: File) => {
    setPhotoError(null);
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setPhotoError("Formato no soportado. Usa JPEG, PNG o WebP.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
      setPhotoError("La imagen no puede superar los 5 MB.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const token = props.getBearerToken();
      const base = props.apiBaseUrl.replace(/\/+$/, "");
      const response = await fetch(`${base}/api/admin/workers/photo`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        path?: string;
        error?: string;
      };
      if (!response.ok || !payload.path) {
        throw new Error(payload.error ?? "No se pudo subir la imagen");
      }

      updateField("photo", payload.path);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Error subiendo la imagen");
    } finally {
      setUploadingPhoto(false);
    }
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
        const created = await props.adminClient.workers.create.mutate(payload);
        await loadWorkers(created.id);
        setSaveMessage("Empleado creado correctamente");
      } else {
        const updated = await props.adminClient.workers.update.mutate({
          id: current.id,
          ...payload,
        });
        await loadWorkers(updated.id);
        setSaveMessage(
          current.accessBlocked
            ? "Cambios guardados y sesiones activas del empleado cerradas"
            : "Cambios guardados correctamente",
        );
      }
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
      {/* Left Master List */}
      <aside class="flex min-h-0 flex-col gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs lg:col-span-4 lg:h-full">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-stone-900">Equipo ({filteredWorkers().length})</h2>
          <button
            type="button"
            onClick={startNewWorker}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322]"
          >
            + Nuevo empleado
          </button>
        </div>

        <input
          type="text"
          aria-label="Buscar empleado"
          value={searchQuery()}
          onInput={(e) => setSearchQuery(e.currentTarget.value)}
          placeholder="Buscar por nombre o correo..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />

        <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
          <input
            type="checkbox"
            checked={includeDeleted()}
            onChange={(e) => setIncludeDeleted(e.currentTarget.checked)}
            class="accent-[#56ab29]"
          />
          Mostrar inactivos
        </label>

        <Show when={loadError()}>
          {(err) => (
            <p role="alert" class="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {err()}
            </p>
          )}
        </Show>

        <Show
          when={!loading()}
          fallback={<p class="py-6 text-center text-xs text-stone-500">Cargando equipo...</p>}
        >
          <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
            <Show
              when={filteredWorkers().length > 0}
              fallback={
                <p class="py-6 text-center text-xs text-stone-500">
                  No se encontraron empleados.
                </p>
              }
            >
              <For each={filteredWorkers()}>
                {(worker) => {
                  const isSelected = () => selectedId() === worker.id;
                  return (
                    <button
                      type="button"
                      onClick={() => selectWorker(worker)}
                      class={
                        isSelected()
                          ? "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#56ab29] bg-[#f5faf2] px-3 py-2.5 text-left transition"
                          : "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-3 py-2.5 text-left transition hover:bg-stone-50"
                      }
                    >
                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="truncate text-xs font-semibold text-stone-900">
                            {worker.label}
                          </span>
                          <Show when={worker.isWaitingList}>
                            <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                              Lista espera
                            </span>
                          </Show>
                          <Show when={worker.accessBlocked}>
                            <span class="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                              Bloqueado
                            </span>
                          </Show>
                          <Show when={worker.deleted}>
                            <span class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-700">
                              Baja
                            </span>
                          </Show>
                        </div>
                        <p class="truncate text-[11px] text-stone-500">{worker.fullName}</p>
                      </div>
                      <span class="shrink-0 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                        #{worker.index}
                      </span>
                    </button>
                  );
                }}
              </For>
            </Show>
          </div>
        </Show>
      </aside>

      {/* Right Detail Form */}
      <div class="min-h-0 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs lg:col-span-8 lg:h-full lg:overflow-y-auto">
        <Show
          when={selectedId() !== null}
          fallback={
            <div class="py-12 text-center">
              <p class="text-sm font-medium text-stone-700">
                Selecciona un empleado o crea uno nuevo
              </p>
            </div>
          }
        >
          <form class="space-y-6" onSubmit={(e) => void handleSave(e)}>
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h2 class="text-base font-semibold text-stone-900">
                  {form().id === null ? "Nuevo empleado" : `${form().label} (${form().fullName})`}
                </h2>
                <Show when={form().id !== null}>
                  <p class="mt-0.5 text-[11px] text-stone-500">
                    ID: {form().id} · Índice: #{form().index}
                  </p>
                </Show>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <Show when={form().index !== null && props.onManageHolidays}>
                  <button
                    type="button"
                    onClick={() => props.onManageHolidays?.(form().index!)}
                    class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                  >
                    Gestionar vacaciones →
                  </button>
                </Show>
                <Show when={form().id !== null && !form().deleted}>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    class="cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                  >
                    Eliminar (baja)
                  </button>
                </Show>
              </div>
            </div>

            {/* Profile Photo Upload */}
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div class="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
                <Show
                  when={form().photo}
                  fallback={
                    <span class="text-lg font-bold text-stone-400">
                      {(form().label || form().fullName || "?").slice(0, 2).toUpperCase()}
                    </span>
                  }
                >
                  <img
                    src={resolvePhotoUrl(form().photo, props.apiBaseUrl)}
                    alt={`Foto de ${form().label || "empleado"}`}
                    class="h-full w-full object-cover"
                  />
                </Show>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer?.files?.[0];
                  if (dropped) void handlePhotoUpload(dropped);
                }}
                class={
                  dragActive()
                    ? "flex-1 rounded-2xl border-2 border-dashed border-[#56ab29] bg-[#f5faf2] p-3.5 transition"
                    : "flex-1 rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 p-3.5 transition"
                }
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="Foto de perfil"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  onChange={(e) => {
                    const selected = e.currentTarget.files?.[0];
                    if (selected) void handlePhotoUpload(selected);
                    e.currentTarget.value = "";
                  }}
                />
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-semibold text-stone-800">Foto de perfil</p>
                    <p class="text-[11px] text-stone-500">
                      Arrastra una imagen o selecciona archivo (JPEG, PNG, WebP · máx. 5 MB)
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingPhoto()}
                      onClick={() => fileInputRef?.click()}
                      class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 transition hover:bg-stone-50 disabled:opacity-50"
                    >
                      {uploadingPhoto()
                        ? "Subiendo..."
                        : form().photo
                          ? "Cambiar foto"
                          : "Subir foto"}
                    </button>
                    <Show when={form().photo}>
                      <button
                        type="button"
                        onClick={() => updateField("photo", "")}
                        class="cursor-pointer rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Quitar
                      </button>
                    </Show>
                  </div>
                </div>
                <Show when={photoError()}>
                  {(msg) => <p class="mt-2 text-xs font-medium text-rose-700">{msg()}</p>}
                </Show>
              </div>
            </div>

            {/* Basic HR fields */}
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label for="worker-full-name" class="block text-xs font-semibold text-stone-600">
                  Nombre completo
                </label>
                <input
                  id="worker-full-name"
                  type="text"
                  required
                  value={form().fullName}
                  onInput={(e) => updateField("fullName", e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <div>
                <label for="worker-label" class="block text-xs font-semibold text-stone-600">
                  Nombre calendario
                </label>
                <input
                  id="worker-label"
                  type="text"
                  required
                  value={form().label}
                  onInput={(e) => updateField("label", e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <div>
                <label for="worker-email" class="block text-xs font-semibold text-stone-600">
                  Correo personal
                </label>
                <input
                  id="worker-email"
                  type="email"
                  value={form().email}
                  onInput={(e) => updateField("email", e.currentTarget.value)}
                  placeholder="empleado@inandoutbelleza.es"
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <div>
                <label for="worker-break" class="block text-xs font-semibold text-stone-600">
                  Pausa comida
                </label>
                <select
                  id="worker-break"
                  value={String(form().breakTimeDuration)}
                  onChange={(e) => updateField("breakTimeDuration", Number(e.currentTarget.value))}
                  class="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                >
                  <For each={BREAK_OPTIONS}>
                    {(opt) => <option value={String(opt.value)}>{opt.label}</option>}
                  </For>
                </select>
              </div>
            </div>

            <div class="flex flex-wrap gap-6">
              <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form().autoAcceptHours}
                  onChange={(e) => updateField("autoAcceptHours", e.currentTarget.checked)}
                  class="accent-[#56ab29]"
                />
                Firma horario diario automático
              </label>

              <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form().isWaitingList}
                  onChange={(e) => updateField("isWaitingList", e.currentTarget.checked)}
                  class="accent-[#56ab29]"
                />
                Es una lista de espera
              </label>

              <div class="group relative inline-flex items-center gap-1.5">
                <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-rose-700">
                  <input
                    type="checkbox"
                    checked={form().accessBlocked}
                    onChange={(e) => updateField("accessBlocked", e.currentTarget.checked)}
                    class="accent-rose-600"
                  />
                  Bloquear acceso
                </label>
                <span
                  tabIndex={0}
                  role="note"
                  aria-label="Impide iniciar sesión en la app de empleados y cierra inmediatamente todas sus sesiones activas."
                  title="Impide iniciar sesión en la app de empleados y cierra inmediatamente todas sus sesiones activas."
                  class="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-stone-300 bg-stone-100 text-[10px] font-bold text-stone-600 focus:outline-none focus:ring-2 focus:ring-rose-300"
                >
                  ?
                </span>
                <div class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-lg bg-stone-900 px-3 py-2 text-[11px] leading-snug text-white shadow-lg group-focus-within:block group-hover:block">
                  Impide que el empleado inicie sesión en la app de empleados y cierra inmediatamente todas sus sesiones activas.
                </div>
              </div>
            </div>

            {/* Treatments Capabilities */}
            <div class="space-y-3 border-t border-stone-200 pt-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-xs font-semibold tracking-wide text-stone-800 uppercase">
                    Tratamientos habilitados ({form().treatments.length})
                  </h3>
                  <p class="text-[11px] text-stone-500">
                    Ajusta la duración personalizada en bloques de 15 minutos.
                  </p>
                </div>
              </div>

              <div class="rounded-xl border border-stone-200 bg-stone-50/50 p-3">
                <input
                  type="text"
                  aria-label="Buscar tratamiento para añadir"
                  value={treatmentSearch()}
                  onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
                  placeholder="Añadir tratamiento activo..."
                  class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
                />
                <Show when={availableTreatmentsToAdd().length > 0}>
                  <div class="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                    <For each={availableTreatmentsToAdd().slice(0, 20)}>
                      {(treatment) => (
                        <button
                          type="button"
                          onClick={() => addTreatment(treatment)}
                          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 transition hover:border-[#56ab29] hover:bg-[#f5faf2] hover:text-stone-950"
                        >
                          + {treatment.title} ({treatment.averageDuration}′)
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
              </div>

              <Show
                when={form().treatments.length > 0}
                fallback={
                  <p class="text-xs text-stone-500">
                    Ningún tratamiento habilitado para este empleado.
                  </p>
                }
              >
                <div class="divide-y divide-stone-100 rounded-xl border border-stone-200">
                  <For each={form().treatments}>
                    {(item) => {
                      const info = () => treatmentTitleMap().get(item.id);
                      return (
                        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div class="min-w-0">
                            <span class="font-medium text-stone-900">
                              {info()?.title ?? item.id}
                            </span>
                            <span class="ml-2 text-[10px] text-stone-400">{item.id}</span>
                          </div>
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Restar 15 minutos a ${info()?.title ?? item.id}`}
                              disabled={item.duration <= 15}
                              onClick={() => adjustTreatmentDuration(item.id, -15)}
                              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                            >
                              -15′
                            </button>
                            <span class="min-w-[44px] text-center font-semibold text-stone-800">
                              {item.duration} min
                            </span>
                            <button
                              type="button"
                              aria-label={`Sumar 15 minutos a ${info()?.title ?? item.id}`}
                              onClick={() => adjustTreatmentDuration(item.id, 15)}
                              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                            >
                              +15′
                            </button>
                            <button
                              type="button"
                              aria-label={`Quitar ${info()?.title ?? item.id}`}
                              onClick={() => removeTreatment(item.id)}
                              class="ml-1 cursor-pointer rounded-lg border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </div>

            <Show when={formError()}>
              {(err) => (
                <p
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {err()}
                </p>
              )}
            </Show>

            <Show when={saveMessage()}>
              {(msg) => (
                <p
                  role="status"
                  class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                >
                  {msg()}
                </p>
              )}
            </Show>

            <div class="flex justify-end gap-2 border-t border-stone-200 pt-4">
              <button
                type="submit"
                disabled={saving()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
              >
                {saving()
                  ? "Guardando..."
                  : form().id === null
                    ? "Crear empleado"
                    : "Guardar cambios"}
              </button>
            </div>
          </form>
        </Show>
      </div>

      {/* Soft-delete confirmation dialog */}
      <Show when={confirmDeleteOpen()}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar baja de empleado"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
            <h2 class="text-sm font-semibold text-stone-900">Dar de baja al empleado</h2>
            <p class="mt-2 text-xs text-stone-600">
              ¿Seguro que deseas marcar como baja a{" "}
              <strong class="text-stone-900">{form().fullName || form().label}</strong>? Se
              eliminará su correo para revocar el acceso OTP, conservando su historial.
            </p>
            <div class="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting()}
                onClick={() => setConfirmDeleteOpen(false)}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting()}
                onClick={() => void handleConfirmDelete()}
                class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting() ? "Eliminando..." : "Confirmar baja"}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
