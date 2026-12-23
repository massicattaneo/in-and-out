import { For, Show } from "solid-js";
import type { PageRef, WorkerOption } from "./workerDocumentBatch";

export interface UnmatchedPagesCardProps {
  unmatchedPages: PageRef[];
  workers: WorkerOption[];
  onAssignPage: (unmatchedIndex: number, workerIndexValue: string) => void;
}

export function UnmatchedPagesCard(props: UnmatchedPagesCardProps) {
  return (
    <Show when={props.unmatchedPages.length > 0}>
      <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
        <h3 class="text-xs font-bold tracking-wide text-amber-900 uppercase">
          Páginas sin emparejar ({props.unmatchedPages.length})
        </h3>
        <p class="mt-0.5 text-[11px] text-amber-800">
          Estas páginas no coincidieron automáticamente con ninguna empleada. Puedes asignarlas
          manualmente:
        </p>
        <div class="mt-3 space-y-2">
          <For each={props.unmatchedPages}>
            {(page, idx) => (
              <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3 text-xs">
                <div class="min-w-0 flex-1">
                  <div class="font-semibold text-stone-900">
                    {page.fileName} · Página {page.pageNumber}
                  </div>
                  <p class="mt-0.5 truncate text-[11px] text-stone-500">
                    {page.excerpt || "(Sin texto legible)"}
                  </p>
                </div>
                <select
                  aria-label={`Asignar página ${page.pageNumber}`}
                  value=""
                  onChange={(e) => props.onAssignPage(idx(), e.currentTarget.value)}
                  class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-800"
                >
                  <option value="">Asignar manualmente…</option>
                  <For each={props.workers}>
                    {(worker) => (
                      <option value={String(worker.workerIndex)}>
                        {worker.workerLabel} ({worker.workerFullName})
                      </option>
                    )}
                  </For>
                </select>
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
