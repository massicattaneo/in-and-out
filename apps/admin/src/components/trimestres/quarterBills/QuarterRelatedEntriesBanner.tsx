import { Show } from "solid-js";
import type { QuarterBillsBusyAction } from "./createQuarterBillsState";

export interface QuarterRelatedEntriesBannerProps {
  relatedToUpdateCount: number;
  canEmit: boolean;
  busyAction: QuarterBillsBusyAction;
  onGenerateRelated: () => void;
}

export function QuarterRelatedEntriesBanner(props: QuarterRelatedEntriesBannerProps) {
  return (
    <div class="rounded-xl border border-amber-300 bg-amber-50 p-3.5">
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-semibold text-amber-900">Relacionadas con facturas emitidas</p>
        <span class="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
          {props.relatedToUpdateCount}
        </span>
      </div>
      <p class="mt-1 text-xs text-amber-800">
        Hay movimientos del mismo cliente y día que una factura ya emitida. Asócialos antes de
        revisar o emitir el resto del trimestre.
      </p>
      <Show
        when={props.canEmit}
        fallback={
          <p class="mt-2 text-[11px] font-medium text-amber-900">
            Selecciona un único trimestre para generar las relacionadas.
          </p>
        }
      >
        <button
          type="button"
          disabled={props.busyAction !== null}
          onClick={() => props.onGenerateRelated()}
          class="mt-3 w-full cursor-pointer rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.busyAction === "related"
            ? "Asociando relacionadas..."
            : `Generar relacionadas (${props.relatedToUpdateCount})`}
        </button>
      </Show>
    </div>
  );
}
