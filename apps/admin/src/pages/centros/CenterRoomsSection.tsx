import { For, Show } from "solid-js";

export interface CenterRoomsSectionProps {
  rooms: string[];
  newRoom: string;
  roomEquipmentUsage: Record<string, string[]>;
  onNewRoomChange: (value: string) => void;
  onAddRoom: () => void;
  onRemoveRoom: (roomName: string) => void;
}

export function CenterRoomsSection(props: CenterRoomsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <h3 class="text-sm font-semibold text-stone-900">Cabinas</h3>
      <p class="mt-0.5 text-xs text-stone-500">
        Cabinas disponibles en este centro para asignar equipos y tratamientos.
      </p>

      <div class="mt-3 flex gap-2">
        <input
          id="center-new-room"
          type="text"
          value={props.newRoom}
          onInput={(e) => props.onNewRoomChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              props.onAddRoom();
            }
          }}
          placeholder="Nombre de nueva cabina (ej. Cabina 1)..."
          class="flex-1 rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => props.onAddRoom()}
          class="cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
        >
          + Añadir
        </button>
      </div>

      <div class="mt-3 space-y-2">
        <Show
          when={props.rooms.length > 0}
          fallback={
            <p class="rounded-xl border border-dashed border-stone-200 py-4 text-center text-xs text-stone-400">
              Sin cabinas configuradas.
            </p>
          }
        >
          <For each={props.rooms}>
            {(room) => {
              const linkedEquipments = () => props.roomEquipmentUsage[room] ?? [];
              return (
                <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
                  <div class="min-w-0">
                    <div class="text-sm font-medium text-stone-900">{room}</div>
                    <Show when={linkedEquipments().length > 0}>
                      <div class="text-[11px] text-amber-700">
                        En uso por equipos: {linkedEquipments().join(", ")}
                      </div>
                    </Show>
                  </div>
                  <button
                    type="button"
                    onClick={() => props.onRemoveRoom(room)}
                    class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:border-rose-200 hover:bg-rose-50"
                  >
                    Quitar
                  </button>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </section>
  );
}
