import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminGalleryPhoto, GalleryCategoryId } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createGalleryUploadState } from "./createGalleryUploadState";
import {
  formatDeleteSuccessMessage,
  formatGalleryError,
  matchesGalleryFilters,
  sortGalleryPhotos,
} from "./galleryFormatting";

function createGalleryFilters(photos: Accessor<AdminGalleryPhoto[]>) {
  const [search, setSearch] = createSignal("");
  const [categoryFilter, setCategoryFilter] = createSignal<"all" | GalleryCategoryId>("all");
  const [onlyFeatured, setOnlyFeatured] = createSignal(false);

  const filteredPhotos = createMemo(() => {
    const criteria = {
      query: search().trim().toLowerCase(),
      category: categoryFilter(),
      onlyFeatured: onlyFeatured(),
    };
    return photos().filter((photo) => matchesGalleryFilters(photo, criteria));
  });

  return {
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    onlyFeatured,
    setOnlyFeatured,
    filteredPhotos,
  };
}

export type GalleryFiltersState = ReturnType<typeof createGalleryFilters>;

function createEditFormFields() {
  const [editing, setEditing] = createSignal<AdminGalleryPhoto | null>(null);
  const [category, setCategory] = createSignal<GalleryCategoryId>("brows");
  const [titleEs, setTitleEs] = createSignal("");
  const [titleEn, setTitleEn] = createSignal("");
  const [featured, setFeatured] = createSignal(false);
  const [order, setOrder] = createSignal(0);
  const [error, setError] = createSignal<string | null>(null);

  const open = (photo: AdminGalleryPhoto) => {
    setEditing(photo);
    setCategory(photo.category);
    setTitleEs(photo.title.es);
    setTitleEn(photo.title.en);
    setFeatured(photo.featured);
    setOrder(photo.order);
    setError(null);
  };

  const close = () => {
    setEditing(null);
  };

  return {
    editing,
    category,
    setCategory,
    titleEs,
    setTitleEs,
    titleEn,
    setTitleEn,
    featured,
    setFeatured,
    order,
    setOrder,
    error,
    setError,
    open,
    close,
  };
}

interface GalleryEditDeps {
  getAdminClient: () => AdminApiClient;
  setPhotos: Setter<AdminGalleryPhoto[]>;
  setBannerSuccess: Setter<string | null>;
}

function createGalleryEditState(deps: GalleryEditDeps) {
  const fields = createEditFormFields();
  const [saving, setSaving] = createSignal(false);

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = fields.editing();
    if (!current) return;
    const trimmedTitleEs = fields.titleEs().trim();
    if (!trimmedTitleEs) {
      fields.setError("El título en español es obligatorio.");
      return;
    }

    setSaving(true);
    fields.setError(null);
    deps.setBannerSuccess(null);
    try {
      const updated = await deps.getAdminClient().gallery.update.mutate({
        id: current.id,
        category: fields.category(),
        title: {
          es: trimmedTitleEs,
          en: fields.titleEn().trim() || trimmedTitleEs,
        },
        featured: fields.featured(),
        order: Math.max(0, Math.round(fields.order())),
      });
      deps.setPhotos((prev) =>
        sortGalleryPhotos(prev.map((photo) => (photo.id === updated.id ? updated : photo))),
      );
      fields.close();
      deps.setBannerSuccess("Cambios guardados en la galería.");
    } catch (err) {
      fields.setError(formatGalleryError(err, "No se pudieron guardar los cambios."));
    } finally {
      setSaving(false);
    }
  };

  return {
    editing: fields.editing,
    category: fields.category,
    setCategory: fields.setCategory,
    titleEs: fields.titleEs,
    setTitleEs: fields.setTitleEs,
    titleEn: fields.titleEn,
    setTitleEn: fields.setTitleEn,
    featured: fields.featured,
    setFeatured: fields.setFeatured,
    order: fields.order,
    setOrder: fields.setOrder,
    saving,
    error: fields.error,
    open: fields.open,
    close: fields.close,
    handleSave,
  };
}

export type GalleryEditState = ReturnType<typeof createGalleryEditState>;

interface GalleryPhotoActionsDeps {
  getAdminClient: () => AdminApiClient;
  setPhotos: Setter<AdminGalleryPhoto[]>;
  setBannerSuccess: Setter<string | null>;
  setLoadError: Setter<string | null>;
}

function createGalleryPhotoActions(deps: GalleryPhotoActionsDeps) {
  const [confirmDeleteId, setConfirmDeleteId] = createSignal<string | null>(null);
  const [busyId, setBusyId] = createSignal<string | null>(null);

  const handleToggleFeatured = async (photo: AdminGalleryPhoto) => {
    setBusyId(photo.id);
    deps.setBannerSuccess(null);
    try {
      const updated = await deps.getAdminClient().gallery.update.mutate({
        id: photo.id,
        category: photo.category,
        title: photo.title,
        featured: !photo.featured,
        order: photo.order,
      });
      deps.setPhotos((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      deps.setLoadError(formatGalleryError(err, "No se pudo actualizar el destacado."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (photo: AdminGalleryPhoto) => {
    setBusyId(photo.id);
    deps.setBannerSuccess(null);
    try {
      const result = await deps.getAdminClient().gallery.delete.mutate({ id: photo.id });
      deps.setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
      setConfirmDeleteId(null);
      deps.setBannerSuccess(formatDeleteSuccessMessage(result));
    } catch (err) {
      deps.setLoadError(formatGalleryError(err, "No se pudo eliminar la foto."));
    } finally {
      setBusyId(null);
    }
  };

  return {
    confirmDeleteId,
    setConfirmDeleteId,
    busyId,
    handleToggleFeatured,
    handleDelete,
  };
}

function createGalleryLoader(
  getAdminClient: () => AdminApiClient,
  setPhotos: Setter<AdminGalleryPhoto[]>,
) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadPhotos = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await getAdminClient().gallery.list.query();
      setPhotos(list);
    } catch (err) {
      setLoadError(formatGalleryError(err, "No se pudieron cargar las fotos."));
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, setLoadError, loadPhotos };
}

export interface FotosStateDeps {
  getAdminClient: () => AdminApiClient;
  getApiBaseUrl: () => string;
}

export function createFotosState(deps: FotosStateDeps) {
  const [photos, setPhotos] = createSignal<AdminGalleryPhoto[]>([]);
  const [bannerSuccess, setBannerSuccess] = createSignal<string | null>(null);

  const loader = createGalleryLoader(deps.getAdminClient, setPhotos);
  const filters = createGalleryFilters(photos);
  const featuredCount = createMemo(() => photos().filter((photo) => photo.featured).length);

  const upload = createGalleryUploadState({
    getApiBaseUrl: deps.getApiBaseUrl,
    onClearBanner: () => setBannerSuccess(null),
    onUploaded: (uploadedPhoto, successMessage) => {
      setPhotos((prev) => sortGalleryPhotos([uploadedPhoto, ...prev]));
      setBannerSuccess(successMessage);
    },
  });

  const edit = createGalleryEditState({
    getAdminClient: deps.getAdminClient,
    setPhotos,
    setBannerSuccess,
  });

  const actions = createGalleryPhotoActions({
    getAdminClient: deps.getAdminClient,
    setPhotos,
    setBannerSuccess,
    setLoadError: loader.setLoadError,
  });

  onMount(() => {
    void loader.loadPhotos();
  });

  return {
    loading: loader.loading,
    loadError: loader.loadError,
    photos,
    featuredCount,
    bannerSuccess,
    setBannerSuccess,
    filters,
    upload,
    edit,
    actions,
  };
}
