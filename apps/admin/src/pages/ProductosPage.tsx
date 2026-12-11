import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminProductDetail } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { LocaleTabs, type AdminEditorLocale } from "../components/shared/LocaleTabs";
import { MediaImageUploader } from "../components/shared/MediaImageUploader";
import { RichTextEditor } from "../components/shared/RichTextEditor";

export interface ProductosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

const NEW_ID = "__new__";
const POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

export function ProductosPage(props: ProductosPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [products, setProducts] = createSignal<AdminProductDetail[]>([]);
  const [brands, setBrands] = createSignal<string[]>([]);
  const [categories, setCategories] = createSignal<string[]>([]);

  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [filterBrand, setFilterBrand] = createSignal("");
  const [filterOnlineOnly, setFilterOnlineOnly] = createSignal(false);

  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [brand, setBrand] = createSignal("");
  const [category, setCategory] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [quantity, setQuantity] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [position, setPosition] = createSignal(5);
  const [online, setOnline] = createSignal(false);
  const [available, setAvailable] = createSignal(true);
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");

  const [enBrand, setEnBrand] = createSignal("");
  const [enCategory, setEnCategory] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enQuantity, setEnQuantity] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedProduct = createMemo(() =>
    isCreating() ? null : products().find((p) => p.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedProduct()));
  const hasEnglishContent = createMemo(
    () =>
      Boolean(
        enBrand().trim() ||
          enCategory().trim() ||
          enTitle().trim() ||
          enQuantity().trim() ||
          enDescription().trim(),
      ),
  );

  const filteredProducts = createMemo(() => {
    const q = search().trim().toLowerCase();
    const fBrand = filterBrand();
    const onlineOnly = filterOnlineOnly();
    return products().filter((p) => {
      if (fBrand && p.brand !== fBrand) return false;
      if (onlineOnly && !p.online) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  });

  const hydrateForm = (prd: AdminProductDetail | null) => {
    setLocale("es");
    setBrand(prd?.brand ?? "");
    setCategory(prd?.category ?? "");
    setTitle(prd?.title ?? "");
    setQuantity(prd?.quantity ?? "");
    setPrice(prd?.price ?? 0);
    setPosition(prd?.position ?? 5);
    setOnline(prd?.online ?? false);
    setAvailable(prd?.available ?? true);
    setDescription(prd?.description ?? "");
    setPhoto(prd?.photo ?? "");
    setEnBrand(prd?.translations?.en.brand ?? "");
    setEnCategory(prd?.translations?.en.category ?? "");
    setEnTitle(prd?.translations?.en.title ?? "");
    setEnQuantity(prd?.translations?.en.quantity ?? "");
    setEnDescription(prd?.translations?.en.description ?? "");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectProduct = (prd: AdminProductDetail) => {
    setSelectedId(prd.id);
    hydrateForm(prd);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.products.list.query();
      setProducts(res.products);
      setBrands(res.brands);
      setCategories(res.categories);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.products.find((p) => p.id === current) ?? res.products[0] ?? null;
        if (found) selectProduct(found);
        else setSelectedId(null);
      } else if (!current && res.products[0]) {
        selectProduct(res.products[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los productos.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const buildTranslationsPayload = () => {
    if (!hasEnglishContent()) return undefined;
    return {
      en: {
        brand: enBrand().trim() || brand().trim(),
        category: enCategory().trim() || category().trim(),
        title: enTitle().trim() || title().trim(),
        quantity: enQuantity().trim() || quantity().trim(),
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
      brand: brand().trim(),
      category: category().trim(),
      title: title().trim(),
      quantity: quantity().trim(),
      price: Math.max(0, price()),
      position: position(),
      photo: photo().trim(),
      description: description(),
      online: online(),
      available: available(),
      translations: buildTranslationsPayload(),
    };

    try {
      if (isCreating()) {
        const created = await props.adminClient.products.create.mutate(payload);
        setProducts((prev) =>
          [...prev, created].sort((a, b) =>
            `${a.brand} ${a.title}`.localeCompare(`${b.brand} ${b.title}`, "es"),
          ),
        );
        if (!brands().includes(created.brand)) {
          setBrands((prev) => [...prev, created.brand].sort((a, b) => a.localeCompare(b, "es")));
        }
        if (!categories().includes(created.category)) {
          setCategories((prev) =>
            [...prev, created.category].sort((a, b) => a.localeCompare(b, "es")),
          );
        }
        selectProduct(created);
        setSaveSuccess("Producto creado correctamente.");
      } else {
        const current = selectedProduct();
        if (!current) return;
        const updated = await props.adminClient.products.update.mutate({
          id: current.id,
          ...payload,
        });
        setProducts((prev) =>
          prev
            .map((p) => (p.id === updated.id ? updated : p))
            .sort((a, b) => `${a.brand} ${a.title}`.localeCompare(`${b.brand} ${b.title}`, "es")),
        );
        hydrateForm(updated);
        setSaveSuccess("Producto actualizado correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar el producto.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedProduct();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.products.delete.mutate({ id: current.id });
      const remaining = products().filter((p) => p.id !== current.id);
      setProducts(remaining);
      setConfirmDelete(false);
      if (remaining[0]) {
        selectProduct(remaining[0]);
      } else {
        setSelectedId(null);
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar el producto.",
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
              <h1 class="text-base font-bold text-stone-900">Productos</h1>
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
              placeholder="Buscar producto..."
              class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />

            <div class="flex items-center gap-2">
              <select
                aria-label="Filtrar por marca"
                value={filterBrand()}
                onChange={(e) => setFilterBrand(e.currentTarget.value)}
                class="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 text-xs text-stone-800"
              >
                <option value="">Todas las marcas</option>
                <For each={brands()}>{(b) => <option value={b}>{b}</option>}</For>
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
              fallback={<p class="p-4 text-xs text-stone-500">Cargando productos...</p>}
            >
              <div class="space-y-1">
                <For each={filteredProducts()}>
                  {(prd) => {
                    const isSelected = () => selectedId() === prd.id;
                    return (
                      <button
                        type="button"
                        onClick={() => selectProduct(prd)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-stone-900">
                            {prd.title}
                          </div>
                          <div class="truncate text-[11px] text-stone-500">
                            {prd.brand} · {prd.price.toFixed(2)} €
                          </div>
                        </div>
                        <div class="flex shrink-0 flex-col items-end gap-1">
                          <span class="font-mono text-[10px] text-stone-400">{prd.id}</span>
                          <Show when={prd.online}>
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
          Selecciona un producto o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nuevo producto" : selectedProduct()?.title}
              </h2>
              <Show when={!isCreating() && selectedProduct()}>
                {(prd) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{prd().id}</span> · {prd().brand}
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

              <Show when={!isCreating() && selectedProduct()}>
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
                    Traducción opcional al inglés para la tienda online.
                  </p>
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        for="prd-en-brand"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Brand (EN)
                      </label>
                      <input
                        id="prd-en-brand"
                        type="text"
                        value={enBrand()}
                        onInput={(e) => setEnBrand(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="prd-en-category"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Category (EN)
                      </label>
                      <input
                        id="prd-en-category"
                        type="text"
                        value={enCategory()}
                        onInput={(e) => setEnCategory(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="prd-en-title"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Title (EN)
                      </label>
                      <input
                        id="prd-en-title"
                        type="text"
                        value={enTitle()}
                        onInput={(e) => setEnTitle(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="prd-en-quantity"
                        class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                      >
                        Quantity (EN)
                      </label>
                      <input
                        id="prd-en-quantity"
                        type="text"
                        value={enQuantity()}
                        onInput={(e) => setEnQuantity(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <RichTextEditor
                    id="prd-en-description"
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
                    for="prd-brand"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Marca *
                  </label>
                  <input
                    id="prd-brand"
                    type="text"
                    required
                    list="prd-brands-datalist"
                    value={brand()}
                    onInput={(e) => setBrand(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                  <datalist id="prd-brands-datalist">
                    <For each={brands()}>{(b) => <option value={b} />}</For>
                  </datalist>
                </div>

                <div>
                  <label
                    for="prd-category"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Categoría *
                  </label>
                  <input
                    id="prd-category"
                    type="text"
                    required
                    list="prd-categories-datalist"
                    value={category()}
                    onInput={(e) => setCategory(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                  <datalist id="prd-categories-datalist">
                    <For each={categories()}>{(c) => <option value={c} />}</For>
                  </datalist>
                </div>

                <div class="sm:col-span-2">
                  <label
                    for="prd-title"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Título *
                  </label>
                  <input
                    id="prd-title"
                    type="text"
                    required
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="prd-quantity"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Cantidad / Formato
                  </label>
                  <input
                    id="prd-quantity"
                    type="text"
                    value={quantity()}
                    onInput={(e) => setQuantity(e.currentTarget.value)}
                    placeholder="Ej. 50 ml"
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="prd-price"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Precio (€) *
                  </label>
                  <input
                    id="prd-price"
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
                    for="prd-position"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Posición Online
                  </label>
                  <select
                    id="prd-position"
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
                      checked={online()}
                      onChange={(e) => setOnline(e.currentTarget.checked)}
                      class="h-4 w-4 accent-[#56ab29]"
                    />
                    Visible Online
                  </label>
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={available()}
                      onChange={(e) => setAvailable(e.currentTarget.checked)}
                      class="h-4 w-4 accent-[#56ab29]"
                    />
                    Disponible
                  </label>
                </div>
              </section>

              <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="prd-description"
                  label="Descripción"
                  value={description()}
                  onChange={setDescription}
                />

                <MediaImageUploader
                  label="Foto del producto"
                  folder="products"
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
                {saving() ? "Guardando..." : isCreating() ? "Crear producto" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
