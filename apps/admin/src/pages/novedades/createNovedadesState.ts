import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminNewsDetail } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";

const NEW_NOVEDAD_ID = "__new__";

function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function filterNewsItems(items: AdminNewsDetail[], query: string): AdminNewsDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(normalized) ||
      item.id.toLowerCase().includes(normalized) ||
      item.dateStr.includes(normalized),
  );
}

function sortNewsByDateDescending(items: AdminNewsDetail[]): AdminNewsDetail[] {
  return [...items].sort((a, b) => b.date - a.date);
}

export interface NovedadFormSignals {
  locale: Accessor<AdminEditorLocale>;
  setLocale: Setter<AdminEditorLocale>;
  title: Accessor<string>;
  setTitle: Setter<string>;
  dateStr: Accessor<string>;
  setDateStr: Setter<string>;
  description: Accessor<string>;
  setDescription: Setter<string>;
  photo: Accessor<string>;
  setPhoto: Setter<string>;
  enTitle: Accessor<string>;
  setEnTitle: Setter<string>;
  enDescription: Accessor<string>;
  setEnDescription: Setter<string>;
  hasEnglishContent: Accessor<boolean>;
}

function createNovedadFormSignals(): NovedadFormSignals {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [dateStr, setDateStr] = createSignal(todayIsoMadrid());
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const hasEnglishContent = createMemo(() => Boolean(enTitle().trim() || enDescription().trim()));

  return {
    locale,
    setLocale,
    title,
    setTitle,
    dateStr,
    setDateStr,
    description,
    setDescription,
    photo,
    setPhoto,
    enTitle,
    setEnTitle,
    enDescription,
    setEnDescription,
    hasEnglishContent,
  };
}

function applyNovedadFields(fields: NovedadFormSignals, item: AdminNewsDetail | null) {
  fields.setLocale("es");
  if (!item) {
    fields.setTitle("");
    fields.setDateStr(todayIsoMadrid());
    fields.setDescription("");
    fields.setPhoto("");
    fields.setEnTitle("");
    fields.setEnDescription("");
    return;
  }
  fields.setTitle(item.title);
  fields.setDateStr(item.dateStr);
  fields.setDescription(item.description);
  fields.setPhoto(item.photo);
  fields.setEnTitle(item.translations?.en.title ?? "");
  fields.setEnDescription(item.translations?.en.description ?? "");
}

function buildNovedadPayload(fields: NovedadFormSignals) {
  const translations = fields.hasEnglishContent()
    ? {
        en: {
          title: fields.enTitle().trim() || fields.title().trim(),
          description: fields.enDescription(),
        },
      }
    : undefined;

  return {
    title: fields.title().trim(),
    description: fields.description(),
    translations,
    photo: fields.photo().trim(),
    dateStr: fields.dateStr(),
  };
}

function createNovedadFormActions(fields: NovedadFormSignals, onResetTransientStatus: () => void) {
  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({
      title: fields.title(),
      dateStr: fields.dateStr(),
      description: fields.description(),
      photo: fields.photo(),
      enTitle: fields.enTitle(),
      enDescription: fields.enDescription(),
    }),
  );

  const hydrateForm = (item: AdminNewsDetail | null) => {
    applyNovedadFields(fields, item);
    onResetTransientStatus();
    markClean();
  };

  return { isDirty, hydrateForm };
}

function syncSelectionAfterLoad(
  news: AdminNewsDetail[],
  currentId: string | null,
  onSelect: (item: AdminNewsDetail) => void,
  onClear: () => void,
) {
  if (currentId === NEW_NOVEDAD_ID) return;
  if (currentId) {
    const found = news.find((item) => item.id === currentId) ?? news[0] ?? null;
    if (found) onSelect(found);
    else onClear();
    return;
  }
  if (news[0]) onSelect(news[0]);
}

interface NovedadesLoaderParams {
  getAdminClient: () => AdminApiClient;
  selectedId: Accessor<string | null>;
  setItems: Setter<AdminNewsDetail[]>;
  onSelectItem: (item: AdminNewsDetail) => void;
  onClearSelection: () => void;
}

function createNovedadesLoader(params: NovedadesLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadNews = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await params.getAdminClient().news.list.query();
      params.setItems(res.news);
      syncSelectionAfterLoad(
        res.news,
        params.selectedId(),
        params.onSelectItem,
        params.onClearSelection,
      );
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar las novedades.");
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadNews };
}

interface NovedadesMutationParams {
  getAdminClient: () => AdminApiClient;
  isCreating: Accessor<boolean>;
  selectedItem: Accessor<AdminNewsDetail | null>;
  fields: NovedadFormSignals;
  onCreated: (created: AdminNewsDetail) => void;
  onUpdated: (updated: AdminNewsDetail) => void;
  onDeleted: (deletedId: string) => void;
}

async function persistNovedad(params: NovedadesMutationParams): Promise<string | null> {
  const payload = buildNovedadPayload(params.fields);
  if (params.isCreating()) {
    const created = await params.getAdminClient().news.create.mutate(payload);
    params.onCreated(created);
    return "Novedad creada correctamente.";
  }
  const current = params.selectedItem();
  if (!current) return null;
  const updated = await params.getAdminClient().news.update.mutate({
    id: current.id,
    ...payload,
  });
  params.onUpdated(updated);
  return "Novedad actualizada correctamente.";
}

function createNovedadesMutations(params: NovedadesMutationParams) {
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const resetTransientStatus = () => {
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const successMessage = await persistNovedad(params);
      if (successMessage) setSaveSuccess(successMessage);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo guardar la novedad.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = params.selectedItem();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await params.getAdminClient().news.delete.mutate({ id: current.id });
      setConfirmDelete(false);
      params.onDeleted(current.id);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar la novedad.");
    } finally {
      setDeleting(false);
    }
  };

  return {
    saving,
    deleting,
    confirmDelete,
    setConfirmDelete,
    saveError,
    saveSuccess,
    resetTransientStatus,
    handleSave,
    handleDelete,
  };
}

function createNovedadesCollection() {
  const [items, setItems] = createSignal<AdminNewsDetail[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const isCreating = createMemo(() => selectedId() === NEW_NOVEDAD_ID);
  const selectedItem = createMemo(() =>
    isCreating() ? null : (items().find((item) => item.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedItem()));
  const filteredItems = createMemo(() => filterNewsItems(items(), search()));

  return {
    items,
    setItems,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    isCreating,
    selectedItem,
    hasSelection,
    filteredItems,
  };
}

function buildNewsMutationCallbacks(params: {
  collection: ReturnType<typeof createNovedadesCollection>;
  onSelectItem: (item: AdminNewsDetail) => void;
  onHydrateItem: (item: AdminNewsDetail | null) => void;
  onClearSelection: () => void;
}) {
  return {
    onCreated: (created: AdminNewsDetail) => {
      params.collection.setItems((prev) => sortNewsByDateDescending([created, ...prev]));
      params.onSelectItem(created);
    },
    onUpdated: (updated: AdminNewsDetail) => {
      params.collection.setItems((prev) =>
        sortNewsByDateDescending(prev.map((item) => (item.id === updated.id ? updated : item))),
      );
      params.onHydrateItem(updated);
    },
    onDeleted: (deletedId: string) => {
      const remaining = params.collection.items().filter((item) => item.id !== deletedId);
      params.collection.setItems(remaining);
      if (remaining[0]) params.onSelectItem(remaining[0]);
      else params.onClearSelection();
    },
  };
}

export function createNovedadesState(getAdminClient: () => AdminApiClient) {
  const collection = createNovedadesCollection();
  const fields = createNovedadFormSignals();
  const clearSelection = () => collection.setSelectedId(null);

  const mutations = createNovedadesMutations({
    getAdminClient,
    isCreating: collection.isCreating,
    selectedItem: collection.selectedItem,
    fields,
    ...buildNewsMutationCallbacks({
      collection,
      onSelectItem: (item) => selectItem(item),
      onHydrateItem: (item) => form.hydrateForm(item),
      onClearSelection: clearSelection,
    }),
  });

  const form = createNovedadFormActions(fields, mutations.resetTransientStatus);
  const selectItem = (item: AdminNewsDetail) => {
    collection.setSelectedId(item.id);
    form.hydrateForm(item);
  };
  const startNew = () => {
    collection.setSelectedId(NEW_NOVEDAD_ID);
    form.hydrateForm(null);
  };
  const resetForm = () =>
    form.hydrateForm(collection.isCreating() ? null : collection.selectedItem());

  const loader = createNovedadesLoader({
    getAdminClient,
    selectedId: collection.selectedId,
    setItems: collection.setItems,
    onSelectItem: selectItem,
    onClearSelection: clearSelection,
  });

  onMount(() => {
    void loader.loadNews();
  });

  return {
    loader,
    mutations,
    fields,
    ...collection,
    isDirty: form.isDirty,
    selectItem,
    startNew,
    resetForm,
    clearSelection,
  };
}
