import type { AdminEquipmentCenterOption, LegacyCenterId } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { EditableInstallation } from "./createEquiposState";

export interface EquipmentInstallationsSectionProps {
  centers: AdminEquipmentCenterOption[];
  availableCenters: AdminEquipmentCenterOption[];
  installations: EditableInstallation[];
  onAddCenter: (centerId: LegacyCenterId) => void;
  onRemoveCenter: (centerId: LegacyCenterId) => void;
  onUpdateQuantity: (centerId: LegacyCenterId, delta: number) => void;
  onToggleRoom: (centerId: LegacyCenterId, roomName: string) => void;
}

interface InstallationCenterCardProps {
  installation: EditableInstallation;
  centerOption: AdminEquipmentCenterOption | undefined;
  onRemoveCenter: (centerId: LegacyCenterId) => void;
  onUpdateQuantity: (centerId: LegacyCenterId, delta: number) => void;
  onToggleRoom: (centerId: LegacyCenterId, roomName: string) => void;
}

function InstallationCenterCard(props: InstallationCenterCardProps) {
  const centerLabel = () => props.centerOption?.label ?? props.installation.centerId;
  const rooms = () => props.centerOption?.rooms ?? [];

  return (
    <div class="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <span
            class="h-2.5 w-2.5 rounded-full"
            style={{
              "background-color": props.centerOption?.color || "#56ab29",
            }}
          />
          <span class="text-sm font-semibold text-stone-900">{centerLabel()}</span>
        </div>

        <div class="flex items-center gap-2">
          <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
            <button
              type="button"
              aria-label={`Reducir cantidad en ${centerLabel()}`}
              onClick={() => props.onUpdateQuantity(props.installation.centerId, -1)}
              class="cursor-pointer px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              −
            </button>
            <span class="min-w-16 px-2 text-center text-xs font-semibold text-stone-900">
              {props.installation.quantity} equipo{props.installation.quantity === 1 ? "" : "s"}
            </span>
            <button
              type="button"
              aria-label={`Aumentar cantidad en ${centerLabel()}`}
              onClick={() => props.onUpdateQuantity(props.installation.centerId, 1)}
              class="cursor-pointer px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => props.onRemoveCenter(props.installation.centerId)}
            class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            Quitar
          </button>
        </div>
      </div>

      <Show when={rooms().length > 0}>
        <div class="mt-3 border-t border-stone-200/80 pt-3">
          <div class="mb-2 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
            Cabinas habilitadas
          </div>
          <div class="flex flex-wrap gap-2">
            <For each={rooms()}>
              {(room) => {
                const active = () => props.installation.rooms.includes(room);
                return (
                  <label
                    class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active()
                        ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active()}
                      onChange={() => props.onToggleRoom(props.installation.centerId, room)}
                      class="h-3.5 w-3.5 accent-[#56ab29]"
                    />
                    <span>{room}</span>
                  </label>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}

export function EquipmentInstallationsSection(props: EquipmentInstallationsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-stone-900">Instalaciones por centro</h3>
          <p class="mt-0.5 text-xs text-stone-500">
            Unidades disponibles y cabinas asignadas en cada centro físico.
          </p>
        </div>

        <Show when={props.availableCenters.length > 0}>
          <select
            aria-label="Añadir centro"
            value=""
            onChange={(e) => {
              const val = e.currentTarget.value as LegacyCenterId;
              if (val) props.onAddCenter(val);
              e.currentTarget.value = "";
            }}
            class="rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-800 focus:border-[#56ab29] focus:outline-none"
          >
            <option value="">+ Añadir centro...</option>
            <For each={props.availableCenters}>
              {(center) => <option value={center.id}>{center.label}</option>}
            </For>
          </select>
        </Show>
      </div>

      <div class="mt-4 space-y-3">
        <Show
          when={props.installations.length > 0}
          fallback={
            <p class="rounded-xl border border-dashed border-stone-200 py-5 text-center text-xs text-stone-400">
              Este equipo no está asignado a ningún centro todavía.
            </p>
          }
        >
          <For each={props.installations}>
            {(installation) => (
              <InstallationCenterCard
                installation={installation}
                centerOption={props.centers.find((center) => center.id === installation.centerId)}
                onRemoveCenter={props.onRemoveCenter}
                onUpdateQuantity={props.onUpdateQuantity}
                onToggleRoom={props.onToggleRoom}
              />
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}
