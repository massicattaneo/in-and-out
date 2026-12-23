import { For, Show } from "solid-js";
import type { VatLineDraft } from "./invoiceFormatting";

export interface InvoiceVatLinesEditorProps {
  lines: VatLineDraft[];
  onAddLine: () => void;
  onChangeRate: (index: number, rate: number) => void;
  onChangeBase: (index: number, baseEur: string) => void;
  onChangeVat: (index: number, vatEur: string) => void;
  onRemoveLine: (index: number) => void;
}

export function InvoiceVatLinesEditor(props: InvoiceVatLinesEditorProps) {
  return (
    <div class="rounded-lg border border-stone-200 bg-white p-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold text-stone-800">Desglose IVA (varios tipos)</span>
        <button
          type="button"
          onClick={() => props.onAddLine()}
          class="cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-semibold text-stone-700 hover:bg-stone-100"
        >
          + Añadir tipo IVA
        </button>
      </div>

      <Show
        when={props.lines.length > 0}
        fallback={
          <p class="mt-1 text-[10px] text-stone-400">
            Usa "+ Añadir tipo IVA" si la factura combina distintos tipos (ej. 21% + 10% + 0%).
          </p>
        }
      >
        <div class="mt-2 space-y-1.5">
          <For each={props.lines}>
            {(line, idx) => (
              <div class="grid grid-cols-12 items-center gap-1.5 text-xs">
                <select
                  aria-label={`Tipo IVA línea ${idx() + 1}`}
                  value={line.rate}
                  onChange={(e) => props.onChangeRate(idx(), Number(e.currentTarget.value))}
                  class="col-span-3 rounded-md border border-stone-200 bg-white px-1.5 py-1 text-[11px] font-semibold"
                >
                  <option value={21}>21%</option>
                  <option value={10}>10%</option>
                  <option value={4}>4%</option>
                  <option value={0}>0% (Exento)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  aria-label={`Base línea ${idx() + 1}`}
                  placeholder="Base €"
                  value={line.baseEur}
                  onInput={(e) => props.onChangeBase(idx(), e.currentTarget.value)}
                  class="col-span-4 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px]"
                />
                <input
                  type="number"
                  step="0.01"
                  aria-label={`Cuota IVA línea ${idx() + 1}`}
                  placeholder="IVA €"
                  value={line.vatEur}
                  onInput={(e) => props.onChangeVat(idx(), e.currentTarget.value)}
                  class="col-span-4 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  aria-label={`Eliminar línea ${idx() + 1}`}
                  onClick={() => props.onRemoveLine(idx())}
                  class="col-span-1 cursor-pointer rounded-md py-1 text-center text-xs font-bold text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  ×
                </button>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
