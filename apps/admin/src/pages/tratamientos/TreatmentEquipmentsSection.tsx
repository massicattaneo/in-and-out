import type { AdminTreatmentDetail, AdminTreatmentEquipmentOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface TreatmentEquipmentsSectionProps {
  equipments: AdminTreatmentEquipmentOption[];
  selectedEquipments: AdminTreatmentDetail["equipments"];
  onToggleEquipment: (eqId: AdminTreatmentDetail["equipments"][number]) => void;
}

export function TreatmentEquipmentsSection(props: TreatmentEquipmentsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <h3 class="text-sm font-semibold text-stone-900">Equipos necesarios</h3>
      <div class="mt-3 flex flex-wrap gap-2">
        <Show
          when={props.equipments.length > 0}
          fallback={<p class="text-xs text-stone-400">No hay equipos configurados.</p>}
        >
          <For each={props.equipments}>
            {(eq) => {
              const checked = () => props.selectedEquipments.includes(eq.id);
              return (
                <label
                  class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    checked()
                      ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                      : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked()}
                    onChange={() => props.onToggleEquipment(eq.id)}
                    class="h-3.5 w-3.5 accent-[#56ab29]"
                  />
                  <span>{eq.label}</span>
                </label>
              );
            }}
          </For>
        </Show>
      </div>
    </section>
  );
}
