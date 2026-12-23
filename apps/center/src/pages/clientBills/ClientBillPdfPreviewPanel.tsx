import { Show } from "solid-js";

export interface ClientBillPdfPreviewPanelProps {
  billNumber: string | null | undefined;
  previewUrl: string | null;
}

export function ClientBillPdfPreviewPanel(props: ClientBillPdfPreviewPanelProps) {
  return (
    <div class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-4 xl:col-span-5">
      <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
        <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
          Vista previa PDF
        </span>
        <Show when={props.billNumber}>
          <span class="text-[11px] font-medium text-stone-500">factura-{props.billNumber}.pdf</span>
        </Show>
      </div>

      <div class="min-h-0 flex-1 bg-stone-100 p-3">
        <Show
          when={props.previewUrl}
          fallback={
            <div class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white/70 p-6 text-center text-xs text-stone-500">
              <p class="font-medium text-stone-700">Sin vista previa disponible</p>
              <p class="mt-1 max-w-xs">
                Completa los datos fiscales y pulsa «Guardar / Vista previa» para generar el PDF de
                la factura.
              </p>
            </div>
          }
        >
          {(src) => (
            <iframe
              title={`Vista previa factura ${props.billNumber ?? ""}`}
              src={src()}
              class="h-full min-h-[360px] w-full rounded-lg border border-stone-200 bg-white"
            />
          )}
        </Show>
      </div>
    </div>
  );
}
