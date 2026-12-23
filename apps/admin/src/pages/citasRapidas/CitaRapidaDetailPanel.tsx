import type { AdminProcessDetail, AdminProcessTreatmentOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { CitaRapidaTreatmentsSection } from "./CitaRapidaTreatmentsSection";

const DURATION_OPTIONS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface CitaRapidaDetailPanelProps {
  isCreating: boolean;
  selectedCita: AdminProcessDetail | null;
  summary: string;
  duration: number;
  treatments: AdminProcessTreatmentOption[];
  selectedTreatments: string[];
  treatmentSearch: string;
  filteredTreatmentOptions: AdminProcessTreatmentOption[];
  confirmDelete: boolean;
  deleting: boolean;
  onSummaryChange: (value: string) => void;
  onDurationChange: (value: number) => void;
  onTreatmentSearchChange: (value: string) => void;
  onAddTreatment: (id: string) => void;
  onRemoveTreatment: (id: string) => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

export function CitaRapidaDetailPanel(props: CitaRapidaDetailPanelProps) {
  return (
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h2 class="text-lg font-bold text-stone-900">
            {props.isCreating ? "Nueva cita rápida" : props.selectedCita?.summary}
          </h2>
          <Show when={!props.isCreating && props.selectedCita}>
            {(cita) => (
              <p class="text-xs text-stone-500">
                ID proceso: <span class="font-mono">#{cita().processId}</span>
              </p>
            )}
          </Show>
        </div>

        <Show when={!props.isCreating && props.selectedCita}>
          <div class="flex items-center gap-2">
            <Show
              when={props.confirmDelete}
              fallback={
                <button
                  type="button"
                  onClick={() => props.onRequestDelete()}
                  class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  Eliminar
                </button>
              }
            >
              <button
                type="button"
                disabled={props.deleting}
                onClick={() => props.onConfirmDelete()}
                class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {props.deleting ? "Eliminando..." : "Confirmar eliminación"}
              </button>
              <button
                type="button"
                onClick={() => props.onCancelDelete()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
              >
                Cancelar
              </button>
            </Show>
          </div>
        </Show>
      </div>

      <form id="admin-cita-rapida-form" onSubmit={(e) => props.onSubmit(e)} class="mt-5 space-y-5">
        <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-3">
          <div class="sm:col-span-2">
            <label
              for="process-summary"
              class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
            >
              Título *
            </label>
            <input
              id="process-summary"
              type="text"
              required
              value={props.summary}
              onInput={(e) => props.onSummaryChange(e.currentTarget.value)}
              placeholder="Ej. Bloqueo limpieza, Cita rápida cejas..."
              class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              for="process-duration"
              class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
            >
              Duración *
            </label>
            <select
              id="process-duration"
              value={props.duration}
              onChange={(e) => props.onDurationChange(Number(e.currentTarget.value))}
              class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            >
              <For each={DURATION_OPTIONS}>
                {(val) => <option value={val}>{Math.round(val * 60)} minutos</option>}
              </For>
            </select>
          </div>
        </section>

        <CitaRapidaTreatmentsSection
          treatments={props.treatments}
          selectedTreatments={props.selectedTreatments}
          treatmentSearch={props.treatmentSearch}
          filteredOptions={props.filteredTreatmentOptions}
          onTreatmentSearchChange={props.onTreatmentSearchChange}
          onAddTreatment={props.onAddTreatment}
          onRemoveTreatment={props.onRemoveTreatment}
        />
      </form>
    </div>
  );
}
