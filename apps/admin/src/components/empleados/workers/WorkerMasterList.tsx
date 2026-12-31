import type { AdminWorkerDetail } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { filterWorkersByQuery } from "./workerForm";

export interface WorkerMasterListProps {
  workers: AdminWorkerDetail[];
  selectedId: string | "new" | null;
  includeDeleted: boolean;
  loading: boolean;
  loadError: string | null;
  onIncludeDeletedChange: (includeDeleted: boolean) => void;
  onStartNewWorker: () => void;
  onOpenAppGuide: () => void;
  onSelectWorker: (worker: AdminWorkerDetail) => void;
}

export function WorkerMasterList(props: WorkerMasterListProps) {
  const [searchQuery, setSearchQuery] = createSignal("");
  const filteredWorkers = createMemo(() => filterWorkersByQuery(props.workers, searchQuery()));

  return (
    <aside class="flex min-h-0 flex-col gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs lg:col-span-4 lg:h-full">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-stone-900">Equipo ({filteredWorkers().length})</h2>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onOpenAppGuide()}
            title="Enviar instrucciones y enlace de la App de Empleadas por correo"
            class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
          >
            Guía app ✉
          </button>
          <button
            type="button"
            onClick={() => props.onStartNewWorker()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322]"
          >
            + Nuevo empleado
          </button>
        </div>
      </div>

      <input
        type="text"
        aria-label="Buscar empleado"
        value={searchQuery()}
        onInput={(e) => setSearchQuery(e.currentTarget.value)}
        placeholder="Buscar por nombre o correo..."
        class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
      />

      <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-600">
        <input
          type="checkbox"
          checked={props.includeDeleted}
          onChange={(e) => props.onIncludeDeletedChange(e.currentTarget.checked)}
          class="accent-[#56ab29]"
        />
        Mostrar inactivos
      </label>

      <Show when={props.loadError}>
        {(err) => (
          <p role="alert" class="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {err()}
          </p>
        )}
      </Show>

      <Show
        when={!props.loading}
        fallback={<p class="py-6 text-center text-xs text-stone-500">Cargando equipo...</p>}
      >
        <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          <Show
            when={filteredWorkers().length > 0}
            fallback={
              <p class="py-6 text-center text-xs text-stone-500">No se encontraron empleados.</p>
            }
          >
            <For each={filteredWorkers()}>
              {(worker) => {
                const isSelected = () => props.selectedId === worker.id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectWorker(worker)}
                    class={
                      isSelected()
                        ? "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#56ab29] bg-[#f5faf2] px-3 py-2.5 text-left transition"
                        : "flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-3 py-2.5 text-left transition hover:bg-stone-50"
                    }
                  >
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span class="truncate text-xs font-semibold text-stone-900">
                          {worker.label}
                        </span>
                        <Show when={worker.isWaitingList}>
                          <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            Lista espera
                          </span>
                        </Show>
                        <Show when={worker.accessBlocked}>
                          <span class="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                            Bloqueado
                          </span>
                        </Show>
                        <Show when={worker.deleted}>
                          <span class="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-700">
                            Baja
                          </span>
                        </Show>
                        <Show
                          when={
                            !worker.deleted &&
                            !worker.isWaitingList &&
                            worker.hasCalendarShifts === false
                          }
                        >
                          <span
                            title="Sin turnos asignados en el calendario actual"
                            class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600 ring-1 ring-stone-200/80"
                          >
                            Sin turnos
                          </span>
                        </Show>
                      </div>
                      <p class="truncate text-[11px] text-stone-500">{worker.fullName}</p>
                    </div>
                    <span class="shrink-0 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                      #{worker.index}
                    </span>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </Show>
    </aside>
  );
}
