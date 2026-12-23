import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminClosureCenterOption,
  AdminClosureItem,
  ListAdminClosuresOutput,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import {
  buildCenterColorMap,
  filterClosuresByQuery,
  getTodayMadridIso,
  resolveDefaultCenterIndexes,
  type CenterClosureType,
  type ClosureTypeFilter,
} from "./closureFormatting";

interface ValidateClosureFormParams {
  description: string;
  centerIndexes: readonly number[];
  fromDate: string;
  toDate: string;
}

function validateClosureForm(params: ValidateClosureFormParams): string | null {
  if (!params.description) return "Introduce una descripción";
  if (params.centerIndexes.length === 0) return "Selecciona al menos un centro";
  if (params.toDate < params.fromDate) {
    return "La fecha final debe ser igual o posterior a la fecha inicial";
  }
  return null;
}

type ClosureModalFields = ReturnType<typeof createClosureModalFields>;

interface SubmitClosureParams {
  getAdminClient: () => AdminApiClient;
  fields: ClosureModalFields;
  selectedYear: Accessor<number>;
  setSelectedYear: (year: number) => void;
  reloadClosures: () => Promise<void>;
}

function createClosureSubmitHandler(params: SubmitClosureParams) {
  return async (event: SubmitEvent) => {
    event.preventDefault();
    const { fields } = params;
    const trimmedDescription = fields.description().trim();
    const currentFrom = fields.fromDate();
    const currentTo = fields.toDate();
    const selectedCenters = fields.centerIndexes();
    const validationError = validateClosureForm({
      description: trimmedDescription,
      centerIndexes: selectedCenters,
      fromDate: currentFrom,
      toDate: currentTo,
    });
    if (validationError) {
      fields.setError(validationError);
      return;
    }

    fields.setSaving(true);
    fields.setError(null);
    try {
      await params.getAdminClient().closures.createCenter.mutate({
        type: fields.type(),
        description: trimmedDescription,
        centerIndexes: selectedCenters,
        fromDate: currentFrom,
        toDate: currentTo,
      });
      fields.setOpen(false);
      const createdYear = Number(currentFrom.slice(0, 4));
      if (Number.isFinite(createdYear) && createdYear !== params.selectedYear()) {
        params.setSelectedYear(createdYear);
      } else {
        await params.reloadClosures();
      }
    } catch (err) {
      fields.setError(err instanceof Error ? err.message : "No se pudo guardar el cierre");
    } finally {
      fields.setSaving(false);
    }
  };
}

interface CreateModalControllerParams {
  getAdminClient: () => AdminApiClient;
  initialToday: string;
  initialYear: number;
  selectedYear: Accessor<number>;
  setSelectedYear: (year: number) => void;
  centers: Accessor<AdminClosureCenterOption[]>;
  activePhysicalCenters: Accessor<AdminClosureCenterOption[]>;
  reloadClosures: () => Promise<void>;
}

function createClosureModalFields(initialToday: string) {
  const [open, setOpen] = createSignal(false);
  const [type, setType] = createSignal<CenterClosureType>("bankHoliday");
  const [description, setDescription] = createSignal("FESTIVIDAD");
  const [fromDate, setFromDate] = createSignal(initialToday);
  const [toDate, setToDate] = createSignal(initialToday);
  const [centerIndexes, setCenterIndexes] = createSignal<number[]>([]);
  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  return {
    open,
    setOpen,
    type,
    setType,
    description,
    setDescription,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    centerIndexes,
    setCenterIndexes,
    error,
    setError,
    saving,
    setSaving,
  };
}

function createClosureModalState(params: CreateModalControllerParams) {
  const fields = createClosureModalFields(params.initialToday);

  const selectDefaultCenters = () => {
    fields.setCenterIndexes(
      resolveDefaultCenterIndexes(params.centers(), params.activePhysicalCenters()),
    );
  };

  const openModal = (nextType: CenterClosureType) => {
    fields.setType(nextType);
    fields.setDescription(nextType === "bankHoliday" ? "FESTIVIDAD" : "CIERRE");
    const year = params.selectedYear();
    const defaultDate = year === params.initialYear ? params.initialToday : `${year}-01-01`;
    fields.setFromDate(defaultDate);
    fields.setToDate(defaultDate);
    selectDefaultCenters();
    fields.setError(null);
    fields.setOpen(true);
  };

  const updateFromDate = (nextFrom: string) => {
    fields.setFromDate(nextFrom);
    if (fields.toDate() < nextFrom) fields.setToDate(nextFrom);
  };

  const toggleCenter = (centerIndex: number) => {
    fields.setCenterIndexes((prev) =>
      prev.includes(centerIndex)
        ? prev.filter((idx) => idx !== centerIndex)
        : [...prev, centerIndex],
    );
  };

  const submit = createClosureSubmitHandler({
    getAdminClient: params.getAdminClient,
    fields,
    selectedYear: params.selectedYear,
    setSelectedYear: params.setSelectedYear,
    reloadClosures: params.reloadClosures,
  });

  return {
    open: fields.open,
    type: fields.type,
    description: fields.description,
    fromDate: fields.fromDate,
    toDate: fields.toDate,
    centerIndexes: fields.centerIndexes,
    error: fields.error,
    saving: fields.saving,
    setDescription: fields.setDescription,
    setToDate: fields.setToDate,
    updateFromDate,
    openModal,
    closeModal: () => fields.setOpen(false),
    toggleCenter,
    selectDefaultCenters,
    clearCenters: () => fields.setCenterIndexes([]),
    submit,
  };
}

interface DeleteModalControllerParams {
  getAdminClient: () => AdminApiClient;
  setPageError: (message: string | null) => void;
  reloadClosures: () => Promise<void>;
}

function createClosureDeleteState(params: DeleteModalControllerParams) {
  const [target, setTarget] = createSignal<AdminClosureItem | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const confirm = async () => {
    const currentTarget = target();
    if (!currentTarget) return;
    setDeleting(true);
    params.setPageError(null);
    try {
      await params.getAdminClient().closures.delete.mutate({ id: currentTarget.id });
      setTarget(null);
      await params.reloadClosures();
    } catch (err) {
      params.setPageError(err instanceof Error ? err.message : "No se pudo eliminar el registro");
    } finally {
      setDeleting(false);
    }
  };

  return {
    target,
    deleting,
    requestDelete: setTarget,
    cancelDelete: () => setTarget(null),
    confirm,
  };
}

interface ClosuresQueryParams {
  getAdminClient: () => AdminApiClient;
  initialYear: number;
  selectedYear: Accessor<number>;
  selectedCenter: Accessor<string>;
  selectedType: Accessor<ClosureTypeFilter>;
  searchQuery: Accessor<string>;
}

function createClosuresQueryState(params: ClosuresQueryParams) {
  const [closuresOutput, setClosuresOutput] = createSignal<ListAdminClosuresOutput | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  const loadClosures = async () => {
    setLoading(true);
    setError(null);
    try {
      const centerVal = params.selectedCenter();
      const typeVal = params.selectedType();
      const result = await params.getAdminClient().closures.list.query({
        year: params.selectedYear(),
        scope: "centers",
        ...(centerVal !== "all" ? { centerIndex: Number(centerVal) } : {}),
        ...(typeVal !== "all" ? { type: typeVal } : {}),
      });
      setClosuresOutput(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los cierres");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    params.selectedYear();
    params.selectedCenter();
    params.selectedType();
    void loadClosures();
  });

  const centers = createMemo<AdminClosureCenterOption[]>(() => closuresOutput()?.centers ?? []);
  const activePhysicalCenters = createMemo<AdminClosureCenterOption[]>(() =>
    centers().filter((center) => !center.closed && center.physical),
  );
  const availableYears = createMemo<number[]>(
    () => closuresOutput()?.availableYears ?? [params.initialYear + 1, params.initialYear],
  );
  const visibleItems = createMemo<AdminClosureItem[]>(() =>
    filterClosuresByQuery(closuresOutput()?.items ?? [], params.searchQuery()),
  );
  const centerColorMap = createMemo(() => buildCenterColorMap(centers()));

  return {
    loading,
    error,
    setError,
    loadClosures,
    centers,
    activePhysicalCenters,
    availableYears,
    visibleItems,
    centerColorMap,
  };
}

export function createCierresState(getAdminClient: () => AdminApiClient) {
  const initialToday = getTodayMadridIso();
  const initialYear = Number(initialToday.slice(0, 4));

  const [selectedYear, setSelectedYear] = createSignal<number>(initialYear);
  const [selectedCenter, setSelectedCenter] = createSignal<string>("all");
  const [selectedType, setSelectedType] = createSignal<ClosureTypeFilter>("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  const query = createClosuresQueryState({
    getAdminClient,
    initialYear,
    selectedYear,
    selectedCenter,
    selectedType,
    searchQuery,
  });

  const createModal = createClosureModalState({
    getAdminClient,
    initialToday,
    initialYear,
    selectedYear,
    setSelectedYear,
    centers: query.centers,
    activePhysicalCenters: query.activePhysicalCenters,
    reloadClosures: query.loadClosures,
  });

  const deleteModal = createClosureDeleteState({
    getAdminClient,
    setPageError: query.setError,
    reloadClosures: query.loadClosures,
  });

  return {
    selectedYear,
    setSelectedYear,
    selectedCenter,
    setSelectedCenter,
    selectedType,
    setSelectedType,
    searchQuery,
    setSearchQuery,
    loading: query.loading,
    error: query.error,
    centers: query.centers,
    availableYears: query.availableYears,
    visibleItems: query.visibleItems,
    centerColorMap: query.centerColorMap,
    createModal,
    deleteModal,
  };
}
