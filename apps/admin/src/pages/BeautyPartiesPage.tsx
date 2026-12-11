import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBeautyPartyDetail } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { LocaleTabs, type AdminEditorLocale } from "../components/shared/LocaleTabs";
import { MediaImageUploader } from "../components/shared/MediaImageUploader";
import { RichTextEditor } from "../components/shared/RichTextEditor";

export interface BeautyPartiesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

const NEW_ID = "__new__";

export function BeautyPartiesPage(props: BeautyPartiesPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [items, setItems] = createSignal<AdminBeautyPartyDetail[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedItem = createMemo(() =>
    isCreating() ? null : items().find((i) => i.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedItem()));
  const hasEnglishContent = createMemo(() =>
    Boolean(enTitle().trim() || enDescription().trim()),
  );

  const filteredItems = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return items();
    return items().filter(
      (i) => i.title.toLowerCase().includes(q) || i.id.toLowerCase().includes(q),
    );
  });

  const hydrateForm = (item: AdminBeautyPartyDetail | null) => {
    setLocale("es");
    setTitle(item?.title ?? "");
    setPrice(item?.price ?? 0);
    setDescription(item?.description ?? "");
    setPhoto(item?.photo ?? "");
    setEnTitle(item?.translations?.en.title ?? "");
    setEnDescription(item?.translations?.en.description ?? "");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectItem = (item: AdminBeautyPartyDetail) => {
    setSelectedId(item.id);
    hydrateForm(item);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.beautyParties.list.query();
      setItems(res.beautyParties);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.beautyParties.find((i) => i.id === current) ?? res.beautyParties[0] ?? null;
        if (found) selectItem(found);
        else setSelectedId(null);
      } else if (!current && res.beautyParties[0]) {
        selectItem(res.beautyParties[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar las Beauty Parties.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    const translations = hasEnglishContent()
      ? {
          en: {
            title: enTitle().trim() || title().trim(),
            description: enDescription(),
          },
        }
      : undefined;

    const payload = {
      title: title().trim(),
      price: Math.max(0, price()),
      photo: photo().trim(),
      description: description(),
      translations,
    };

    try {
      if (isCreating()) {
        const created = await props.adminClient.beautyParties.create.mutate(payload);
        setItems((prev) =>
          [...prev, created].sort((a, b) => a.title.localeCompare(b.title, "es")),
        );
        selectItem(created);
        setSaveSuccess("Beauty Party creada correctamente.");
      } else {
        const current = selectedItem();
        if (!current) return;
        const updated = await props.adminClient.beautyParties.update.mutate({
          id: current.id,
          ...payload,
        });
        setItems((prev) =>
          prev
            .map((i) => (i.id === updated.id ? updated : i))
            .sort((a, b) => a.title.localeCompare(b.title, "es")),
        );
        hydrateForm(updated);
        setSaveSuccess("Beauty Party actualizada correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar la Beauty Party.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedItem();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.beautyParties.delete.mutate({ id: current.id });
      const remaining = items().filter((i) => i.id !== current.id);
      setItems(remaining);
      setConfirmDelete(false);
      if (remaining[0]) selectItem(remaining[0]);
      else setSelectedId(null);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar la Beauty Party.",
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
              <h1 class="text-base font-bold text-stone-900">Beauty Parties</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nueva
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar Beauty Party..."
              class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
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
              fallback={<p class="p-4 text-xs text-stone-500">Cargando Beauty Parties...</p>}
            >
              <div class="space-y-1">
                <For each={filteredItems()}>
                  {(item) => {
                    const isSelected = () => selectedId() === item.id;
                    return (
                      <button
                        type="button"
                        onClick={() => selectItem(item)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-stone-900">
                            {item.title}
                          </div>
                          <div class="text-[11px] text-stone-500">
                            {item.price.toFixed(2)} €
                          </div>
                        </div>
                        <span class="font-mono text-[10px] text-stone-400">{item.id}</span>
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
          Selecciona una Beauty Party o crea una nueva.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nueva Beauty Party" : selectedItem()?.title}
              </h2>
              <Show when={!isCreating() && selectedItem()}>
                {(item) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{item().id}</span>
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
              <Show when={!isCreating() && selectedItem()}>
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
                  <div>
                    <label
                      for="bp-en-title"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Title (EN)
                    </label>
                    <input
                      id="bp-en-title"
                      type="text"
                      value={enTitle()}
                      onInput={(e) => setEnTitle(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                    />
                  </div>
                  <RichTextEditor
                    id="bp-en-description"
                    label="Description (EN)"
                    value={enDescription()}
                    onChange={setEnDescription}
                  />
                </section>
              }
            >
              <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-3">
                <div class="sm:col-span-2">
                  <label
                    for="bp-title"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Título *
                  </label>
                  <input
                    id="bp-title"
                    type="text"
                    required
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    for="bp-price"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Precio (€) *
                  </label>
                  <input
                    id="bp-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={price()}
                    onInput={(e) => {
                      const n = Number(e.currentTarget.value);
                      setPrice(Number.isFinite(n) ? n : 0);
                    }}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>
              </section>

              <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="bp-description"
                  label="Descripción"
                  value={description()}
                  onChange={setDescription}
                />
                <MediaImageUploader
                  label="Foto"
                  folder="beauty-parties"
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
                {saving() ? "Guardando..." : isCreating() ? "Crear Beauty Party" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
