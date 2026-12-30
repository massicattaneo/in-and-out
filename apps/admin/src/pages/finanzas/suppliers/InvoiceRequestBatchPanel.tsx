import type {
  AdminSendInvoiceRequestsBatchResponse,
  MissingInvoiceSupplierGroup,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatRequestBadgeLabel } from "./supplierPresentation";

export interface InvoiceRequestBatchPanelProps {
  readyGroups: readonly MissingInvoiceSupplierGroup[];
  excludedKeys: readonly string[];
  replyToEmail: string;
  sending: boolean;
  result: AdminSendInvoiceRequestsBatchResponse | null;
  onToggleExclude: (supplierKey: string) => void;
  onConfirmSend: () => void;
  onBack: () => void;
}

export function InvoiceRequestBatchPanel(props: InvoiceRequestBatchPanelProps) {
  const included = () =>
    props.readyGroups.filter((g) => !props.excludedKeys.includes(g.supplierKey));

  return (
    <div class="flex flex-1 flex-col space-y-3 overflow-y-auto p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-stone-950">Envío en bloque por email</h3>
          <p class="text-xs text-stone-500">
            Se enviará un correo agrupado a cada proveedor seleccionado desde{" "}
            <strong class="text-stone-700">{props.replyToEmail}</strong> (respuestas a esa misma
            dirección) con los datos fiscales de HIDIME BELLEZA S.L.
          </p>
        </div>
        <button
          type="button"
          onClick={() => props.onBack()}
          class="cursor-pointer rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100"
        >
          Volver a individual
        </button>
      </div>

      <div class="space-y-1.5">
        <For each={props.readyGroups}>
          {(group) => {
            const checked = () => !props.excludedKeys.includes(group.supplierKey);
            const badge = () =>
              formatRequestBadgeLabel({
                requestCount: group.requestCount,
                lastRequestedAt: group.lastRequestedAt,
              });
            return (
              <label class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs hover:bg-stone-50">
                <div class="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked()}
                    onChange={() => props.onToggleExclude(group.supplierKey)}
                    class="h-4 w-4 rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
                  />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="truncate font-bold text-stone-900">{group.supplierName}</span>
                      <Show when={badge()}>
                        {(label) => (
                          <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            {label()} (se enviará recordatorio)
                          </span>
                        )}
                      </Show>
                    </div>
                    <p class="truncate text-[11px] text-stone-500">
                      {group.billingEmail} · {group.bbvaItems.length}{" "}
                      {group.bbvaItems.length === 1 ? "pago" : "pagos"}
                    </p>
                  </div>
                </div>
                <span class="shrink-0 font-bold text-stone-900 tabular-nums">
                  {formatEuro(group.totalMissingEur)}
                </span>
              </label>
            );
          }}
        </For>
      </div>

      <Show when={props.result}>
        {(res) => (
          <div class="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
            <p class="font-bold text-stone-900">
              Resultado: {res().sentCount} enviados · {res().failedCount} fallidos
            </p>
            <ul class="mt-1.5 space-y-1">
              <For each={res().results}>
                {(row) => (
                  <li class="flex items-center justify-between gap-2 text-[11px]">
                    <span class="truncate text-stone-700">
                      {row.supplierName} ({row.recipientEmail})
                    </span>
                    <span class={row.ok ? "font-semibold text-emerald-700" : "font-semibold text-rose-700"}>
                      {row.ok ? "Enviado ✓" : row.error || "Error"}
                    </span>
                  </li>
                )}
              </For>
            </ul>
          </div>
        )}
      </Show>

      <div class="mt-auto flex justify-end gap-2 border-t border-stone-200 pt-3">
        <button
          type="button"
          disabled={props.sending || included().length === 0}
          onClick={() => props.onConfirmSend()}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.sending
            ? "Enviando correos..."
            : `Confirmar y enviar (${included().length})`}
        </button>
      </div>
    </div>
  );
}
