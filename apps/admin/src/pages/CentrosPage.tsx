import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminCenterDetail } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";

export interface CentrosPageProps {
  adminClient: AdminApiClient;
}

export function CentrosPage(props: CentrosPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [centers, setCenters] = createSignal<AdminCenterDetail[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const [label, setLabel] = createSignal("");
  const [address, setAddress] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [mobile, setMobile] = createSignal("");
  const [color, setColor] = createSignal("#56ab29");
  const [rooms, setRooms] = createSignal<string[]>([]);
  const [newRoom, setNewRoom] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const selectedCenter = createMemo(
    () => centers().find((c) => c.id === selectedId()) ?? null,
  );

  const filteredCenters = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return centers();
    return centers().filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  });

  const hydrateForm = (center: AdminCenterDetail) => {
    setLabel(center.label);
    setAddress(center.address);
    setPhone(center.phone);
    setMobile(center.mobile);
    setColor(/^#[0-9a-fA-F]{6}$/.test(center.color) ? center.color : "#56ab29");
    setRooms([...center.rooms]);
    setNewRoom("");
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectCenter = (center: AdminCenterDetail) => {
    setSelectedId(center.id);
    hydrateForm(center);
  };

  const loadCenters = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.centers.list.query();
      setCenters(res.centers);
      const currentId = selectedId();
      const target =
        res.centers.find((c) => c.id === currentId) ?? res.centers[0] ?? null;
      if (target) {
        selectCenter(target);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los centros.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadCenters();
  });

  const handleAddRoom = () => {
    const cleaned = newRoom().trim();
    if (!cleaned) return;
    if (rooms().some((r) => r.toLowerCase() === cleaned.toLowerCase())) {
      setNewRoom("");
      return;
    }
    setRooms((prev) => [...prev, cleaned]);
    setNewRoom("");
  };

  const handleRemoveRoom = (roomName: string) => {
    setRooms((prev) => prev.filter((r) => r !== roomName));
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = selectedCenter();
    if (!current) return;

    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const updated = await props.adminClient.centers.update.mutate({
        id: current.id,
        label: label().trim(),
        address: address().trim(),
        phone: phone().trim(),
        mobile: mobile().trim(),
        color: color().trim(),
        rooms: rooms(),
      });
      setCenters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      hydrateForm(updated);
      setSaveSuccess("Centro actualizado correctamente.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo actualizar el centro.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <CatalogMasterDetailLayout
      hasSelection={Boolean(selectedCenter())}
      onClearSelection={() => setSelectedId(null)}
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="border-b border-stone-200 p-4">
            <h1 class="text-base font-bold text-stone-900">Centros</h1>
            <p class="mt-0.5 text-xs text-stone-500">
              Datos de contacto, color identificativo y cabinas por centro.
            </p>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar centro..."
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
                    onClick={() => void loadCenters()}
                    class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </Show>

            <Show
              when={!loading()}
              fallback={<p class="p-4 text-xs text-stone-500">Cargando centros...</p>}
            >
              <div class="space-y-1">
                <For each={filteredCenters()}>
                  {(center) => {
                    const isSelected = () => selectedId() === center.id;
                    return (
                      <button
                        type="button"
                        onClick={() => selectCenter(center)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="flex min-w-0 items-center gap-2.5">
                          <span
                            class="h-3 w-3 shrink-0 rounded-full border border-black/10"
                            style={{ "background-color": center.color || "#56ab29" }}
                          />
                          <div class="min-w-0">
                            <div class="truncate text-sm font-semibold">{center.label}</div>
                            <div class="truncate text-[11px] text-stone-500">
                              {center.rooms.length} cabina{center.rooms.length === 1 ? "" : "s"}
                            </div>
                          </div>
                        </div>

                        <div class="flex shrink-0 items-center gap-1">
                          <Show when={center.closed}>
                            <span class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              Cerrado
                            </span>
                          </Show>
                          <Show when={!center.physical}>
                            <span class="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                              Online
                            </span>
                          </Show>
                        </div>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un centro para ver y editar su configuración.
        </div>
      }
      detail={
        <Show when={selectedCenter()}>
          {(center) => (
            <div class="mx-auto max-w-3xl p-4 md:p-6">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
                <div class="flex items-center gap-3">
                  <span
                    class="h-4 w-4 rounded-full border border-black/10"
                    style={{ "background-color": color() }}
                  />
                  <div>
                    <h2 class="text-lg font-bold text-stone-900">{center().label}</h2>
                    <p class="text-xs text-stone-500">
                      ID: <span class="font-mono">{center().id}</span> · Índice #{center().index}
                    </p>
                  </div>
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="rounded-full bg-stone-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                    {center().physical ? "Centro físico" : "Canal online"}
                  </span>
                  <Show when={center().closed}>
                    <span class="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                      Cerrado
                    </span>
                  </Show>
                </div>
              </div>

              <form onSubmit={(e) => void handleSave(e)} class="mt-5 space-y-5">
                <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
                  <div>
                    <label
                      for="center-label"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Nombre corto *
                    </label>
                    <input
                      id="center-label"
                      type="text"
                      required
                      value={label()}
                      onInput={(e) => setLabel(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="center-color"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Color *
                    </label>
                    <div class="mt-1.5 flex items-center gap-2">
                      <input
                        id="center-color"
                        type="color"
                        value={color()}
                        onInput={(e) => setColor(e.currentTarget.value)}
                        class="h-10 w-14 cursor-pointer rounded-xl border border-stone-300 bg-white p-1"
                      />
                      <input
                        aria-label="Código de color hexadecimal"
                        type="text"
                        value={color()}
                        onInput={(e) => setColor(e.currentTarget.value)}
                        class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 font-mono text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div class="sm:col-span-2">
                    <label
                      for="center-address"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Dirección
                    </label>
                    <input
                      id="center-address"
                      type="text"
                      value={address()}
                      onInput={(e) => setAddress(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="center-phone"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Teléfono
                    </label>
                    <input
                      id="center-phone"
                      type="text"
                      value={phone()}
                      onInput={(e) => setPhone(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="center-mobile"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Móvil
                    </label>
                    <input
                      id="center-mobile"
                      type="text"
                      value={mobile()}
                      onInput={(e) => setMobile(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    />
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <h3 class="text-sm font-semibold text-stone-900">Cabinas</h3>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Cabinas disponibles en este centro para asignar equipos y tratamientos.
                  </p>

                  <div class="mt-3 flex gap-2">
                    <input
                      id="center-new-room"
                      type="text"
                      value={newRoom()}
                      onInput={(e) => setNewRoom(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddRoom();
                        }
                      }}
                      placeholder="Nombre de nueva cabina (ej. Cabina 1)..."
                      class="flex-1 rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddRoom}
                      class="cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
                    >
                      + Añadir
                    </button>
                  </div>

                  <div class="mt-3 space-y-2">
                    <Show
                      when={rooms().length > 0}
                      fallback={
                        <p class="rounded-xl border border-dashed border-stone-200 py-4 text-center text-xs text-stone-400">
                          Sin cabinas configuradas.
                        </p>
                      }
                    >
                      <For each={rooms()}>
                        {(room) => {
                          const linkedEquipments = () =>
                            center().roomEquipmentUsage[room] ?? [];
                          return (
                            <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
                              <div class="min-w-0">
                                <div class="text-sm font-medium text-stone-900">{room}</div>
                                <Show when={linkedEquipments().length > 0}>
                                  <div class="text-[11px] text-amber-700">
                                    En uso por equipos: {linkedEquipments().join(", ")}
                                  </div>
                                </Show>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveRoom(room)}
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:border-rose-200 hover:bg-rose-50"
                              >
                                Quitar
                              </button>
                            </div>
                          );
                        }}
                      </For>
                    </Show>
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 text-xs text-stone-600">
                  <div class="font-semibold text-stone-800">
                    Referencias internas de facturación (solo lectura)
                  </div>
                  <div class="mt-1.5 flex flex-wrap gap-x-6 gap-y-1">
                    <span>
                      Ref. factura:{" "}
                      <strong class="font-mono text-stone-900">
                        {center().billRef || "—"}
                      </strong>
                    </span>
                    <span>
                      Ref. BBVA:{" "}
                      <strong class="font-mono text-stone-900">
                        {center().bbvaRef || "—"}
                      </strong>
                    </span>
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
                    class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving() ? "Guardando..." : "Guardar cambios"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </Show>
      }
    />
  );
}
