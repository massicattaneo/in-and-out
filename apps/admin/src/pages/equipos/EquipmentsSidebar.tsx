import type { AdminEquipmentDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface EquipmentsSidebarProps {
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  loadError: string | null;
  equipments: AdminEquipmentDetail[];
  selectedId: string | null;
  onStartNew: () => void;
  onSelectEquipment: (equipment: AdminEquipmentDetail) => void;
  onRetryLoad: () => void;
}

export function EquipmentsSidebar(props: EquipmentsSidebarProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="border-b border-stone-200 p-4">
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-base font-bold text-stone-900">Equipos</h1>
          <button
            type="button"
            onClick={() => props.onStartNew()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
          >
            + Nuevo equipo
          </button>
        </div>
        <input
          type="text"
          value={props.search}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Buscar equipo..."
          class="mt-3 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-2">
        <Show when={props.loadError}>
          {(err) => (
            <div class="m-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <div>{err()}</div>
              <button
                type="button"
                onClick={() => props.onRetryLoad()}
                class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!props.loading}
          fallback={<p class="p-4 text-xs text-stone-500">Cargando equipos...</p>}
        >
          <Show
            when={props.equipments.length > 0}
            fallback={
              <p class="p-4 text-center text-xs text-stone-400">No se encontraron equipos.</p>
            }
          >
            <div class="space-y-1">
              <For each={props.equipments}>
                {(equipment) => {
                  const isSelected = () => props.selectedId === equipment.id;
                  const totalUnits = () =>
                    equipment.installations.reduce((sum, item) => sum + item.quantity, 0);
                  return (
                    <button
                      type="button"
                      onClick={() => props.onSelectEquipment(equipment)}
                      class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                        isSelected()
                          ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                          : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                      }`}
                    >
                      <div class="min-w-0">
                        <div class="truncate text-sm font-semibold">{equipment.label}</div>
                        <div class="truncate text-[11px] text-stone-500">
                          <span class="font-mono">{equipment.id}</span> · {totalUnits()} ud. en{" "}
                          {equipment.installations.length} centro
                          {equipment.installations.length === 1 ? "" : "s"}
                        </div>
                      </div>
                    </button>
                  );
                }}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
