import type { AdminApiClient } from "@in-and-out/api-client";
import {
  stripTrailingSlashes,
  type AdminGalleryPhoto,
  type GalleryCategoryId,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";

export interface FotosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

const CATEGORY_OPTIONS: readonly { id: GalleryCategoryId; label: string }[] = [
  { id: "brows", label: "Cejas y Microblading" },
  { id: "centers", label: "Centros y Cabinas" },
  { id: "facials", label: "Faciales y Cosmética" },
  { id: "nails", label: "Manicura y Uñas" },
  { id: "parties", label: "Beauty Parties" },
];

function getCategoryLabel(category: GalleryCategoryId): string {
  return CATEGORY_OPTIONS.find((c) => c.id === category)?.label ?? category;
}

function resolvePreviewUrl(url: string, apiBaseUrl: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  const base = stripTrailingSlashes(apiBaseUrl.trim());
  return base ? `${base}${trimmed}` : trimmed;
}

function formatKb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function FotosPage(props: FotosPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [photos, setPhotos] = createSignal<AdminGalleryPhoto[]>([]);

  // Filters
  const [search, setSearch] = createSignal("");
  const [categoryFilter, setCategoryFilter] = createSignal<"all" | GalleryCategoryId>("all");
  const [onlyFeatured, setOnlyFeatured] = createSignal(false);

  // Upload drawer state
  const [uploadOpen, setUploadOpen] = createSignal(false);
  const [uploadFile, setUploadFile] = createSignal<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = createSignal<string | null>(null);
  const [uploadCategory, setUploadCategory] = createSignal<GalleryCategoryId>("brows");
  const [uploadTitleEs, setUploadTitleEs] = createSignal("");
  const [uploadTitleEn, setUploadTitleEn] = createSignal("");
  const [uploadFeatured, setUploadFeatured] = createSignal(false);
  const [uploading, setUploading] = createSignal(false);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = createSignal<string | null>(null);

  // Edit modal state
  const [editing, setEditing] = createSignal<AdminGalleryPhoto | null>(null);
  const [editCategory, setEditCategory] = createSignal<GalleryCategoryId>("brows");
  const [editTitleEs, setEditTitleEs] = createSignal("");
  const [editTitleEn, setEditTitleEn] = createSignal("");
  const [editFeatured, setEditFeatured] = createSignal(false);
  const [editOrder, setEditOrder] = createSignal(0);
  const [savingEdit, setSavingEdit] = createSignal(false);
  const [editError, setEditError] = createSignal<string | null>(null);

  // Delete state
  const [confirmDeleteId, setConfirmDeleteId] = createSignal<string | null>(null);
  const [busyId, setBusyId] = createSignal<string | null>(null);

  const loadPhotos = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await props.adminClient.gallery.list.query();
      setPhotos(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudieron cargar las fotos.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadPhotos();
  });

  const featuredCount = createMemo(() => photos().filter((p) => p.featured).length);

  const filteredPhotos = createMemo(() => {
    const q = search().trim().toLowerCase();
    const cat = categoryFilter();
    const feat = onlyFeatured();
    return photos().filter((p) => {
      if (cat !== "all" && p.category !== cat) return false;
      if (feat && !p.featured) return false;
      if (!q) return true;
      return (
        p.title.es.toLowerCase().includes(q) ||
        p.title.en.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  });

  const handleFileChange = (file: File | null) => {
    const prev = uploadPreviewUrl();
    if (prev) URL.revokeObjectURL(prev);
    setUploadFile(file);
    setUploadError(null);
    if (file) {
      setUploadPreviewUrl(URL.createObjectURL(file));
      if (!uploadTitleEs().trim()) {
        const cleanName = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[-_]+/g, " ")
          .trim();
        if (cleanName) setUploadTitleEs(cleanName);
      }
    } else {
      setUploadPreviewUrl(null);
    }
  };

  const resetUploadForm = () => {
    handleFileChange(null);
    setUploadTitleEs("");
    setUploadTitleEn("");
    setUploadFeatured(false);
    setUploadError(null);
  };

  const handleUploadSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const file = uploadFile();
    if (!file) {
      setUploadError("Selecciona una imagen primero.");
      return;
    }
    if (!uploadTitleEs().trim()) {
      setUploadError("El título en español es obligatorio.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    setBannerSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", uploadCategory());
      formData.append("titleEs", uploadTitleEs().trim());
      if (uploadTitleEn().trim()) {
        formData.append("titleEn", uploadTitleEn().trim());
      }
      formData.append("featured", uploadFeatured() ? "true" : "false");

      const base = stripTrailingSlashes(props.apiBaseUrl.trim());
      const response = await fetch(`${base}/api/admin/gallery/upload`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        photo?: AdminGalleryPhoto;
        sizes?: { mobile: number; tablet: number; desktop: number };
        error?: string;
      } | null;

      if (!response.ok || !payload?.photo) {
        throw new Error(payload?.error || `Error al subir imagen (HTTP ${response.status})`);
      }

      const uploadedPhoto = payload.photo;
      setPhotos((prev) =>
        [uploadedPhoto, ...prev].sort((a, b) => a.order - b.order || b.createdAt - a.createdAt),
      );
      const sizeSummary = payload.sizes
        ? ` (mobile ${formatKb(payload.sizes.mobile)} · tablet ${formatKb(payload.sizes.tablet)} · desktop ${formatKb(payload.sizes.desktop)})`
        : "";
      setBannerSuccess(`Foto subida con 3 resoluciones generadas${sizeSummary}.`);
      resetUploadForm();
      setUploadOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Error al subir la foto.");
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (photo: AdminGalleryPhoto) => {
    setEditing(photo);
    setEditCategory(photo.category);
    setEditTitleEs(photo.title.es);
    setEditTitleEn(photo.title.en);
    setEditFeatured(photo.featured);
    setEditOrder(photo.order);
    setEditError(null);
  };

  const handleSaveEdit = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = editing();
    if (!current) return;
    if (!editTitleEs().trim()) {
      setEditError("El título en español es obligatorio.");
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    setBannerSuccess(null);
    try {
      const updated = await props.adminClient.gallery.update.mutate({
        id: current.id,
        category: editCategory(),
        title: {
          es: editTitleEs().trim(),
          en: editTitleEn().trim() || editTitleEs().trim(),
        },
        featured: editFeatured(),
        order: Math.max(0, Math.round(editOrder())),
      });
      setPhotos((prev) =>
        prev
          .map((p) => (p.id === updated.id ? updated : p))
          .sort((a, b) => a.order - b.order || b.createdAt - a.createdAt),
      );
      setEditing(null);
      setBannerSuccess("Cambios guardados en la galería.");
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleFeatured = async (photo: AdminGalleryPhoto) => {
    setBusyId(photo.id);
    setBannerSuccess(null);
    try {
      const updated = await props.adminClient.gallery.update.mutate({
        id: photo.id,
        category: photo.category,
        title: photo.title,
        featured: !photo.featured,
        order: photo.order,
      });
      setPhotos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudo actualizar el destacado.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (photo: AdminGalleryPhoto) => {
    setBusyId(photo.id);
    setBannerSuccess(null);
    try {
      const result = await props.adminClient.gallery.delete.mutate({ id: photo.id });
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setConfirmDeleteId(null);
      const details: string[] = [];
      if (result.deletedMediaAssets > 0) {
        details.push(`${result.deletedMediaAssets} archivos DB`);
      }
      if (result.deletedFtpFiles.length > 0) {
        details.push(`${result.deletedFtpFiles.length} archivos FTP`);
      }
      const suffix = details.length > 0 ? ` (${details.join(", ")} eliminados)` : "";
      const warning =
        result.ftpErrors.length > 0 ? ` · Aviso FTP: ${result.ftpErrors.join("; ")}` : "";
      setBannerSuccess(`Foto eliminada${suffix}.${warning}`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudo eliminar la foto.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Galería de fotos" class="h-full overflow-y-auto bg-[#eeeeee] p-4 md:p-6">
      <div class="mx-auto max-w-7xl space-y-6 pb-8">
        {/* Header card */}
        <div class="flex flex-col justify-between gap-4 rounded-3xl border border-black/8 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
          <div>
            <div class="flex items-center gap-2.5">
              <h1 class="text-2xl font-bold tracking-tight text-[#111111]">Galería de fotos</h1>
              <span class="rounded-full bg-[#e6f4dd] px-2.5 py-0.5 text-xs font-semibold text-[#36671b] tabular-nums">
                {photos().length} fotos
              </span>
              <span class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                ★ {featuredCount()} en portada
              </span>
            </div>
            <p class="mt-1 text-sm text-[#666666]">
              Al subir una foto se generan automáticamente 3 resoluciones optimizadas (480px móvil,
              960px tablet y 1600px escritorio). Las fotos marcadas con ★ aparecen en el mosaico de
              la portada web.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setUploadOpen((v) => !v);
              setUploadError(null);
            }}
            class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            {uploadOpen() ? "Cerrar subida" : "+ Subir foto"}
          </button>
        </div>

        {/* Feedback banners */}
        <Show when={bannerSuccess()}>
          {(msg) => (
            <div class="flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#e6f4dd] px-4 py-3 text-sm font-medium text-[#2c5716]">
              <span>{msg()}</span>
              <button
                type="button"
                onClick={() => setBannerSuccess(null)}
                class="cursor-pointer text-xs font-semibold underline"
              >
                Cerrar
              </button>
            </div>
          )}
        </Show>

        <Show when={loadError()}>
          {(err) => (
            <div class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {err()}
            </div>
          )}
        </Show>

        {/* Upload panel */}
        <Show when={uploadOpen()}>
          <form
            onSubmit={handleUploadSubmit}
            class="rounded-3xl border border-black/10 bg-white p-6 shadow-sm"
          >
            <h2 class="text-base font-bold text-[#111111]">Subir nueva foto a la galería</h2>
            <div class="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* File drop / preview */}
              <div class="lg:col-span-4">
                <label class="flex h-52 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-black/15 bg-[#f8f8f7] p-4 text-center transition-colors hover:border-[#56ab29]">
                  <Show
                    when={uploadPreviewUrl()}
                    fallback={
                      <div class="space-y-1">
                        <div class="text-sm font-semibold text-[#111111]">
                          Haz clic para elegir una imagen
                        </div>
                        <div class="text-xs text-[#777777]">JPEG, PNG o WebP · Máx. 10 MB</div>
                      </div>
                    }
                  >
                    {(preview) => (
                      <img
                        src={preview()}
                        alt="Vista previa"
                        class="h-full w-full rounded-xl object-contain"
                      />
                    )}
                  </Show>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    class="sr-only"
                    onChange={(e) => handleFileChange(e.currentTarget.files?.[0] ?? null)}
                  />
                </label>
                <Show when={uploadFile()}>
                  {(f) => (
                    <div class="mt-2 flex items-center justify-between text-xs text-[#666666]">
                      <span class="truncate">{f().name}</span>
                      <button
                        type="button"
                        onClick={() => handleFileChange(null)}
                        class="ml-2 shrink-0 cursor-pointer font-semibold text-rose-600 hover:underline"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </Show>
              </div>

              {/* Metadata inputs */}
              <div class="space-y-4 lg:col-span-8">
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      for="fotos-upload-category"
                      class="block text-xs font-semibold text-[#444444]"
                    >
                      Categoría *
                    </label>
                    <select
                      id="fotos-upload-category"
                      value={uploadCategory()}
                      onChange={(e) =>
                        setUploadCategory(e.currentTarget.value as GalleryCategoryId)
                      }
                      class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                    >
                      <For each={CATEGORY_OPTIONS}>
                        {(opt) => <option value={opt.id}>{opt.label}</option>}
                      </For>
                    </select>
                  </div>

                  <div class="flex items-end pb-2">
                    <label class="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#111111]">
                      <input
                        type="checkbox"
                        checked={uploadFeatured()}
                        onChange={(e) => setUploadFeatured(e.currentTarget.checked)}
                        class="h-4 w-4 rounded accent-[#56ab29]"
                      />
                      <span>★ Destacada en portada (Home)</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label
                    for="fotos-upload-title-es"
                    class="block text-xs font-semibold text-[#444444]"
                  >
                    Título / pie de foto (Español) *
                  </label>
                  <input
                    id="fotos-upload-title-es"
                    type="text"
                    required
                    maxLength={200}
                    value={uploadTitleEs()}
                    onInput={(e) => setUploadTitleEs(e.currentTarget.value)}
                    placeholder="Ej. Diseño de cejas Nanobrows y depilación con hilo"
                    class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="fotos-upload-title-en"
                    class="block text-xs font-semibold text-[#444444]"
                  >
                    Título / pie de foto (Inglés — opcional)
                  </label>
                  <input
                    id="fotos-upload-title-en"
                    type="text"
                    maxLength={200}
                    value={uploadTitleEn()}
                    onInput={(e) => setUploadTitleEn(e.currentTarget.value)}
                    placeholder="Si se deja vacío, se usará el título en español"
                    class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                  />
                </div>

                <Show when={uploadError()}>
                  {(err) => <p class="text-xs font-semibold text-rose-600">{err()}</p>}
                </Show>

                <div class="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetUploadForm();
                      setUploadOpen(false);
                    }}
                    class="cursor-pointer rounded-xl border border-black/12 px-4 py-2 text-sm font-medium text-[#444444] hover:bg-black/5"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={uploading()}
                    class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {uploading() ? "Generando resoluciones..." : "Subir y publicar"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </Show>

        {/* Filter bar */}
        <div class="flex flex-col gap-3 rounded-3xl border border-black/8 bg-white p-4 shadow-2xs md:flex-row md:items-center md:justify-between">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                categoryFilter() === "all"
                  ? "bg-[#111111] text-white"
                  : "bg-[#f2f2f0] text-[#444444] hover:bg-[#e5e5e2]"
              }`}
            >
              Todas ({photos().length})
            </button>
            <For each={CATEGORY_OPTIONS}>
              {(opt) => {
                const count = () => photos().filter((p) => p.category === opt.id).length;
                return (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(opt.id)}
                    class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      categoryFilter() === opt.id
                        ? "bg-[#111111] text-white"
                        : "bg-[#f2f2f0] text-[#444444] hover:bg-[#e5e5e2]"
                    }`}
                  >
                    {opt.label} ({count()})
                  </button>
                );
              }}
            </For>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#444444]">
              <input
                type="checkbox"
                checked={onlyFeatured()}
                onChange={(e) => setOnlyFeatured(e.currentTarget.checked)}
                class="h-3.5 w-3.5 rounded accent-[#56ab29]"
              />
              <span>Solo portada (★)</span>
            </label>

            <input
              type="search"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar título o ID..."
              class="w-full rounded-xl border border-black/12 bg-[#f8f8f7] px-3.5 py-2 text-xs text-[#111111] focus:border-[#56ab29] focus:bg-white focus:outline-none sm:w-56"
            />
          </div>
        </div>

        {/* Grid */}
        <Show
          when={!loading()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#777777]">
              Cargando galería de fotos...
            </div>
          }
        >
          <Show
            when={filteredPhotos().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#777777]">
                No hay fotos que coincidan con los filtros seleccionados.
              </div>
            }
          >
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <For each={filteredPhotos()}>
                {(photo) => (
                  <article class="flex flex-col overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-shadow hover:shadow-md">
                    <div class="relative aspect-[4/3] overflow-hidden bg-[#f2f2f0]">
                      <img
                        src={resolvePreviewUrl(photo.urlTablet, props.apiBaseUrl)}
                        alt={photo.title.es}
                        loading="lazy"
                        class="h-full w-full object-cover"
                      />
                      <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span class="rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                          {getCategoryLabel(photo.category)}
                        </span>
                        <span class="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#333333] tabular-nums">
                          #{photo.order}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyId() === photo.id}
                        onClick={() => void handleToggleFeatured(photo)}
                        title={photo.featured ? "Quitar de portada" : "Destacar en portada"}
                        class={`absolute top-2.5 right-2.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm transition-colors ${
                          photo.featured
                            ? "bg-amber-400 text-[#111111] shadow-sm"
                            : "bg-black/55 text-white/80 hover:bg-black/80 hover:text-amber-300"
                        }`}
                      >
                        ★
                      </button>
                    </div>

                    <div class="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 class="line-clamp-2 text-sm font-semibold text-[#111111]">
                          {photo.title.es}
                        </h3>
                        <p class="mt-1 line-clamp-1 text-xs text-[#777777]">{photo.title.en}</p>
                        <div class="mt-2 flex items-center gap-2 text-[10px] font-medium text-[#888888]">
                          <span class="rounded bg-[#f2f2f0] px-1.5 py-0.5 uppercase">
                            {photo.storage === "legacy_ftp" ? "FTP" : "DB"}
                          </span>
                          <span class="truncate font-mono">{photo.id}</span>
                        </div>
                      </div>

                      <div class="mt-4 flex items-center justify-between gap-2 border-t border-black/6 pt-3">
                        <button
                          type="button"
                          onClick={() => openEdit(photo)}
                          class="cursor-pointer rounded-lg border border-black/12 px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-black/5"
                        >
                          Editar
                        </button>

                        <Show
                          when={confirmDeleteId() === photo.id}
                          fallback={
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(photo.id)}
                              class="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                            >
                              Eliminar
                            </button>
                          }
                        >
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              class="cursor-pointer rounded-lg px-2 py-1 text-xs text-[#666666] hover:bg-black/5"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              disabled={busyId() === photo.id}
                              onClick={() => void handleDelete(photo)}
                              class="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {busyId() === photo.id ? "..." : "Confirmar"}
                            </button>
                          </div>
                        </Show>
                      </div>
                    </div>
                  </article>
                )}
              </For>
            </div>
          </Show>
        </Show>

        {/* Edit modal */}
        <Show when={editing()}>
          {(photo) => (
            <div
              role="dialog"
              aria-modal="true"
              class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
              onClick={(e) => {
                if (e.target === e.currentTarget) setEditing(null);
              }}
            >
              <form
                onSubmit={handleSaveEdit}
                class="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
              >
                <div class="flex items-center justify-between">
                  <h2 class="text-lg font-bold text-[#111111]">Editar foto</h2>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    class="cursor-pointer rounded-full px-2.5 py-1 text-sm text-[#666666] hover:bg-black/5"
                  >
                    ✕
                  </button>
                </div>

                <div class="mt-4 overflow-hidden rounded-2xl bg-[#f2f2f0]">
                  <img
                    src={resolvePreviewUrl(photo().urlTablet, props.apiBaseUrl)}
                    alt={photo().title.es}
                    class="max-h-48 w-full object-cover"
                  />
                </div>

                <div class="mt-4 space-y-3.5">
                  <div class="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        for="fotos-edit-category"
                        class="block text-xs font-semibold text-[#444444]"
                      >
                        Categoría
                      </label>
                      <select
                        id="fotos-edit-category"
                        value={editCategory()}
                        onChange={(e) =>
                          setEditCategory(e.currentTarget.value as GalleryCategoryId)
                        }
                        class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                      >
                        <For each={CATEGORY_OPTIONS}>
                          {(opt) => <option value={opt.id}>{opt.label}</option>}
                        </For>
                      </select>
                    </div>

                    <div>
                      <label
                        for="fotos-edit-order"
                        class="block text-xs font-semibold text-[#444444]"
                      >
                        Orden
                      </label>
                      <input
                        id="fotos-edit-order"
                        type="number"
                        min={0}
                        max={100000}
                        value={editOrder()}
                        onInput={(e) => setEditOrder(Number(e.currentTarget.value))}
                        class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm tabular-nums focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      for="fotos-edit-title-es"
                      class="block text-xs font-semibold text-[#444444]"
                    >
                      Título (ES) *
                    </label>
                    <input
                      id="fotos-edit-title-es"
                      type="text"
                      required
                      maxLength={200}
                      value={editTitleEs()}
                      onInput={(e) => setEditTitleEs(e.currentTarget.value)}
                      class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="fotos-edit-title-en"
                      class="block text-xs font-semibold text-[#444444]"
                    >
                      Título (EN)
                    </label>
                    <input
                      id="fotos-edit-title-en"
                      type="text"
                      maxLength={200}
                      value={editTitleEn()}
                      onInput={(e) => setEditTitleEn(e.currentTarget.value)}
                      class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                    />
                  </div>

                  <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#111111]">
                    <input
                      type="checkbox"
                      checked={editFeatured()}
                      onChange={(e) => setEditFeatured(e.currentTarget.checked)}
                      class="h-4 w-4 rounded accent-[#56ab29]"
                    />
                    <span>★ Destacada en portada (Home)</span>
                  </label>

                  <Show when={editError()}>
                    {(err) => <p class="text-xs font-semibold text-rose-600">{err()}</p>}
                  </Show>

                  <div class="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      class="cursor-pointer rounded-xl border border-black/12 px-4 py-2 text-sm font-medium text-[#444444] hover:bg-black/5"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit()}
                      class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-sm font-semibold text-white hover:bg-[#36671b] disabled:opacity-60"
                    >
                      {savingEdit() ? "Guardando..." : "Guardar cambios"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </Show>
      </div>
    </section>
  );
}
