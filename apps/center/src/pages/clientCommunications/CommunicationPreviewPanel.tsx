import { Show } from "solid-js";

export interface CommunicationPreviewPanelProps {
  isViewingHistory: boolean;
  previewSubject: string;
  previewHtml: string;
  previewLoading: boolean;
  previewError: string | null;
}

/** Right column displaying a sandboxed HTML preview of either a sent email or the current draft. */
export function CommunicationPreviewPanel(props: CommunicationPreviewPanelProps) {
  return (
    <div class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-4 xl:col-span-5">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200 px-3 py-2">
        <div class="min-w-0">
          <div class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
            <Show when={props.isViewingHistory} fallback="Vista previa del borrador">
              Correo enviado
            </Show>
          </div>
          <Show when={props.previewSubject}>
            <div class="truncate text-[11px] text-stone-500">
              Asunto: <strong class="font-medium text-stone-800">{props.previewSubject}</strong>
            </div>
          </Show>
        </div>
        <Show when={props.previewLoading}>
          <span class="shrink-0 text-[11px] text-stone-400">Actualizando...</span>
        </Show>
      </div>

      <div class="min-h-0 flex-1 bg-stone-100 p-3">
        <Show when={props.previewError}>
          {(err) => (
            <div class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {err()}
            </div>
          )}
        </Show>

        <Show
          when={props.previewHtml}
          fallback={
            <div class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white/70 p-6 text-center text-xs text-stone-500">
              <p class="font-medium text-stone-700">Sin vista previa disponible</p>
              <p class="mt-1 max-w-xs">
                Selecciona una plantilla, completa el asunto y el mensaje, o elige una comunicación
                del historial.
              </p>
            </div>
          }
        >
          {(html) => (
            <iframe
              title="Vista previa del correo"
              srcdoc={html()}
              sandbox=""
              class="h-full min-h-[360px] w-full rounded-lg border border-stone-200 bg-white"
            />
          )}
        </Show>
      </div>
    </div>
  );
}
