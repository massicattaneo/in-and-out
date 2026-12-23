import type { AdminProcessTreatmentOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface CitaRapidaTreatmentsSectionProps {
  treatments: AdminProcessTreatmentOption[];
  selectedTreatments: string[];
  treatmentSearch: string;
  filteredOptions: AdminProcessTreatmentOption[];
  onTreatmentSearchChange: (value: string) => void;
  onAddTreatment: (id: string) => void;
  onRemoveTreatment: (id: string) => void;
}

export function CitaRapidaTreatmentsSection(props: CitaRapidaTreatmentsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <h3 class="text-sm font-semibold text-stone-900">Tratamientos asociados</h3>
      <p class="mt-0.5 text-xs text-stone-500">
        Opcionalmente vincula tratamientos del catálogo a esta plantilla rápida.
      </p>

      <div class="mt-3">
        <input
          type="text"
          value={props.treatmentSearch}
          onInput={(e) => props.onTreatmentSearchChange(e.currentTarget.value)}
          placeholder="Buscar tratamiento para añadir..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />

        <Show when={props.treatmentSearch.trim().length > 0}>
          <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
            <Show
              when={props.filteredOptions.length > 0}
              fallback={<p class="p-3 text-xs text-stone-400">Sin resultados.</p>}
            >
              <For each={props.filteredOptions}>
                {(treatment) => (
                  <button
                    type="button"
                    onClick={() => props.onAddTreatment(treatment.id)}
                    class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs text-stone-800 hover:bg-[#f2f9ee]"
                  >
                    <span>
                      <strong class="font-semibold">{treatment.type}:</strong> {treatment.title}
                    </span>
                    <span class="font-mono text-[10px] text-stone-400">{treatment.id}</span>
                  </button>
                )}
              </For>
            </Show>
          </div>
        </Show>
      </div>

      <div class="mt-3 flex flex-wrap gap-2">
        <Show
          when={props.selectedTreatments.length > 0}
          fallback={<p class="text-xs text-stone-400">Ningún tratamiento vinculado.</p>}
        >
          <For each={props.selectedTreatments}>
            {(treatmentId) => {
              const matched = () => props.treatments.find((item) => item.id === treatmentId);
              const label = () => {
                const match = matched();
                return match ? `${match.type}: ${match.title}` : treatmentId;
              };
              return (
                <span class="inline-flex items-center gap-1.5 rounded-full border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-1 text-xs font-medium text-[#36671b]">
                  <span>{label()}</span>
                  <button
                    type="button"
                    aria-label={`Quitar ${matched()?.title ?? treatmentId}`}
                    onClick={() => props.onRemoveTreatment(treatmentId)}
                    class="cursor-pointer text-stone-500 hover:text-rose-700"
                  >
                    ×
                  </button>
                </span>
              );
            }}
          </For>
        </Show>
      </div>
    </section>
  );
}
