import { Show } from "solid-js";
import type { QuarterBillsBusyAction } from "./createQuarterBillsState";

export interface QuarterBillEmissionActionsProps {
  toEmitCount: number;
  emittedBillsCount: number;
  canEmit: boolean;
  busyAction: QuarterBillsBusyAction;
  confirmEmitOpen: boolean;
  onOpenConfirmEmit: () => void;
  onCloseConfirmEmit: () => void;
  onConfirmEmit: () => void;
  onDownloadPdf: () => void;
}

export function QuarterBillEmissionActions(props: QuarterBillEmissionActionsProps) {
  return (
    <>
      <Show
        when={props.toEmitCount > 0}
        fallback={
          <Show when={props.emittedBillsCount > 0}>
            <div class="rounded-xl border border-stone-200 bg-white p-3">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium text-stone-700">Total facturas emitidas</span>
                <span class="font-bold text-stone-900">{props.emittedBillsCount}</span>
              </div>
              <button
                type="button"
                disabled={props.busyAction !== null}
                onClick={() => props.onDownloadPdf()}
                class="mt-2.5 w-full cursor-pointer rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {props.busyAction === "pdf"
                  ? "Preparando PDF de facturas..."
                  : "Descargar facturas (PDF)"}
              </button>
            </div>
          </Show>
        }
      >
        <div class="rounded-xl border border-stone-200 bg-white p-3">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-stone-700">Facturas pendientes de emitir</span>
            <span class="font-bold text-stone-900">{props.toEmitCount}</span>
          </div>
          <Show
            when={props.canEmit}
            fallback={
              <p class="mt-2 text-[11px] text-stone-500">
                Selecciona un único trimestre para habilitar la emisión de facturas.
              </p>
            }
          >
            <button
              type="button"
              disabled={props.busyAction !== null}
              onClick={() => props.onOpenConfirmEmit()}
              class="mt-2.5 w-full cursor-pointer rounded-xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {props.busyAction === "emit" ? "Generando facturas..." : "Generar facturas"}
            </button>
          </Show>
        </div>
      </Show>

      <Show when={props.confirmEmitOpen}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar generación de facturas"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 class="text-base font-semibold text-stone-900">Generación de facturas</h3>
            <p class="mt-2 text-xs leading-relaxed text-stone-600">
              El proceso asignará números de factura correlativos a{" "}
              <strong>{props.toEmitCount}</strong> movimientos y puede tardar varios segundos. Debe
              ejecutarse <strong>SOLO una vez que el trimestre haya terminado</strong>. ¿Deseas
              continuar?
            </p>
            <div class="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={props.busyAction !== null}
                onClick={() => props.onCloseConfirmEmit()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={props.busyAction !== null}
                onClick={() => props.onConfirmEmit()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
              >
                {props.busyAction === "emit" ? "Generando..." : "Sí, generar facturas"}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </>
  );
}
