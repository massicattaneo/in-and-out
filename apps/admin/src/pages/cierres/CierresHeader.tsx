import type { CenterClosureType } from "./closureFormatting";

export interface CierresHeaderProps {
  onOpenCreate: (type: CenterClosureType) => void;
}

export function CierresHeader(props: CierresHeaderProps) {
  return (
    <div class="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
      <div>
        <h1 class="text-lg font-semibold tracking-tight text-stone-900">Festividades y Cierres</h1>
        <p class="mt-0.5 text-xs text-stone-500">
          Calendario de festivos y cierres de centros. Las festividades se excluyen automáticamente
          del cómputo de vacaciones y bloquean las citas online.
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => props.onOpenCreate("bankHoliday")}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold tracking-wide text-white shadow-xs transition hover:bg-[#499322]"
        >
          + Festividad
        </button>
        <button
          type="button"
          onClick={() => props.onOpenCreate("closure")}
          class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold tracking-wide text-stone-800 shadow-xs transition hover:bg-stone-50"
        >
          + Cierre
        </button>
      </div>
    </div>
  );
}
