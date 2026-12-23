import { createMemo, createSignal, For, Show } from "solid-js";
import type { DemandHeatmapMetric } from "./demandHeatmapScale";

export interface DemandHeatmapWorkerOption {
  id: string;
  label: string;
  fullName: string;
}

export interface DemandHeatmapTreatmentOption {
  id: string;
  title: string;
  type: string;
}

export interface DemandHeatmapFiltersProps {
  workers: DemandHeatmapWorkerOption[];
  treatments: DemandHeatmapTreatmentOption[];
  selectedWorkerIds: string[];
  selectedTreatmentIds: string[];
  metric: DemandHeatmapMetric;
  onChangeWorkerIds: (ids: string[]) => void;
  onChangeTreatmentIds: (ids: string[]) => void;
  onChangeMetric: (metric: DemandHeatmapMetric) => void;
}

interface TreatmentFilterRowProps {
  treatments: DemandHeatmapTreatmentOption[];
  selectedTreatmentIds: string[];
  onChangeTreatmentIds: (ids: string[]) => void;
}

function toggleSelection(current: string[], id: string): string[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

function TreatmentFilterRow(props: TreatmentFilterRowProps) {
  const [treatmentSearch, setTreatmentSearch] = createSignal("");
  const [showTreatmentPicker, setShowTreatmentPicker] = createSignal(false);

  const filteredTreatments = createMemo(() => {
    const query = treatmentSearch().trim().toLowerCase();
    if (!query) return props.treatments.slice(0, 40);
    return props.treatments
      .filter((t) => t.title.toLowerCase().includes(query) || t.type.toLowerCase().includes(query))
      .slice(0, 40);
  });

  const selectedTreatmentObjects = createMemo(() => {
    const selectedSet = new Set(props.selectedTreatmentIds);
    return props.treatments.filter((t) => selectedSet.has(t.id));
  });

  const toggleTreatment = (id: string) => {
    props.onChangeTreatmentIds(toggleSelection(props.selectedTreatmentIds, id));
  };

  return (
    <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
      <span class="text-xs font-semibold text-stone-700">Tratamientos:</span>
      <div class="relative">
        <button
          type="button"
          onClick={() => setShowTreatmentPicker((visible) => !visible)}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          {props.selectedTreatmentIds.length === 0
            ? "Filtrar tratamientos..."
            : `${props.selectedTreatmentIds.length} seleccionados`}
        </button>
        <Show when={showTreatmentPicker()}>
          <div class="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-xl border border-stone-200 bg-white p-2 shadow-xl">
            <input
              type="text"
              value={treatmentSearch()}
              onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
              placeholder="Buscar tratamiento o categoría..."
              class="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
            <div class="mt-2 max-h-56 space-y-0.5 overflow-y-auto">
              <For each={filteredTreatments()}>
                {(treatment) => {
                  const checked = () => props.selectedTreatmentIds.includes(treatment.id);
                  return (
                    <button
                      type="button"
                      onClick={() => toggleTreatment(treatment.id)}
                      class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                        checked()
                          ? "bg-[#f2f9ee] font-semibold text-[#2d5717]"
                          : "text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <span class="truncate">{treatment.title}</span>
                      <span class="shrink-0 text-[10px] text-stone-400">{treatment.type}</span>
                    </button>
                  );
                }}
              </For>
            </div>
            <div class="mt-2 flex justify-between border-t border-stone-100 pt-2">
              <button
                type="button"
                onClick={() => props.onChangeTreatmentIds([])}
                class="cursor-pointer text-[11px] font-medium text-stone-500 hover:text-stone-900"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => setShowTreatmentPicker(false)}
                class="cursor-pointer rounded-md bg-[#111111] px-2.5 py-1 text-[11px] font-medium text-white"
              >
                Listo
              </button>
            </div>
          </div>
        </Show>
      </div>

      <For each={selectedTreatmentObjects()}>
        {(treatment) => (
          <span class="inline-flex items-center gap-1 rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-medium text-[#2d5717]">
            {treatment.title}
            <button
              type="button"
              aria-label={`Quitar ${treatment.title}`}
              onClick={() => toggleTreatment(treatment.id)}
              class="ml-0.5 cursor-pointer text-[#2d5717]/70 hover:text-[#2d5717]"
            >
              ×
            </button>
          </span>
        )}
      </For>
    </div>
  );
}

export function DemandHeatmapFilters(props: DemandHeatmapFiltersProps) {
  const toggleWorker = (id: string) => {
    props.onChangeWorkerIds(toggleSelection(props.selectedWorkerIds, id));
  };

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-stone-700">Empleadas:</span>
          <button
            type="button"
            onClick={() => props.onChangeWorkerIds([])}
            class={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition ${
              props.selectedWorkerIds.length === 0
                ? "bg-[#111111] text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            Todas
          </button>
          <For each={props.workers}>
            {(worker) => {
              const active = () => props.selectedWorkerIds.includes(worker.id);
              return (
                <button
                  type="button"
                  onClick={() => toggleWorker(worker.id)}
                  class={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active()
                      ? "bg-[#56ab29] text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {worker.label}
                </button>
              );
            }}
          </For>
        </div>

        <div class="inline-flex rounded-xl border border-stone-200 bg-stone-100/70 p-0.5">
          <button
            type="button"
            onClick={() => props.onChangeMetric("count")}
            class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
              props.metric === "count"
                ? "bg-[#111111] text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Nº Citas
          </button>
          <button
            type="button"
            onClick={() => props.onChangeMetric("hours")}
            class={`cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition ${
              props.metric === "hours"
                ? "bg-[#111111] text-white shadow-2xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Horas
          </button>
        </div>
      </div>

      <TreatmentFilterRow
        treatments={props.treatments}
        selectedTreatmentIds={props.selectedTreatmentIds}
        onChangeTreatmentIds={props.onChangeTreatmentIds}
      />
    </section>
  );
}
