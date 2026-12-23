import type { AdminCenterDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface CentersSidebarProps {
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  loadError: string | null;
  centers: AdminCenterDetail[];
  selectedId: string | null;
  onSelectCenter: (center: AdminCenterDetail) => void;
  onRetryLoad: () => void;
}

export function CentersSidebar(props: CentersSidebarProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="border-b border-stone-200 p-4">
        <h1 class="text-base font-bold text-stone-900">Centros</h1>
        <p class="mt-0.5 text-xs text-stone-500">
          Datos de contacto, color identificativo y cabinas por centro.
        </p>
        <input
          type="text"
          value={props.search}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Buscar centro..."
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
          fallback={<p class="p-4 text-xs text-stone-500">Cargando centros...</p>}
        >
          <div class="space-y-1">
            <For each={props.centers}>
              {(center) => {
                const isSelected = () => props.selectedId === center.id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectCenter(center)}
                    class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      isSelected()
                        ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                        : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                    }`}
                  >
                    <div class="flex min-w-0 items-center gap-2.5">
                      <span
                        class="h-3 w-3 shrink-0 rounded-full border border-black/10"
                        style={{ "background-color": center.color || "#56ab29" }}
                      />
                      <div class="min-w-0">
                        <div class="truncate text-sm font-semibold">{center.label}</div>
                        <div class="truncate text-[11px] text-stone-500">
                          {center.rooms.length} cabina{center.rooms.length === 1 ? "" : "s"}
                        </div>
                      </div>
                    </div>

                    <div class="flex shrink-0 items-center gap-1">
                      <Show when={center.closed}>
                        <span class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          Cerrado
                        </span>
                      </Show>
                      <Show when={!center.physical}>
                        <span class="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                          Online
                        </span>
                      </Show>
                    </div>
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
