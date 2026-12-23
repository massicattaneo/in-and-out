import type { AdminProcessDetail, AdminProcessTreatmentOption } from "@in-and-out/domain";
import { createSignal, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";

export const NEW_CITA_RAPIDA_ID = -1;
const DEFAULT_DURATION_HOURS = 0.25;
const MAX_TREATMENT_SUGGESTIONS = 30;

export function sortCitasRapidasBySummary(items: AdminProcessDetail[]): AdminProcessDetail[] {
  return [...items].sort((a, b) => a.summary.localeCompare(b.summary, "es"));
}

export function filterCitasRapidasByQuery(
  items: AdminProcessDetail[],
  query: string,
): AdminProcessDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter(
    (item) =>
      item.summary.toLowerCase().includes(normalized) ||
      String(item.processId).includes(normalized),
  );
}

export function filterAvailableTreatments(
  treatments: AdminProcessTreatmentOption[],
  chosenIds: string[],
  query: string,
): AdminProcessTreatmentOption[] {
  const normalized = query.trim().toLowerCase();
  const chosen = new Set(chosenIds);
  return treatments
    .filter((treatment) => !chosen.has(treatment.id))
    .filter((treatment) => {
      if (!normalized) return true;
      const displayLabel = `${treatment.type}: ${treatment.title}`.toLowerCase();
      return displayLabel.includes(normalized) || treatment.id.toLowerCase().includes(normalized);
    })
    .slice(0, MAX_TREATMENT_SUGGESTIONS);
}

export interface SelectionSyncParams {
  currentId: number | null;
  items: AdminProcessDetail[];
  onSelect: (item: AdminProcessDetail) => void;
  onClear: () => void;
}

export function syncSelectionAfterLoad(params: SelectionSyncParams) {
  if (params.currentId === NEW_CITA_RAPIDA_ID) return;
  if (params.currentId === null) {
    if (params.items[0]) params.onSelect(params.items[0]);
    return;
  }
  const found =
    params.items.find((item) => item.processId === params.currentId) ?? params.items[0] ?? null;
  if (found) params.onSelect(found);
  else params.onClear();
}

export interface CitaRapidaFormSignals {
  summary: Accessor<string>;
  setSummary: Setter<string>;
  duration: Accessor<number>;
  setDuration: Setter<number>;
  selectedTreatments: Accessor<string[]>;
  setSelectedTreatments: Setter<string[]>;
  treatmentSearch: Accessor<string>;
  setTreatmentSearch: Setter<string>;
}

export function createCitaRapidaFormSignals(): CitaRapidaFormSignals {
  const [summary, setSummary] = createSignal("");
  const [duration, setDuration] = createSignal<number>(DEFAULT_DURATION_HOURS);
  const [selectedTreatments, setSelectedTreatments] = createSignal<string[]>([]);
  const [treatmentSearch, setTreatmentSearch] = createSignal("");

  return {
    summary,
    setSummary,
    duration,
    setDuration,
    selectedTreatments,
    setSelectedTreatments,
    treatmentSearch,
    setTreatmentSearch,
  };
}

export function createCitaRapidaFormActions(
  fields: CitaRapidaFormSignals,
  onResetFeedback: () => void,
) {
  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({
      summary: fields.summary(),
      duration: fields.duration(),
      selectedTreatments: fields.selectedTreatments(),
    }),
  );

  const hydrate = (item: AdminProcessDetail | null) => {
    fields.setSummary(item?.summary ?? "");
    fields.setDuration(item?.duration ?? DEFAULT_DURATION_HOURS);
    fields.setSelectedTreatments(item ? [...item.treatments] : []);
    fields.setTreatmentSearch("");
    onResetFeedback();
    markClean();
  };

  const addTreatment = (id: string) => {
    fields.setSelectedTreatments((prev) => (prev.includes(id) ? prev : [...prev, id]));
    fields.setTreatmentSearch("");
  };

  const removeTreatment = (id: string) => {
    fields.setSelectedTreatments((prev) => prev.filter((item) => item !== id));
  };

  return { isDirty, hydrate, addTreatment, removeTreatment };
}
