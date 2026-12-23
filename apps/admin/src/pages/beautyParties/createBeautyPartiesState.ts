import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBeautyPartyDetail } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";

const NEW_BEAUTY_PARTY_ID = "__new__";

function filterBeautyParties(
  items: AdminBeautyPartyDetail[],
  query: string,
): AdminBeautyPartyDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(normalized) || item.id.toLowerCase().includes(normalized),
  );
}

function sortBeautyPartiesByTitle(items: AdminBeautyPartyDetail[]): AdminBeautyPartyDetail[] {
  return [...items].sort((a, b) => a.title.localeCompare(b.title, "es"));
}

export interface BeautyPartyFormSignals {
  locale: Accessor<AdminEditorLocale>;
  setLocale: Setter<AdminEditorLocale>;
  title: Accessor<string>;
  setTitle: Setter<string>;
  price: Accessor<number>;
  setPrice: Setter<number>;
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

function createBeautyPartyFormSignals(): BeautyPartyFormSignals {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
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
    price,
    setPrice,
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

function applyBeautyPartyFields(
  fields: BeautyPartyFormSignals,
  item: AdminBeautyPartyDetail | null,
) {
  fields.setLocale("es");
  if (!item) {
    fields.setTitle("");
    fields.setPrice(0);
    fields.setDescription("");
    fields.setPhoto("");
    fields.setEnTitle("");
    fields.setEnDescription("");
    return;
  }
  fields.setTitle(item.title);
  fields.setPrice(item.price);
  fields.setDescription(item.description);
  fields.setPhoto(item.photo);
  fields.setEnTitle(item.translations?.en.title ?? "");
  fields.setEnDescription(item.translations?.en.description ?? "");
}

function buildBeautyPartyPayload(fields: BeautyPartyFormSignals) {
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
    price: Math.max(0, fields.price()),
    photo: fields.photo().trim(),
    description: fields.description(),
    translations,
  };
}

function createBeautyPartyFormActions(
  fields: BeautyPartyFormSignals,
  onResetTransientStatus: () => void,
) {
  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({
      title: fields.title(),
      price: fields.price(),
      description: fields.description(),
      photo: fields.photo(),
      enTitle: fields.enTitle(),
      enDescription: fields.enDescription(),
    }),
  );

  const hydrateForm = (item: AdminBeautyPartyDetail | null) => {
    applyBeautyPartyFields(fields, item);
    onResetTransientStatus();
    markClean();
  };

  return { isDirty, hydrateForm };
}

function syncSelectionAfterLoad(
  beautyParties: AdminBeautyPartyDetail[],
  currentId: string | null,
  onSelect: (item: AdminBeautyPartyDetail) => void,
  onClear: () => void,
) {
  if (currentId === NEW_BEAUTY_PARTY_ID) return;
  if (currentId) {
    const found = beautyParties.find((i) => i.id === currentId) ?? beautyParties[0] ?? null;
    if (found) onSelect(found);
    else onClear();
    return;
  }
  if (beautyParties[0]) onSelect(beautyParties[0]);
}

interface BeautyPartiesLoaderParams {
  getAdminClient: () => AdminApiClient;
  selectedId: Accessor<string | null>;
  setItems: Setter<AdminBeautyPartyDetail[]>;
  onSelectItem: (item: AdminBeautyPartyDetail) => void;
  onClearSelection: () => void;
}

function createBeautyPartiesLoader(params: BeautyPartiesLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadBeautyParties = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await params.getAdminClient().beautyParties.list.query();
      params.setItems(res.beautyParties);
      syncSelectionAfterLoad(
        res.beautyParties,
        params.selectedId(),
        params.onSelectItem,
        params.onClearSelection,
      );
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar las Beauty Parties.",
      );
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadBeautyParties };
}

interface BeautyPartiesMutationParams {
  getAdminClient: () => AdminApiClient;
  isCreating: Accessor<boolean>;
  selectedItem: Accessor<AdminBeautyPartyDetail | null>;
  fields: BeautyPartyFormSignals;
  onCreated: (created: AdminBeautyPartyDetail) => void;
  onUpdated: (updated: AdminBeautyPartyDetail) => void;
  onDeleted: (deletedId: string) => void;
}

async function persistBeautyParty(params: BeautyPartiesMutationParams): Promise<string | null> {
  const payload = buildBeautyPartyPayload(params.fields);
  if (params.isCreating()) {
    const created = await params.getAdminClient().beautyParties.create.mutate(payload);
    params.onCreated(created);
    return "Beauty Party creada correctamente.";
  }
  const current = params.selectedItem();
  if (!current) return null;
  const updated = await params.getAdminClient().beautyParties.update.mutate({
    id: current.id,
    ...payload,
  });
  params.onUpdated(updated);
  return "Beauty Party actualizada correctamente.";
}

function createBeautyPartiesMutations(params: BeautyPartiesMutationParams) {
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
      const successMessage = await persistBeautyParty(params);
      if (successMessage) setSaveSuccess(successMessage);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo guardar la Beauty Party.");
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
      await params.getAdminClient().beautyParties.delete.mutate({ id: current.id });
      setConfirmDelete(false);
      params.onDeleted(current.id);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar la Beauty Party.");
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

function createBeautyPartiesCollection() {
  const [items, setItems] = createSignal<AdminBeautyPartyDetail[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const isCreating = createMemo(() => selectedId() === NEW_BEAUTY_PARTY_ID);
  const selectedItem = createMemo(() =>
    isCreating() ? null : (items().find((i) => i.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedItem()));
  const filteredItems = createMemo(() => filterBeautyParties(items(), search()));

  const appendCreated = (created: AdminBeautyPartyDetail) =>
    setItems((prev) => sortBeautyPartiesByTitle([...prev, created]));

  const replaceUpdated = (updated: AdminBeautyPartyDetail) =>
    setItems((prev) =>
      sortBeautyPartiesByTitle(prev.map((i) => (i.id === updated.id ? updated : i))),
    );

  const removeById = (deletedId: string): AdminBeautyPartyDetail | null => {
    const remaining = items().filter((i) => i.id !== deletedId);
    setItems(remaining);
    return remaining[0] ?? null;
  };

  return {
    setItems,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    isCreating,
    selectedItem,
    hasSelection,
    filteredItems,
    appendCreated,
    replaceUpdated,
    removeById,
  };
}

export function createBeautyPartiesState(getAdminClient: () => AdminApiClient) {
  const collection = createBeautyPartiesCollection();
  const fields = createBeautyPartyFormSignals();

  const mutations = createBeautyPartiesMutations({
    getAdminClient,
    isCreating: collection.isCreating,
    selectedItem: collection.selectedItem,
    fields,
    onCreated: (created) => {
      collection.appendCreated(created);
      selectItem(created);
    },
    onUpdated: (updated) => {
      collection.replaceUpdated(updated);
      form.hydrateForm(updated);
    },
    onDeleted: (deletedId) => {
      const next = collection.removeById(deletedId);
      if (next) selectItem(next);
      else collection.setSelectedId(null);
    },
  });

  const form = createBeautyPartyFormActions(fields, mutations.resetTransientStatus);
  const selectItem = (item: AdminBeautyPartyDetail) => {
    collection.setSelectedId(item.id);
    form.hydrateForm(item);
  };
  const startNew = () => {
    collection.setSelectedId(NEW_BEAUTY_PARTY_ID);
    form.hydrateForm(null);
  };
  const resetForm = () =>
    form.hydrateForm(collection.isCreating() ? null : collection.selectedItem());
  const clearSelection = () => collection.setSelectedId(null);

  const loader = createBeautyPartiesLoader({
    getAdminClient,
    selectedId: collection.selectedId,
    setItems: collection.setItems,
    onSelectItem: selectItem,
    onClearSelection: clearSelection,
  });

  onMount(() => {
    void loader.loadBeautyParties();
  });

  return {
    loader,
    mutations,
    fields,
    collection,
    isDirty: form.isDirty,
    selectItem,
    startNew,
    resetForm,
    clearSelection,
  };
}
