import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminTreatmentDetail,
  AdminTreatmentEquipmentOption,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { LocaleTabs, type AdminEditorLocale } from "../components/shared/LocaleTabs";
import { MediaImageUploader } from "../components/shared/MediaImageUploader";
import { RichTextEditor } from "../components/shared/RichTextEditor";

export interface TratamientosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

const NEW_ID = "__new__";
const DURATION_OPTIONS = [0, 15, 30, 45, 60, 75, 90, 105, 120] as const;
const POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

export function TratamientosPage(props: TratamientosPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [treatments, setTreatments] = createSignal<AdminTreatmentDetail[]>([]);
  const [equipments, setEquipments] = createSignal<AdminTreatmentEquipmentOption[]>([]);
  const [types, setTypes] = createSignal<string[]>([]);

  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [filterType, setFilterType] = createSignal("");
  const [filterOnlineOnly, setFilterOnlineOnly] = createSignal(false);

  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [type, setType] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [averageDuration, setAverageDuration] = createSignal(30);
  const [position, setPosition] = createSignal(5);
  const [canBookOnline, setCanBookOnline] = createSignal(false);
  const [active, setActive] = createSignal(true);
  const [needRoom, setNeedRoom] = createSignal(false);
  const [selectedEquipments, setSelectedEquipments] = createSignal<
    AdminTreatmentDetail["equipments"]
  >([]);
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");

  const [enType, setEnType] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedTreatment = createMemo(() =>
    isCreating() ? null : treatments().find((t) => t.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedTreatment()));
  const hasEnglishContent = createMemo(
    () => Boolean(enType().trim() || enTitle().trim() || enDescription().trim()),
  );

  const filteredTreatments = createMemo(() => {
    const q = search().trim().toLowerCase();
    const fType = filterType();
    const onlineOnly = filterOnlineOnly();
    return treatments().filter((t) => {
      if (fType && t.type !== fType) return false;
      if (onlineOnly && !t.active) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  });

  const hydrateForm = (trt: AdminTreatmentDetail | null) => {
    setLocale("es");
    setType(trt?.type ?? "");
    setTitle(trt?.title ?? "");
    setPrice(trt?.price ?? 0);
    setAverageDuration(trt?.averageDuration ?? 30);
    setPosition(trt?.position ?? 5);
    setCanBookOnline(trt?.canBookOnline ?? false);
    setActive(trt?.active ?? true);
    setNeedRoom(trt?.needRoom ?? false);
    setSelectedEquipments(trt ? [...trt.equipments] : []);
    setDescription(trt?.description ?? "");
    setPhoto(trt?.photo ?? "");
    setEnType(trt?.translations?.en.type ?? "");
    setEnTitle(trt?.translations?.en.title ?? "");
    setEnDescription(trt?.translations?.en.description ?? "");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectTreatment = (trt: AdminTreatmentDetail) => {
    setSelectedId(trt.id);
    hydrateForm(trt);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.treatments.list.query();
      setTreatments(res.treatments);
      setEquipments(res.equipments);
      setTypes(res.types);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.treatments.find((t) => t.id === current) ?? res.treatments[0] ?? null;
        if (found) selectTreatment(found);
        else setSelectedId(null);
      } else if (!current && res.treatments[0]) {
        selectTreatment(res.treatments[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los tratamientos.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const toggleEquipment = (eqId: AdminTreatmentDetail["equipments"][number]) => {
    setSelectedEquipments((prev) =>
      prev.includes(eqId) ? prev.filter((id) => id !== eqId) : [...prev, eqId],
    );
  };

  const buildTranslationsPayload = () => {
    const tType = enType().trim();
    const tTitle = enTitle().trim();
    const tDesc = enDescription().trim();
    if (!tType && !tTitle && !tDesc) return undefined;
    return {
      en: {
        type: tType || type().trim(),
        title: tTitle || title().trim(),
        description: enDescription(),
      },
    };
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    const payload = {
      type: type().trim(),
      title: title().trim(),
      price: Math.max(0, price()),
      position: position(),
      photo: photo().trim(),
      description: description(),
      translations: buildTranslationsPayload(),
      canBookOnline: canBookOnline(),
      active: active(),
      averageDuration: averageDuration(),
      equipments: selectedEquipments(),
      needRoom: needRoom(),
    };

    try {
      if (isCreating()) {
        const created = await props.adminClient.treatments.create.mutate(payload);
        setTreatments((prev) =>
          [...prev, created].sort((a, b) =>
            `${a.type} ${a.title}`.localeCompare(`${b.type} ${b.title}`, "es"),
          ),
        );
        if (!types().includes(created.type)) {
          setTypes((prev) => [...prev, created.type].sort((a, b) => a.localeCompare(b, "es")));
        }
        selectTreatment(created);
        setSaveSuccess("Tratamiento creado correctamente.");
      } else {
        const current = selectedTreatment();
        if (!current) return;
        const updated = await props.adminClient.treatments.update.mutate({
          id: current.id,
          ...payload,
        });
        setTreatments((prev) =>
          prev
            .map((t) => (t.id === updated.id ? updated : t))
            .sort((a, b) => `${a.type} ${a.title}`.localeCompare(`${b.type} ${b.title}`, "es")),
        );
        if (!types().includes(updated.type)) {
          setTypes((prev) => [...prev, updated.type].sort((a, b) => a.localeCompare(b, "es")));
        }
        hydrateForm(updated);
        setSaveSuccess("Tratamiento actualizado correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar el tratamiento.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedTreatment();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.treatments.delete.mutate({ id: current.id });
      const remaining = treatments().filter((t) => t.id !== current.id);
      setTreatments(remaining);
      setConfirmDelete(false);
      if (remaining[0]) {
        selectTreatment(remaining[0]);
      } else {
        setSelectedId(null);
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar el tratamiento.",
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
          <div class="space-y-2.5 border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Tratamientos</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nuevo
              </button>
            </div>

            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar tratamiento..."
              class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />

            <div class="flex items-center gap-2">
              <select
                aria-label="Filtrar por tipo"
                value={filterType()}
                onChange={(e) => setFilterType(e.currentTarget.value)}
                class="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 text-xs text-stone-800"
              >
                <option value="">Todos los tipos</option>
                <For each={types()}>{(t) => <option value={t}>{t}</option>}</For>
              </select>

              <label class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={filterOnlineOnly()}
                  onChange={(e) => setFilterOnlineOnly(e.currentTarget.checked)}
                  class="h-3.5 w-3.5 accent-[#56ab29]"
                />
                Online
              </label>
            </div>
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
              fallback={<p class="p-4 text-xs text-stone-500">Cargando tratamientos...</p>}
            >
              <div class="space-y-1">
                <For each={filteredTreatments()}>
                  {(trt) => {
                    const isSelected = () => selectedId() === trt.id;
                    return (
                      <button
                        type="button"
                        onClick={() => selectTreatment(trt)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-stone-900">
                            {trt.title}
                          </div>
                          <div class="truncate text-[11px] text-stone-500">
                            {trt.type} · {trt.price.toFixed(2)} € · {trt.averageDuration} min
                          </div>
                        </div>
                        <div class="flex shrink-0 flex-col items-end gap-1">
                          <span class="font-mono text-[10px] text-stone-400">{trt.id}</span>
                          <Show when={trt.active}>
                            <span class="rounded-full bg-[#56ab29]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#36671b]">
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
          Selecciona un tratamiento o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating()
                  ? "Nuevo tratamiento"
                  : `${selectedTreatment()?.type ?? ""} · ${selectedTreatment()?.title ?? ""}`}
              </h2>
              <Show when={!isCreating() && selectedTreatment()}>
                {(trt) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{trt().id}</span>
                  </p>
                )}
              </Show>
            </div>

            <div class="flex items-center gap-2">
              <LocaleTabs
                value={locale()}
                onChange={setLocale}
                hasEnglishContent={hasEnglishContent()}
              />

              <Show when={!isCreating() && selectedTreatment()}>
                <Show
                  when={confirmDelete()}
                  fallback={
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Eliminar
                    </button>
                  }
                >
                  <button
                    type="button"
                    disabled={deleting()}
                    onClick={() => void handleDelete()}
                    class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleting() ? "Eliminando..." : "Confirmar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
                  >
                    Cancelar
                  </button>
                </Show>
              </Show>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} class="mt-5 space-y-5">
            <Show
              when={locale() === "es"}
              fallback={
                <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <p class="text-xs text-stone-500">
                    Traducción opcional al inglés para la web pública. Si se deja vacía, se mostrará
                    el contenido en español.
                  </p>
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        for="trt-en-type"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Type (EN)
                      </label>
                      <input
                        id="trt-en-type"
                        type="text"
                        value={enType()}
                        onInput={(e) => setEnType(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="trt-en-title"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Title (EN)
                      </label>
                      <input
                        id="trt-en-title"
                        type="text"
                        value={enTitle()}
                        onInput={(e) => setEnTitle(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <RichTextEditor
                    id="trt-en-description"
                    label="Description (EN)"
                    value={enDescription()}
                    onChange={setEnDescription}
                  />
                </section>
              }
            >
              <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
                <div>
                  <label
                    for="trt-type"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Tipo / Categoría *
                  </label>
                  <input
                    id="trt-type"
                    type="text"
                    required
                    list="trt-types-datalist"
                    value={type()}
                    onInput={(e) => setType(e.currentTarget.value)}
                    placeholder="Ej. Facial, Corporal, Manicura..."
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                  <datalist id="trt-types-datalist">
                    <For each={types()}>{(t) => <option value={t} />}</For>
                  </datalist>
                </div>

                <div>
                  <label
                    for="trt-title"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Título *
                  </label>
                  <input
                    id="trt-title"
                    type="text"
                    required
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="trt-price"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Precio (€) *
                  </label>
                  <input
                    id="trt-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={price()}
                    onInput={(e) => {
                      const n = Number(e.currentTarget.value);
                      setPrice(Number.isFinite(n) ? n : 0);
                    }}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="trt-duration"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Tiempo medio *
                  </label>
                  <select
                    id="trt-duration"
                    value={averageDuration()}
                    onChange={(e) => setAverageDuration(Number(e.currentTarget.value))}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  >
                    <For each={DURATION_OPTIONS}>
                      {(mins) => <option value={mins}>{mins} minutos</option>}
                    </For>
                  </select>
                </div>

                <div>
                  <label
                    for="trt-position"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Posición Online
                  </label>
                  <select
                    id="trt-position"
                    value={position()}
                    onChange={(e) => setPosition(Number(e.currentTarget.value))}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  >
                    <For each={POSITION_OPTIONS}>
                      {(pos) => <option value={pos}>{pos}ª posición</option>}
                    </For>
                  </select>
                </div>

                <div class="flex flex-wrap items-center gap-4 pt-5">
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={active()}
                      onChange={(e) => setActive(e.currentTarget.checked)}
                      class="h-4 w-4 accent-[#56ab29]"
                    />
                    Visible Online
                  </label>
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={canBookOnline()}
                      onChange={(e) => setCanBookOnline(e.currentTarget.checked)}
                      class="h-4 w-4 accent-[#56ab29]"
                    />
                    Reserva Online
                  </label>
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={needRoom()}
                      onChange={(e) => setNeedRoom(e.currentTarget.checked)}
                      class="h-4 w-4 accent-[#56ab29]"
                    />
                    Necesita cabina
                  </label>
                </div>
              </section>

              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <h3 class="text-sm font-semibold text-stone-900">Equipos necesarios</h3>
                <div class="mt-3 flex flex-wrap gap-2">
                  <Show
                    when={equipments().length > 0}
                    fallback={<p class="text-xs text-stone-400">No hay equipos configurados.</p>}
                  >
                    <For each={equipments()}>
                      {(eq) => {
                        const checked = () => selectedEquipments().includes(eq.id);
                        return (
                          <label
                            class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                              checked()
                                ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                                : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked()}
                              onChange={() => toggleEquipment(eq.id)}
                              class="h-3.5 w-3.5 accent-[#56ab29]"
                            />
                            <span>{eq.label}</span>
                          </label>
                        );
                      }}
                    </For>
                  </Show>
                </div>
              </section>

              <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="trt-description"
                  label="Descripción"
                  value={description()}
                  onChange={setDescription}
                />

                <MediaImageUploader
                  label="Foto del tratamiento"
                  folder="treatments"
                  value={photo()}
                  apiBaseUrl={props.apiBaseUrl}
                  getBearerToken={props.getBearerToken}
                  onChange={setPhoto}
                />
              </section>
            </Show>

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
                {saving()
                  ? "Guardando..."
                  : isCreating()
                    ? "Crear tratamiento"
                    : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
