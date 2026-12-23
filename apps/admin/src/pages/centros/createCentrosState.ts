import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminCenterDetail } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";

const DEFAULT_CENTER_COLOR = "#56ab29";
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function normalizeCenterColor(color: string): string {
  return HEX_COLOR_PATTERN.test(color) ? color : DEFAULT_CENTER_COLOR;
}

function filterCentersByQuery(centers: AdminCenterDetail[], query: string): AdminCenterDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return centers;
  return centers.filter(
    (center) =>
      center.label.toLowerCase().includes(normalized) ||
      center.id.toLowerCase().includes(normalized) ||
      center.address.toLowerCase().includes(normalized),
  );
}

interface CenterFormSignals {
  label: Accessor<string>;
  setLabel: Setter<string>;
  address: Accessor<string>;
  setAddress: Setter<string>;
  phone: Accessor<string>;
  setPhone: Setter<string>;
  mobile: Accessor<string>;
  setMobile: Setter<string>;
  color: Accessor<string>;
  setColor: Setter<string>;
  rooms: Accessor<string[]>;
  setRooms: Setter<string[]>;
  newRoom: Accessor<string>;
  setNewRoom: Setter<string>;
}

function createCenterFormSignals(): CenterFormSignals {
  const [label, setLabel] = createSignal("");
  const [address, setAddress] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [mobile, setMobile] = createSignal("");
  const [color, setColor] = createSignal(DEFAULT_CENTER_COLOR);
  const [rooms, setRooms] = createSignal<string[]>([]);
  const [newRoom, setNewRoom] = createSignal("");

  return {
    label,
    setLabel,
    address,
    setAddress,
    phone,
    setPhone,
    mobile,
    setMobile,
    color,
    setColor,
    rooms,
    setRooms,
    newRoom,
    setNewRoom,
  };
}

function createCenterFormActions(fields: CenterFormSignals, onClearSaveStatus: () => void) {
  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({
      label: fields.label(),
      address: fields.address(),
      phone: fields.phone(),
      mobile: fields.mobile(),
      color: fields.color(),
      rooms: fields.rooms(),
    }),
  );

  const hydrate = (center: AdminCenterDetail) => {
    fields.setLabel(center.label);
    fields.setAddress(center.address);
    fields.setPhone(center.phone);
    fields.setMobile(center.mobile);
    fields.setColor(normalizeCenterColor(center.color));
    fields.setRooms([...center.rooms]);
    fields.setNewRoom("");
    onClearSaveStatus();
    markClean();
  };

  const addRoom = () => {
    const cleaned = fields.newRoom().trim();
    if (!cleaned) return;
    if (!fields.rooms().some((room) => room.toLowerCase() === cleaned.toLowerCase())) {
      fields.setRooms((prev) => [...prev, cleaned]);
    }
    fields.setNewRoom("");
  };

  const removeRoom = (roomName: string) => {
    fields.setRooms((prev) => prev.filter((room) => room !== roomName));
  };

  return { isDirty, hydrate, addRoom, removeRoom };
}

interface CenterSaveActionParams {
  getAdminClient: () => AdminApiClient;
  selectedCenter: Accessor<AdminCenterDetail | null>;
  fields: CenterFormSignals;
  onUpdated: (updated: AdminCenterDetail) => void;
}

function createCenterSaveAction(params: CenterSaveActionParams) {
  const [saving, setSaving] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const clearStatus = () => {
    setSaveError(null);
    setSaveSuccess(null);
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const current = params.selectedCenter();
    if (!current) return;

    setSaving(true);
    clearStatus();
    try {
      const updated = await params.getAdminClient().centers.update.mutate({
        id: current.id,
        label: params.fields.label().trim(),
        address: params.fields.address().trim(),
        phone: params.fields.phone().trim(),
        mobile: params.fields.mobile().trim(),
        color: params.fields.color().trim(),
        rooms: params.fields.rooms(),
      });
      params.onUpdated(updated);
      setSaveSuccess("Centro actualizado correctamente.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo actualizar el centro.");
    } finally {
      setSaving(false);
    }
  };

  return { saving, saveError, saveSuccess, clearStatus, submit };
}

interface CentersLoaderParams {
  getAdminClient: () => AdminApiClient;
  selectedId: Accessor<string | null>;
  setCenters: Setter<AdminCenterDetail[]>;
  onSelectCenter: (center: AdminCenterDetail) => void;
}

function createCentersLoader(params: CentersLoaderParams) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadCenters = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await params.getAdminClient().centers.list.query();
      params.setCenters(res.centers);
      const currentId = params.selectedId();
      const target = res.centers.find((c) => c.id === currentId) ?? res.centers[0] ?? null;
      if (target) params.onSelectCenter(target);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "No se pudieron cargar los centros.");
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadCenters };
}

export function createCentrosState(getAdminClient: () => AdminApiClient) {
  const [centers, setCenters] = createSignal<AdminCenterDetail[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const fields = createCenterFormSignals();
  const selectedCenter = createMemo(() => centers().find((c) => c.id === selectedId()) ?? null);
  const filteredCenters = createMemo(() => filterCentersByQuery(centers(), search()));

  const save = createCenterSaveAction({
    getAdminClient,
    selectedCenter,
    fields,
    onUpdated: (updated) => {
      setCenters((prev) => prev.map((center) => (center.id === updated.id ? updated : center)));
      form.hydrate(updated);
    },
  });
  const form = createCenterFormActions(fields, save.clearStatus);

  const selectCenter = (center: AdminCenterDetail) => {
    setSelectedId(center.id);
    form.hydrate(center);
  };

  const loader = createCentersLoader({
    getAdminClient,
    selectedId,
    setCenters,
    onSelectCenter: selectCenter,
  });

  const resetSelected = () => {
    const current = selectedCenter();
    if (current) form.hydrate(current);
  };

  onMount(() => {
    void loader.loadCenters();
  });

  return {
    loading: loader.loading,
    loadError: loader.loadError,
    selectedId,
    search,
    setSearch,
    selectedCenter,
    filteredCenters,
    fields,
    form,
    save,
    selectCenter,
    clearSelection: () => setSelectedId(null),
    loadCenters: loader.loadCenters,
    resetSelected,
  };
}
