import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminProcessDetail, AdminProcessTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";

export interface CitasRapidasPageProps {
  adminClient: AdminApiClient;
}

const NEW_ID = -1;
const DURATION_OPTIONS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function CitasRapidasPage(props: CitasRapidasPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [processes, setProcesses] = createSignal<AdminProcessDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminProcessTreatmentOption[]>([]);
  const [selectedProcessId, setSelectedProcessId] = createSignal<number | null>(null);
  const [search, setSearch] = createSignal("");

  const [summary, setSummary] = createSignal("");
  const [duration, setDuration] = createSignal<number>(0.25);
  const [selectedTreatments, setSelectedTreatments] = createSignal<string[]>([]);
  const [treatmentSearch, setTreatmentSearch] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedProcessId() === NEW_ID);
  const selectedProcess = createMemo(() =>
    isCreating()
      ? null
      : processes().find((p) => p.processId === selectedProcessId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedProcess()));

  const filteredProcesses = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return processes();
    return processes().filter(
      (p) =>
        p.summary.toLowerCase().includes(q) || String(p.processId).includes(q),
    );
  });

  const filteredTreatmentOptions = createMemo(() => {
    const q = treatmentSearch().trim().toLowerCase();
    const chosen = new Set(selectedTreatments());
    return treatments()
      .filter((t) => !chosen.has(t.id))
      .filter((t) =>
        !q
          ? true
          : `${t.type}: ${t.title}`.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q),
      )
      .slice(0, 30);
  });

  const hydrateForm = (proc: AdminProcessDetail | null) => {
    setSummary(proc?.summary ?? "");
    setDuration(proc?.duration ?? 0.25);
    setSelectedTreatments(proc ? [...proc.treatments] : []);
    setTreatmentSearch("");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectProcess = (proc: AdminProcessDetail) => {
    setSelectedProcessId(proc.processId);
    hydrateForm(proc);
  };

  const startNew = () => {
    setSelectedProcessId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.processes.list.query();
      setProcesses(res.processes);
      setTreatments(res.treatments);
      const current = selectedProcessId();
      if (current !== null && current !== NEW_ID) {
        const found = res.processes.find((p) => p.processId === current) ?? res.processes[0] ?? null;
        if (found) selectProcess(found);
        else setSelectedProcessId(null);
      } else if (current === null && res.processes[0]) {
        selectProcess(res.processes[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar las citas rápidas.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const addTreatment = (id: string) => {
    setSelectedTreatments((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setTreatmentSearch("");
  };

  const removeTreatment = (id: string) => {
    setSelectedTreatments((prev) => prev.filter((item) => item !== id));
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      if (isCreating()) {
        const created = await props.adminClient.processes.create.mutate({
          summary: summary().trim(),
          duration: duration(),
          treatments: selectedTreatments(),
        });
        setProcesses((prev) =>
          [...prev, created].sort((a, b) => a.summary.localeCompare(b.summary, "es")),
        );
        selectProcess(created);
        setSaveSuccess("Cita rápida creada correctamente.");
      } else {
        const current = selectedProcess();
        if (!current) return;
        const updated = await props.adminClient.processes.update.mutate({
          processId: current.processId,
          summary: summary().trim(),
          duration: duration(),
          treatments: selectedTreatments(),
        });
        setProcesses((prev) =>
          prev
            .map((p) => (p.processId === updated.processId ? updated : p))
            .sort((a, b) => a.summary.localeCompare(b.summary, "es")),
        );
        hydrateForm(updated);
        setSaveSuccess("Cita rápida actualizada correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar la cita rápida.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedProcess();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.processes.delete.mutate({ processId: current.processId });
      const remaining = processes().filter((p) => p.processId !== current.processId);
      setProcesses(remaining);
      setConfirmDelete(false);
      if (remaining[0]) {
        selectProcess(remaining[0]);
      } else {
        setSelectedProcessId(null);
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar la cita rápida.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <CatalogMasterDetailLayout
      hasSelection={hasSelection()}
      onClearSelection={() => setSelectedProcessId(null)}
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Citas Rápidas</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nueva cita
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar cita rápida..."
              class="mt-3 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <Show when={loadError()}>
              {(err) => (
                <div class="m-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <div>{err()}</div>
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </Show>

            <Show
              when={!loading()}
              fallback={<p class="p-4 text-xs text-stone-500">Cargando citas rápidas...</p>}
            >
              <Show
                when={filteredProcesses().length > 0}
                fallback={
                  <p class="p-4 text-center text-xs text-stone-400">
                    No se encontraron citas rápidas.
                  </p>
                }
              >
                <div class="space-y-1">
                  <For each={filteredProcesses()}>
                    {(proc) => {
                      const isSelected = () => selectedProcessId() === proc.processId;
                      return (
                        <button
                          type="button"
                          onClick={() => selectProcess(proc)}
                          class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                            isSelected()
                              ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                              : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                          }`}
                        >
                          <div class="min-w-0">
                            <div class="truncate text-sm font-semibold">{proc.summary}</div>
                            <div class="truncate text-[11px] text-stone-500">
                              #{proc.processId} · {Math.round(proc.duration * 60)} min ·{" "}
                              {proc.treatments.length} tratamiento
                              {proc.treatments.length === 1 ? "" : "s"}
                            </div>
                          </div>
                        </button>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </Show>
          </div>
        </div>
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona una cita rápida o crea una nueva plantilla.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nueva cita rápida" : selectedProcess()?.summary}
              </h2>
              <Show when={!isCreating() && selectedProcess()}>
                {(proc) => (
                  <p class="text-xs text-stone-500">
                    ID proceso: <span class="font-mono">#{proc().processId}</span>
                  </p>
                )}
              </Show>
            </div>

            <Show when={!isCreating() && selectedProcess()}>
              <div class="flex items-center gap-2">
                <Show
                  when={confirmDelete()}
                  fallback={
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      Eliminar
                    </button>
                  }
                >
                  <button
                    type="button"
                    disabled={deleting()}
                    onClick={() => void handleDelete()}
                    class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleting() ? "Eliminando..." : "Confirmar eliminación"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
                  >
                    Cancelar
                  </button>
                </Show>
              </div>
            </Show>
          </div>

          <form onSubmit={(e) => void handleSave(e)} class="mt-5 space-y-5">
            <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-3">
              <div class="sm:col-span-2">
                <label
                  for="process-summary"
                  class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                >
                  Título *
                </label>
                <input
                  id="process-summary"
                  type="text"
                  required
                  value={summary()}
                  onInput={(e) => setSummary(e.currentTarget.value)}
                  placeholder="Ej. Bloqueo limpieza, Cita rápida cejas..."
                  class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  for="process-duration"
                  class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                >
                  Duración *
                </label>
                <select
                  id="process-duration"
                  value={duration()}
                  onChange={(e) => setDuration(Number(e.currentTarget.value))}
                  class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                >
                  <For each={DURATION_OPTIONS}>
                    {(val) => <option value={val}>{Math.round(val * 60)} minutos</option>}
                  </For>
                </select>
              </div>
            </section>

            <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <h3 class="text-sm font-semibold text-stone-900">Tratamientos asociados</h3>
              <p class="mt-0.5 text-xs text-stone-500">
                Opcionalmente vincula tratamientos del catálogo a esta plantilla rápida.
              </p>

              <div class="mt-3">
                <input
                  type="text"
                  value={treatmentSearch()}
                  onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
                  placeholder="Buscar tratamiento para añadir..."
                  class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                />

                <Show when={treatmentSearch().trim().length > 0}>
                  <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
                    <Show
                      when={filteredTreatmentOptions().length > 0}
                      fallback={
                        <p class="p-3 text-xs text-stone-400">Sin resultados.</p>
                      }
                    >
                      <For each={filteredTreatmentOptions()}>
                        {(trt) => (
                          <button
                            type="button"
                            onClick={() => addTreatment(trt.id)}
                            class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs text-stone-800 hover:bg-[#f2f9ee]"
                          >
                            <span>
                              <strong class="font-semibold">{trt.type}:</strong> {trt.title}
                            </span>
                            <span class="font-mono text-[10px] text-stone-400">{trt.id}</span>
                          </button>
                        )}
                      </For>
                    </Show>
                  </div>
                </Show>
              </div>

              <div class="mt-3 flex flex-wrap gap-2">
                <Show
                  when={selectedTreatments().length > 0}
                  fallback={
                    <p class="text-xs text-stone-400">Ningún tratamiento vinculado.</p>
                  }
                >
                  <For each={selectedTreatments()}>
                    {(trtId) => {
                      const info = () => treatments().find((t) => t.id === trtId);
                      return (
                        <span class="inline-flex items-center gap-1.5 rounded-full border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-1 text-xs font-medium text-[#36671b]">
                          <span>
                            {info() ? `${info()!.type}: ${info()!.title}` : trtId}
                          </span>
                          <button
                            type="button"
                            aria-label={`Quitar ${info()?.title ?? trtId}`}
                            onClick={() => removeTreatment(trtId)}
                            class="cursor-pointer text-stone-500 hover:text-rose-700"
                          >
                            ×
                          </button>
                        </span>
                      );
                    }}
                  </For>
                </Show>
              </div>
            </section>

            <Show when={saveError()}>
              {(err) => (
                <div
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
                >
                  {err()}
                </div>
              )}
            </Show>

            <Show when={saveSuccess()}>
              {(msg) => (
                <div
                  role="status"
                  class="rounded-xl border border-[#56ab29]/30 bg-[#f2f9ee] px-4 py-2.5 text-xs font-medium text-[#36671b]"
                >
                  {msg()}
                </div>
              )}
            </Show>

            <div class="flex justify-end">
              <button
                type="submit"
                disabled={saving()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
              >
                {saving() ? "Guardando..." : isCreating() ? "Crear cita rápida" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
