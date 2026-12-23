import { formatEur, type AdminBonusTreatmentOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { IncludedBonusTreatment } from "./bonusFormDraft";

export interface BonusTreatmentsSectionProps {
  treatments: AdminBonusTreatmentOption[];
  includedTreatments: IncludedBonusTreatment[];
  filteredTreatmentOptions: AdminBonusTreatmentOption[];
  treatmentSearch: string;
  realTotalPrice: number;
  onTreatmentSearchChange: (value: string) => void;
  onAddTreatment: (id: AdminBonusTreatmentOption["id"]) => void;
  onUpdateTreatmentQty: (id: AdminBonusTreatmentOption["id"], delta: number) => void;
  onRemoveTreatment: (id: AdminBonusTreatmentOption["id"]) => void;
}

export function BonusTreatmentsSection(props: BonusTreatmentsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-stone-900">Tratamientos incluidos</h3>
        <div class="text-xs font-semibold text-stone-700">
          Precio real: <span class="text-[#36671b]">{formatEur(props.realTotalPrice)}</span>
        </div>
      </div>

      <div class="mt-3">
        <input
          type="text"
          value={props.treatmentSearch}
          onInput={(e) => props.onTreatmentSearchChange(e.currentTarget.value)}
          placeholder="Buscar tratamiento para añadir..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <Show when={props.treatmentSearch.trim().length > 0}>
          <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
            <For each={props.filteredTreatmentOptions}>
              {(trt) => (
                <button
                  type="button"
                  onClick={() => props.onAddTreatment(trt.id)}
                  class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#f2f9ee]"
                >
                  <span>
                    <strong>{trt.type}:</strong> {trt.title}
                  </span>
                  <span class="font-semibold text-stone-600">{formatEur(trt.price)}</span>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <div class="mt-3 space-y-2">
        <Show
          when={props.includedTreatments.length > 0}
          fallback={
            <p class="text-xs text-stone-400">Sin tratamientos vinculados (bono de crédito).</p>
          }
        >
          <For each={props.includedTreatments}>
            {(item) => {
              const treatment = () => props.treatments.find((t) => t.id === item.id);
              const label = () => {
                const match = treatment();
                return match ? `${match.type}: ${match.title}` : item.id;
              };
              return (
                <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
                  <div class="min-w-0 text-xs">
                    <span class="font-semibold text-stone-900">{label()}</span>
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                      <button
                        type="button"
                        onClick={() => props.onUpdateTreatmentQty(item.id, -1)}
                        class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                      >
                        −
                      </button>
                      <span class="min-w-8 text-center text-xs font-semibold">
                        {item.quantity}x
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onUpdateTreatmentQty(item.id, 1)}
                        class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => props.onRemoveTreatment(item.id)}
                      class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </section>
  );
}
