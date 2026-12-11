import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminEquipmentCenterOption,
  AdminEquipmentDetail,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";

export interface EquiposPageProps {
  adminClient: AdminApiClient;
}

const NEW_ID = "__new__";

type EditableInstallation = {
  centerId: LegacyCenterId;
  quantity: number;
  rooms: string[];
};

export function EquiposPage(props: EquiposPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [equipments, setEquipments] = createSignal<AdminEquipmentDetail[]>([]);
  const [centers, setCenters] = createSignal<AdminEquipmentCenterOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const [label, setLabel] = createSignal("");
  const [installations, setInstallations] = createSignal<EditableInstallation[]>([]);
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedEquipment = createMemo(() =>
    isCreating() ? null : equipments().find((e) => e.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedEquipment()));

  const filteredEquipments = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return equipments();
    return equipments().filter(
      (e) => e.label.toLowerCase().includes(q) || e.id.toLowerCase().includes(q),
    );
  });

  const availableCentersToAdd = createMemo(() => {
    const used = new Set(installations().map((i) => i.centerId));
    return centers().filter((c) => !used.has(c.id));
  });

  const hydrateForm = (eq: AdminEquipmentDetail | null) => {
    setLabel(eq?.label ?? "");
    setInstallations(
      eq
        ? eq.installations.map((inst) => ({
            centerId: inst.centerId as LegacyCenterId,
            quantity: inst.quantity,
            rooms: [...inst.rooms],
          }))
        : [],
    );
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectEquipment = (eq: AdminEquipmentDetail) => {
    setSelectedId(eq.id);
    hydrateForm(eq);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.equipments.list.query();
      setEquipments(res.equipments);
      setCenters(res.centers);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.equipments.find((e) => e.id === current) ?? res.equipments[0] ?? null;
        if (found) selectEquipment(found);
        else setSelectedId(null);
      } else if (!current && res.equipments[0]) {
        selectEquipment(res.equipments[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los equipos.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const addCenterInstallation = (centerId: LegacyCenterId) => {
    if (!centerId) return;
    setInstallations((prev) => {
      if (prev.some((i) => i.centerId === centerId)) return prev;
      return [...prev, { centerId, quantity: 1, rooms: [] }];
    });
  };

  const removeCenterInstallation = (centerId: LegacyCenterId) => {
    setInstallations((prev) => prev.filter((i) => i.centerId !== centerId));
  };

  const updateQuantity = (centerId: LegacyCenterId, delta: number) => {
    setInstallations((prev) =>
      prev.map((i) =>
        i.centerId === centerId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i,
      ),
    );
  };

  const toggleRoom = (centerId: LegacyCenterId, roomName: string) => {
    setInstallations((prev) =>
      prev.map((i) => {
        if (i.centerId !== centerId) return i;
        const exists = i.rooms.includes(roomName);
        return {
          ...i,
          rooms: exists ? i.rooms.filter((r) => r !== roomName) : [...i.rooms, roomName],
        };
      }),
    );
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      if (isCreating()) {
        const created = await props.adminClient.equipments.create.mutate({
          label: label().trim(),
          installations: installations(),
        });
        setEquipments((prev) =>
          [...prev, created].sort((a, b) => a.label.localeCompare(b.label, "es")),
        );
        selectEquipment(created);
        setSaveSuccess("Equipo creado correctamente.");
      } else {
        const current = selectedEquipment();
        if (!current) return;
        const updated = await props.adminClient.equipments.update.mutate({
          id: current.id,
          label: label().trim(),
          installations: installations(),
        });
        setEquipments((prev) =>
          prev
            .map((e) => (e.id === updated.id ? updated : e))
            .sort((a, b) => a.label.localeCompare(b.label, "es")),
        );
        hydrateForm(updated);
        setSaveSuccess("Equipo actualizado correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar el equipo.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedEquipment();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.equipments.delete.mutate({ id: current.id });
      const remaining = equipments().filter((e) => e.id !== current.id);
      setEquipments(remaining);
      setConfirmDelete(false);
      if (remaining[0]) {
        selectEquipment(remaining[0]);
      } else {
        setSelectedId(null);
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar el equipo.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <CatalogMasterDetailLayout
      hasSelection={hasSelection()}
      onClearSelection={() => setSelectedId(null)}
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Equipos</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nuevo equipo
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar equipo..."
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
              fallback={<p class="p-4 text-xs text-stone-500">Cargando equipos...</p>}
            >
              <Show
                when={filteredEquipments().length > 0}
                fallback={
                  <p class="p-4 text-center text-xs text-stone-400">
                    No se encontraron equipos.
                  </p>
                }
              >
                <div class="space-y-1">
                  <For each={filteredEquipments()}>
                    {(eq) => {
                      const isSelected = () => selectedId() === eq.id;
                      const totalUnits = () =>
                        eq.installations.reduce((sum, i) => sum + i.quantity, 0);
                      return (
                        <button
                          type="button"
                          onClick={() => selectEquipment(eq)}
                          class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                            isSelected()
                              ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                              : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                          }`}
                        >
                          <div class="min-w-0">
                            <div class="truncate text-sm font-semibold">{eq.label}</div>
                            <div class="truncate text-[11px] text-stone-500">
                              <span class="font-mono">{eq.id}</span> · {totalUnits()} ud. en{" "}
                              {eq.installations.length} centro
                              {eq.installations.length === 1 ? "" : "s"}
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
          Selecciona un equipo o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nuevo equipo" : selectedEquipment()?.label}
              </h2>
              <Show when={!isCreating() && selectedEquipment()}>
                {(eq) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{eq().id}</span>
                  </p>
                )}
              </Show>
            </div>

            <Show when={!isCreating() && selectedEquipment()}>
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

          <Show when={(selectedEquipment()?.linkedTreatments.length ?? 0) > 0}>
            <div class="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              <strong>Usado en tratamientos:</strong>{" "}
              {selectedEquipment()?.linkedTreatments.join(", ")}
            </div>
          </Show>

          <form onSubmit={(e) => void handleSave(e)} class="mt-5 space-y-5">
            <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <label
                for="equipment-label"
                class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
              >
                Nombre del equipo *
              </label>
              <input
                id="equipment-label"
                type="text"
                required
                value={label()}
                onInput={(e) => setLabel(e.currentTarget.value)}
                placeholder="Ej. Indiba, Láser Diodo..."
                class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
              />
            </section>

            <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-sm font-semibold text-stone-900">Instalaciones por centro</h3>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Unidades disponibles y cabinas asignadas en cada centro físico.
                  </p>
                </div>

                <Show when={availableCentersToAdd().length > 0}>
                  <select
                    aria-label="Añadir centro"
                    value=""
                    onChange={(e) => {
                      const val = e.currentTarget.value as LegacyCenterId;
                      if (val) addCenterInstallation(val);
                      e.currentTarget.value = "";
                    }}
                    class="rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-800 focus:border-[#56ab29] focus:outline-none"
                  >
                    <option value="">+ Añadir centro...</option>
                    <For each={availableCentersToAdd()}>
                      {(c) => <option value={c.id}>{c.label}</option>}
                    </For>
                  </select>
                </Show>
              </div>

              <div class="mt-4 space-y-3">
                <Show
                  when={installations().length > 0}
                  fallback={
                    <p class="rounded-xl border border-dashed border-stone-200 py-5 text-center text-xs text-stone-400">
                      Este equipo no está asignado a ningún centro todavía.
                    </p>
                  }
                >
                  <For each={installations()}>
                    {(inst) => {
                      const centerInfo = () =>
                        centers().find((c) => c.id === inst.centerId);
                      return (
                        <div class="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                          <div class="flex flex-wrap items-center justify-between gap-3">
                            <div class="flex items-center gap-2">
                              <span
                                class="h-2.5 w-2.5 rounded-full"
                                style={{
                                  "background-color": centerInfo()?.color || "#56ab29",
                                }}
                              />
                              <span class="text-sm font-semibold text-stone-900">
                                {centerInfo()?.label ?? inst.centerId}
                              </span>
                            </div>

                            <div class="flex items-center gap-2">
                              <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                                <button
                                  type="button"
                                  aria-label={`Reducir cantidad en ${centerInfo()?.label ?? inst.centerId}`}
                                  onClick={() => updateQuantity(inst.centerId, -1)}
                                  class="cursor-pointer px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
                                >
                                  −
                                </button>
                                <span class="min-w-16 px-2 text-center text-xs font-semibold text-stone-900">
                                  {inst.quantity} equipo{inst.quantity === 1 ? "" : "s"}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Aumentar cantidad en ${centerInfo()?.label ?? inst.centerId}`}
                                  onClick={() => updateQuantity(inst.centerId, 1)}
                                  class="cursor-pointer px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
                                >
                                  +
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeCenterInstallation(inst.centerId)}
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Quitar
                              </button>
                            </div>
                          </div>

                          <Show when={(centerInfo()?.rooms.length ?? 0) > 0}>
                            <div class="mt-3 border-t border-stone-200/80 pt-3">
                              <div class="mb-2 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                                Cabinas habilitadas
                              </div>
                              <div class="flex flex-wrap gap-2">
                                <For each={centerInfo()?.rooms ?? []}>
                                  {(room) => {
                                    const active = () => inst.rooms.includes(room);
                                    return (
                                      <label
                                        class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                          active()
                                            ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                                            : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={active()}
                                          onChange={() => toggleRoom(inst.centerId, room)}
                                          class="h-3.5 w-3.5 accent-[#56ab29]"
                                        />
                                        <span>{room}</span>
                                      </label>
                                    );
                                  }}
                                </For>
                              </div>
                            </div>
                          </Show>
                        </div>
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
                {saving() ? "Guardando..." : isCreating() ? "Crear equipo" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
