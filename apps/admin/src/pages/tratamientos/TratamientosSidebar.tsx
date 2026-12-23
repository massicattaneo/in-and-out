import { formatEur, type AdminTreatmentDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface TratamientosSidebarProps {
  treatments: AdminTreatmentDetail[];
  types: string[];
  selectedId: string | null;
  search: string;
  filterType: string;
  filterOnlineOnly: boolean;
  loading: boolean;
  loadError: string | null;
  onStartNew: () => void;
  onSearchChange: (value: string) => void;
  onFilterTypeChange: (value: string) => void;
  onFilterOnlineOnlyChange: (checked: boolean) => void;
  onRetryLoad: () => void;
  onSelectTreatment: (treatment: AdminTreatmentDetail) => void;
}

export function TratamientosSidebar(props: TratamientosSidebarProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="space-y-2.5 border-b border-stone-200 p-4">
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-base font-bold text-stone-900">Tratamientos</h1>
          <button
            type="button"
            onClick={() => props.onStartNew()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
          >
            + Nuevo
          </button>
        </div>

        <input
          type="text"
          value={props.search}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Buscar tratamiento..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />

        <div class="flex items-center gap-2">
          <select
            aria-label="Filtrar por tipo"
            value={props.filterType}
            onChange={(e) => props.onFilterTypeChange(e.currentTarget.value)}
            class="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 text-xs text-stone-800"
          >
            <option value="">Todos los tipos</option>
            <For each={props.types}>{(t) => <option value={t}>{t}</option>}</For>
          </select>

          <label class="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-stone-700">
            <input
              type="checkbox"
              checked={props.filterOnlineOnly}
              onChange={(e) => props.onFilterOnlineOnlyChange(e.currentTarget.checked)}
              class="h-3.5 w-3.5 accent-[#56ab29]"
            />
            Online
          </label>
        </div>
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
          fallback={<p class="p-4 text-xs text-stone-500">Cargando tratamientos...</p>}
        >
          <div class="space-y-1">
            <For each={props.treatments}>
              {(trt) => {
                const isSelected = () => props.selectedId === trt.id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectTreatment(trt)}
                    class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      isSelected()
                        ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                        : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                    }`}
                  >
                    <div class="min-w-0">
                      <div class="truncate text-xs font-semibold text-stone-900">{trt.title}</div>
                      <div class="truncate text-[11px] text-stone-500">
                        {trt.type} · {formatEur(trt.price)} · {trt.averageDuration} min
                      </div>
                    </div>
                    <div class="flex shrink-0 flex-col items-end gap-1">
                      <span class="font-mono text-[10px] text-stone-400">{trt.id}</span>
                      <Show when={trt.active}>
                        <span class="rounded-full bg-[#56ab29]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#36671b]">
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
