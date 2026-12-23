import type { AdminWorkerTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { filterAvailableTreatments, type WorkerTreatmentAssignment } from "./workerForm";

export interface WorkerTreatmentsSectionProps {
  assignedTreatments: WorkerTreatmentAssignment[];
  allTreatments: AdminWorkerTreatmentOption[];
  onAddTreatment: (treatment: AdminWorkerTreatmentOption) => void;
  onAdjustDuration: (treatmentId: string, deltaMinutes: number) => void;
  onRemoveTreatment: (treatmentId: string) => void;
}

export function WorkerTreatmentsSection(props: WorkerTreatmentsSectionProps) {
  const [treatmentSearch, setTreatmentSearch] = createSignal("");

  const treatmentTitleMap = createMemo(() => {
    const map = new Map<string, AdminWorkerTreatmentOption>();
    for (const t of props.allTreatments) {
      map.set(t.id, t);
    }
    return map;
  });

  const availableTreatmentsToAdd = createMemo(() =>
    filterAvailableTreatments(props.allTreatments, props.assignedTreatments, treatmentSearch()),
  );

  return (
    <div class="space-y-3 border-t border-stone-200 pt-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-xs font-semibold tracking-wide text-stone-800 uppercase">
            Tratamientos habilitados ({props.assignedTreatments.length})
          </h3>
          <p class="text-[11px] text-stone-500">
            Ajusta la duración personalizada en bloques de 15 minutos.
          </p>
        </div>
      </div>

      <div class="rounded-xl border border-stone-200 bg-stone-50/50 p-3">
        <input
          type="text"
          aria-label="Buscar tratamiento para añadir"
          value={treatmentSearch()}
          onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
          placeholder="Añadir tratamiento activo..."
          class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={availableTreatmentsToAdd().length > 0}>
          <div class="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            <For each={availableTreatmentsToAdd().slice(0, 20)}>
              {(treatment) => (
                <button
                  type="button"
                  onClick={() => props.onAddTreatment(treatment)}
                  class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 transition hover:border-[#56ab29] hover:bg-[#f5faf2] hover:text-stone-950"
                >
                  + {treatment.title} ({treatment.averageDuration}′)
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <Show
        when={props.assignedTreatments.length > 0}
        fallback={
          <p class="text-xs text-stone-500">Ningún tratamiento habilitado para este empleado.</p>
        }
      >
        <div class="divide-y divide-stone-100 rounded-xl border border-stone-200">
          <For each={props.assignedTreatments}>
            {(item) => {
              const treatmentOption = () => treatmentTitleMap().get(item.id);
              const treatmentLabel = () => treatmentOption()?.title ?? item.id;
              return (
                <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div class="min-w-0">
                    <span class="font-medium text-stone-900">{treatmentLabel()}</span>
                    <span class="ml-2 text-[10px] text-stone-400">{item.id}</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Restar 15 minutos a ${treatmentLabel()}`}
                      disabled={item.duration <= 15}
                      onClick={() => props.onAdjustDuration(item.id, -15)}
                      class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      -15′
                    </button>
                    <span class="min-w-[44px] text-center font-semibold text-stone-800">
                      {item.duration} min
                    </span>
                    <button
                      type="button"
                      aria-label={`Sumar 15 minutos a ${treatmentLabel()}`}
                      onClick={() => props.onAdjustDuration(item.id, 15)}
                      class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      +15′
                    </button>
                    <button
                      type="button"
                      aria-label={`Quitar ${treatmentLabel()}`}
                      onClick={() => props.onRemoveTreatment(item.id)}
                      class="ml-1 cursor-pointer rounded-lg border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}
