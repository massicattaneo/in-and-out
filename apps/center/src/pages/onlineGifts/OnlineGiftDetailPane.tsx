import type { DesktopPendingOnlineGift } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";
import {
  buildGiftPdfDownloadUrl,
  buildGiftPdfPreviewUrl,
  formatGiftBuyerName,
  formatGiftPurchaseDate,
} from "./onlineGiftFormatters";

export interface OnlineGiftDetailPaneProps {
  gift: DesktopPendingOnlineGift | null;
  apiBaseUrl: string;
  lockedExpired: boolean;
  onMarkUsed: (gift: DesktopPendingOnlineGift) => void;
  onConvertToBonus: (gift: DesktopPendingOnlineGift) => void;
  onRequestReactivate: (giftId: string) => void;
}

export function OnlineGiftDetailPane(props: OnlineGiftDetailPaneProps) {
  return (
    <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
      <Show
        when={props.gift}
        fallback={
          <div class="flex h-full flex-col items-center justify-center p-8 text-center">
            <p class="text-sm font-semibold text-stone-700">Selecciona un regalo de la lista</p>
            <p class="mt-1 text-xs text-stone-500">
              Aquí podrás ver el contenido, previsualizar el PDF, descargarlo o convertirlo en bono
              para un cliente.
            </p>
          </div>
        }
      >
        {(gift) => (
          <div class="flex h-full min-h-0 flex-col">
            {/* Gift summary & actions bar */}
            <div class="border-b border-stone-200/80 bg-stone-50/70 px-4 py-3">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-base font-semibold text-stone-900">
                    Regalo para {gift().recipientName || "Sin nombre"}
                  </h2>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Comprado el {formatGiftPurchaseDate(gift().timestamp)}
                    <Show when={gift().buyer}>
                      {(buyer) => (
                        <>
                          {" "}
                          por{" "}
                          <A
                            href={`/clientes/${buyer().id}`}
                            class="font-medium text-[#36671b] underline-offset-2 hover:underline"
                          >
                            {formatGiftBuyerName(gift())}
                          </A>
                        </>
                      )}
                    </Show>
                  </p>
                </div>

                {/* Action buttons or expired lock */}
                <Show
                  when={!props.lockedExpired}
                  fallback={
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        Regalo caducado (&gt; 1 año)
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onRequestReactivate(gift().giftId)}
                        class="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                      >
                        Reactivar regalo
                      </button>
                    </div>
                  }
                >
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => props.onMarkUsed(gift())}
                      class="cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-1.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322]"
                    >
                      Usar
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onConvertToBonus(gift())}
                      class="cursor-pointer rounded-lg bg-[#111111] px-3.5 py-1.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-stone-800"
                    >
                      Convertir en bono
                    </button>
                    <a
                      href={buildGiftPdfDownloadUrl(props.apiBaseUrl, gift())}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex cursor-pointer items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold tracking-wider text-stone-800 uppercase transition hover:bg-stone-100"
                    >
                      Descargar PDF
                    </a>
                  </div>
                </Show>
              </div>

              {/* Included items & credit pills */}
              <div class="mt-2.5 flex flex-wrap gap-1.5">
                <For each={gift().items}>
                  {(item) => (
                    <span class="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-stone-800">
                      <strong class="text-[#36671b]">{item.count} ×</strong>{" "}
                      {item.type ? `${item.type}: ` : ""}
                      {item.title}
                    </span>
                  )}
                </For>
                <Show when={gift().creditAmountEur > 0}>
                  <span class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-2.5 py-1 text-xs font-semibold text-[#36671b]">
                    Crédito: {formatCurrencyEur(gift().creditAmountEur)}
                  </span>
                </Show>
              </div>
            </div>

            {/* Embedded PDF Preview */}
            <div class="min-h-0 flex-1 bg-stone-100 p-3">
              <iframe
                title={`Vista previa del regalo para ${gift().recipientName}`}
                src={buildGiftPdfPreviewUrl(props.apiBaseUrl, gift())}
                class="h-full w-full rounded-lg border border-stone-200 bg-white"
              />
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
