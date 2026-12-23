import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminEquipmentCenterOption,
  AdminEquipmentDetail,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";

const NEW_EQUIPMENT_ID = "__new__";

export interface EditableInstallation {
  centerId: LegacyCenterId;
  quantity: number;
  rooms: string[];
}

function filterEquipmentsByQuery(
  equipments: AdminEquipmentDetail[],
  query: string,
): AdminEquipmentDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return equipments;
  return equipments.filter(
    (equipment) =>
      equipment.label.toLowerCase().includes(normalized) ||
      equipment.id.toLowerCase().includes(normalized),
  );
}

function sortEquipmentsByLabel(equipments: AdminEquipmentDetail[]): AdminEquipmentDetail[] {
  return [...equipments].sort((a, b) => a.label.localeCompare(b.label, "es"));
}

function findAvailableCenters(
  centers: AdminEquipmentCenterOption[],
  installations: EditableInstallation[],
): AdminEquipmentCenterOption[] {
  const used = new Set(installations.map((item) => item.centerId));
  return centers.filter((center) => !used.has(center.id));
}

function cloneInstallations(equipment: AdminEquipmentDetail | null): EditableInstallation[] {
  if (!equipment) return [];
  return equipment.installations.map((installation) => ({
    centerId: installation.centerId as LegacyCenterId,
    quantity: installation.quantity,
    rooms: [...installation.rooms],
  }));
}

function toggleInstallationRoom(
  installation: EditableInstallation,
  roomName: string,
): EditableInstallation {
  const exists = installation.rooms.includes(roomName);
  return {
    ...installation,
    rooms: exists
      ? installation.rooms.filter((room) => room !== roomName)
      : [...installation.rooms, roomName],
  };
}

interface EquipmentCatalog {
  equipments: Accessor<AdminEquipmentDetail[]>;
  setEquipments: Setter<AdminEquipmentDetail[]>;
  centers: Accessor<AdminEquipmentCenterOption[]>;
  setCenters: Setter<AdminEquipmentCenterOption[]>;
  selectedId: Accessor<string | null>;
  setSelectedId: Setter<string | null>;
  search: Accessor<string>;
  setSearch: Setter<string>;
  isCreating: Accessor<boolean>;
  selectedEquipment: Accessor<AdminEquipmentDetail | null>;
  hasSelection: Accessor<boolean>;
  filteredEquipments: Accessor<AdminEquipmentDetail[]>;
}

function createEquipmentCatalog(): EquipmentCatalog {
  const [equipments, setEquipments] = createSignal<AdminEquipmentDetail[]>([]);
  const [centers, setCenters] = createSignal<AdminEquipmentCenterOption[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const isCreating = createMemo(() => selectedId() === NEW_EQUIPMENT_ID);
  const selectedEquipment = createMemo(() =>
    isCreating() ? null : (equipments().find((item) => item.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedEquipment()));
  const filteredEquipments = createMemo(() => filterEquipmentsByQuery(equipments(), search()));

  return {
    equipments,
    setEquipments,
    centers,
    setCenters,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    isCreating,
    selectedEquipment,
    hasSelection,
    filteredEquipments,
  };
}

interface EquipmentDraft {
  label: Accessor<string>;
  setLabel: Setter<string>;
  installations: Accessor<EditableInstallation[]>;
  isDirty: Accessor<boolean>;
  hydrate: (equipment: AdminEquipmentDetail | null) => void;
  addCenterInstallation: (centerId: LegacyCenterId) => void;
  removeCenterInstallation: (centerId: LegacyCenterId) => void;
  updateQuantity: (centerId: LegacyCenterId, delta: number) => void;
  toggleRoom: (centerId: LegacyCenterId, roomName: string) => void;
}

function createEquipmentDraft(onHydrateClearStatus: () => void): EquipmentDraft {
  const [label, setLabel] = createSignal("");
  const [installations, setInstallations] = createSignal<EditableInstallation[]>([]);

  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({ label: label(), installations: installations() }),
  );

  const hydrate = (equipment: AdminEquipmentDetail | null) => {
    setLabel(equipment?.label ?? "");
    setInstallations(cloneInstallations(equipment));
    onHydrateClearStatus();
    markClean();
  };

  const addCenterInstallation = (centerId: LegacyCenterId) => {
    if (!centerId) return;
    setInstallations((prev) =>
      prev.some((item) => item.centerId === centerId)
        ? prev
        : [...prev, { centerId, quantity: 1, rooms: [] }],
    );
  };

  const removeCenterInstallation = (centerId: LegacyCenterId) => {
    setInstallations((prev) => prev.filter((item) => item.centerId !== centerId));
  };

  const updateQuantity = (centerId: LegacyCenterId, delta: number) => {
    setInstallations((prev) =>
      prev.map((item) =>
        item.centerId === centerId
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item,
      ),
    );
  };

  const toggleRoom = (centerId: LegacyCenterId, roomName: string) => {
    setInstallations((prev) =>
      prev.map((item) =>
        item.centerId === centerId ? toggleInstallationRoom(item, roomName) : item,
      ),
    );
  };

  return {
    label,
    setLabel,
    installations,
    isDirty,
    hydrate,
    addCenterInstallation,
    removeCenterInstallation,
    updateQuantity,
    toggleRoom,
  };
}

interface EquipmentMutationsParams {
  getAdminClient: () => AdminApiClient;
  catalog: EquipmentCatalog;
  draft: EquipmentDraft;
  onSelectEquipment: (equipment: AdminEquipmentDetail) => void;
}

async function persistEquipmentRecord(params: EquipmentMutationsParams): Promise<string | null> {
  const payload = {
    label: params.draft.label().trim(),
    installations: params.draft.installations(),
  };

  if (params.catalog.isCreating()) {
    const created = await params.getAdminClient().equipments.create.mutate(payload);
    params.catalog.setEquipments((prev) => sortEquipmentsByLabel([...prev, created]));
    params.onSelectEquipment(created);
    return "Equipo creado correctamente.";
  }

  const current = params.catalog.selectedEquipment();
  if (!current) return null;
  const updated = await params.getAdminClient().equipments.update.mutate({
    id: current.id,
    ...payload,
  });
  params.catalog.setEquipments((prev) =>
    sortEquipmentsByLabel(prev.map((item) => (item.id === updated.id ? updated : item))),
  );
  params.draft.hydrate(updated);
  return "Equipo actualizado correctamente.";
}

function createEquipmentMutations(params: EquipmentMutationsParams) {
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const clearStatus = () => {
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
      const successMessage = await persistEquipmentRecord(params);
      if (successMessage) setSaveSuccess(successMessage);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo guardar el equipo.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = params.catalog.selectedEquipment();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await params.getAdminClient().equipments.delete.mutate({ id: current.id });
      const remaining = params.catalog.equipments().filter((item) => item.id !== current.id);
      params.catalog.setEquipments(remaining);
      setConfirmDelete(false);
      if (remaining[0]) params.onSelectEquipment(remaining[0]);
      else params.catalog.setSelectedId(null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar el equipo.");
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
    clearStatus,
    handleSave,
    handleDelete,
  };
}

interface EquipmentsLoaderParams {
  getAdminClient: () => AdminApiClient;
  catalog: EquipmentCatalog;
  onSelectEquipment: (equipment: AdminEquipmentDetail) => void;
}

function createEquipmentsLoader(params: EquipmentsLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const syncSelectionAfterLoad = (loaded: AdminEquipmentDetail[]) => {
    const current = params.catalog.selectedId();
    if (current && current !== NEW_EQUIPMENT_ID) {
      const found = loaded.find((item) => item.id === current) ?? loaded[0] ?? null;
      if (found) params.onSelectEquipment(found);
      else params.catalog.setSelectedId(null);
      return;
    }
    if (!current && loaded[0]) {
      params.onSelectEquipment(loaded[0]);
    }
  };

  const loadEquipments = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await params.getAdminClient().equipments.list.query();
      params.catalog.setEquipments(res.equipments);
      params.catalog.setCenters(res.centers);
      syncSelectionAfterLoad(res.equipments);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar los equipos.");
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadEquipments };
}

export function createEquiposState(getAdminClient: () => AdminApiClient) {
  const catalog = createEquipmentCatalog();
  const draft = createEquipmentDraft(() => mutations.clearStatus());
  const availableCentersToAdd = createMemo(() =>
    findAvailableCenters(catalog.centers(), draft.installations()),
  );

  const selectEquipment = (equipment: AdminEquipmentDetail) => {
    catalog.setSelectedId(equipment.id);
    draft.hydrate(equipment);
  };

  const startNew = () => {
    catalog.setSelectedId(NEW_EQUIPMENT_ID);
    draft.hydrate(null);
  };

  const mutations = createEquipmentMutations({
    getAdminClient,
    catalog,
    draft,
    onSelectEquipment: selectEquipment,
  });

  const loader = createEquipmentsLoader({
    getAdminClient,
    catalog,
    onSelectEquipment: selectEquipment,
  });

  onMount(() => {
    void loader.loadEquipments();
  });

  return {
    loading: loader.loading,
    loadError: loader.loadError,
    centers: catalog.centers,
    selectedId: catalog.selectedId,
    search: catalog.search,
    setSearch: catalog.setSearch,
    isCreating: catalog.isCreating,
    selectedEquipment: catalog.selectedEquipment,
    hasSelection: catalog.hasSelection,
    filteredEquipments: catalog.filteredEquipments,
    availableCentersToAdd,
    draft,
    mutations,
    selectEquipment,
    startNew,
    clearSelection: () => catalog.setSelectedId(null),
    resetForm: () => draft.hydrate(catalog.isCreating() ? null : catalog.selectedEquipment()),
    loadEquipments: loader.loadEquipments,
  };
}
