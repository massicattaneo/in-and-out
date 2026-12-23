import { For, Show } from "solid-js";
import type { PreviewMatch, PreviewResponse } from "./workerDocumentBatch";

export interface DocumentMatchesTableProps {
  preview: PreviewResponse;
  selectedCount: number;
  canSend: boolean;
  sending: boolean;
  onToggleAll: () => void;
  onToggleWorker: (workerIndex: number) => void;
  onSend: () => void;
}

interface DocumentMatchRowProps {
  match: PreviewMatch;
  onToggle: (workerIndex: number) => void;
}

function DocumentMatchRow(props: DocumentMatchRowProps) {
  return (
    <tr class={props.match.email ? "hover:bg-stone-50/70" : "bg-stone-50/60 opacity-75"}>
      <td class="px-4 py-3">
        <input
          type="checkbox"
          aria-label={`Seleccionar a ${props.match.workerLabel}`}
          checked={props.match.selected}
          disabled={!props.match.email}
          onChange={() => props.onToggle(props.match.workerIndex)}
        />
      </td>
      <td class="px-3 py-3">
        <div class="font-semibold text-stone-900">{props.match.workerLabel}</div>
        <div class="text-[11px] text-stone-500">{props.match.workerFullName}</div>
      </td>
      <td class="px-3 py-3">
        <Show
          when={props.match.email}
          fallback={
            <span class="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
              Sin correo
            </span>
          }
        >
          <span class="text-stone-700">{props.match.email}</span>
        </Show>
      </td>
      <td class="px-3 py-3">
        <div class="flex flex-wrap gap-1">
          <For each={props.match.pages}>
            {(page) => (
              <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                Pág. {page.pageNumber}
              </span>
            )}
          </For>
        </div>
      </td>
      <td class="max-w-xs px-4 py-3 text-[11px] text-stone-500">
        <div class="truncate">{props.match.pages[0]?.excerpt || "—"}</div>
      </td>
    </tr>
  );
}

export function DocumentMatchesTable(props: DocumentMatchesTableProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <div>
          <h3 class="text-sm font-semibold text-stone-900">
            Emparejamiento ({props.preview.matches.length} empleadas · {props.preview.totalPages}{" "}
            páginas en {props.preview.totalFiles} PDF)
          </h3>
          <p class="mt-0.5 text-xs text-stone-500">
            Revisa las páginas asignadas antes de enviar los correos individuales.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => props.onToggleAll()}
            class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Alternar selección
          </button>
          <button
            type="button"
            disabled={props.sending || !props.canSend}
            onClick={() => props.onSend()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499522] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.sending ? "Enviando correos…" : `Enviar correos (${props.selectedCount})`}
          </button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <Show
          when={props.preview.matches.length > 0}
          fallback={
            <p class="p-6 text-center text-xs text-stone-500">
              No se emparejó automáticamente ninguna empleada. Usa la asignación manual superior si
              corresponde.
            </p>
          }
        >
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="w-10 px-4 py-2.5">Enviar</th>
                <th class="px-3 py-2.5">Empleada</th>
                <th class="px-3 py-2.5">Correo</th>
                <th class="px-3 py-2.5">Páginas</th>
                <th class="px-4 py-2.5">Extracto detectado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.preview.matches}>
                {(match) => (
                  <DocumentMatchRow
                    match={match}
                    onToggle={(workerIndex) => props.onToggleWorker(workerIndex)}
                  />
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
    </div>
  );
}
