import type { SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDateEs, formatEur } from "./invoiceFormatting";

export interface InvoiceBbvaMatchSectionProps {
  invoice: SupplierInvoice;
  savingDisabled: boolean;
  onLinkBbva: (invoiceId: string, bbvaId: string | null) => void;
}

export function InvoiceBbvaMatchSection(props: InvoiceBbvaMatchSectionProps) {
  return (
    <div class="rounded-lg border border-stone-200 bg-white p-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold text-stone-800">Vinculación con gasto BBVA</span>
        <Show when={props.invoice.linkedBbvaIds.length > 0}>
          <button
            type="button"
            disabled={props.savingDisabled}
            onClick={() => props.onLinkBbva(props.invoice.id, null)}
            class="cursor-pointer text-[11px] font-semibold text-rose-600 hover:underline"
          >
            Desvincular todo
          </button>
        </Show>
      </div>

      <Show
        when={props.invoice.linkedBbvaIds.length === 0}
        fallback={
          <p class="mt-1 text-[11px] font-medium text-emerald-700">
            ✓ Vinculada a{" "}
            {props.invoice.linkedBbvaIds.length === 1
              ? "1 movimiento BBVA"
              : `${props.invoice.linkedBbvaIds.length} movimientos BBVA`}
            . Puedes gestionar cruces 1:N o N:1 en la pestaña Conciliación.
          </p>
        }
      >
        <Show
          when={props.invoice.suggestedBbvaMatches.length > 0}
          fallback={
            <p class="mt-1 text-[11px] text-stone-400">
              Sin coincidencias automáticas en BBVA (±18 días). Ajusta importe/fecha y guarda.
            </p>
          }
        >
          <div class="mt-1.5 space-y-1">
            <For each={props.invoice.suggestedBbvaMatches}>
              {(match) => (
                <div class="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-2 py-1.5 text-[11px]">
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium text-stone-800">{match.description}</p>
                    <p class="text-[10px] text-stone-500">
                      {formatDateEs(match.date)} · {formatEur(Math.abs(match.amount))} ·{" "}
                      {match.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={props.savingDisabled}
                    onClick={() => props.onLinkBbva(props.invoice.id, match.bbvaId)}
                    class="shrink-0 cursor-pointer rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700"
                  >
                    Vincular
                  </button>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
