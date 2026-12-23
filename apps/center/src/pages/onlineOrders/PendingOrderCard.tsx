import type { DesktopPendingProductOrder } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatCurrencyEur, formatLongSpanishDate, getMadridDateTimeParts } from "../cashDateUtils";

function formatOrderClientName(order: DesktopPendingProductOrder): string {
  if (!order.client) return "Cliente desconocido";
  const full = `${order.client.name} ${order.client.surname}`.trim();
  return full || order.client.email || "Cliente sin nombre";
}

function formatOrderDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

interface OrderShippingDestinationProps {
  sendTo: DesktopPendingProductOrder["sendTo"];
}

function OrderShippingDestination(props: OrderShippingDestinationProps) {
  return (
    <div class="px-4 py-3">
      <div class="flex flex-wrap items-center gap-1.5">
        <Show when={props.sendTo?.isGift}>
          <span class="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-rose-700 uppercase">
            Es un regalo
          </span>
        </Show>
        <h2 class="text-[11px] font-semibold tracking-wider text-stone-400 uppercase">Enviar a</h2>
      </div>

      <Show
        when={props.sendTo}
        fallback={
          <p class="mt-1 text-xs text-stone-400 italic">Sin dirección de envío registrada</p>
        }
      >
        {(sendTo) => (
          <div class="mt-1 space-y-0.5 text-xs text-stone-700">
            <Show when={sendTo().name}>
              {(name) => <p class="font-semibold text-stone-900">{name()}</p>}
            </Show>
            <Show when={sendTo().address}>{(address) => <p>{address()}</p>}</Show>
            <Show when={sendTo().cap || sendTo().city}>
              <p>
                {sendTo().cap} {sendTo().city}
              </p>
            </Show>
            <Show when={sendTo().tel}>
              {(tel) => (
                <p class="pt-0.5 text-stone-500">
                  TEL: <span class="font-medium text-stone-700">{tel()}</span>
                </p>
              )}
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}

export interface PendingOrderCardProps {
  order: DesktopPendingProductOrder;
  onMarkSent: (order: DesktopPendingProductOrder) => void;
}

export function PendingOrderCard(props: PendingOrderCardProps) {
  return (
    <article class="flex flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs transition hover:border-stone-300">
      <div>
        {/* Buyer & date header */}
        <div class="flex items-start justify-between gap-3 border-b border-stone-100 bg-stone-50/70 px-4 py-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#111111] px-1.5 text-[11px] font-semibold text-white">
                {props.order.pendingProductCount}
              </span>
              <Show
                when={props.order.client}
                fallback={
                  <span class="truncate text-sm font-semibold text-stone-900">
                    Cliente desconocido
                  </span>
                }
              >
                {(client) => (
                  <A
                    href={`/clientes/${client().id}`}
                    class="truncate text-sm font-semibold text-stone-900 capitalize underline-offset-2 hover:text-[#36671b] hover:underline"
                  >
                    {formatOrderClientName(props.order)}
                  </A>
                )}
              </Show>
            </div>
            <Show when={props.order.client?.email}>
              {(email) => <p class="mt-0.5 truncate text-xs text-stone-500">{email()}</p>}
            </Show>
          </div>

          <div class="shrink-0 text-right">
            <p class="text-xs font-medium text-stone-600">
              {formatOrderDate(props.order.timestamp)}
            </p>
            <Show when={props.order.amountEur > 0}>
              <p class="mt-0.5 text-[11px] text-stone-400">
                {formatCurrencyEur(props.order.amountEur)}
              </p>
            </Show>
          </div>
        </div>

        {/* Products list */}
        <div class="border-b border-stone-100 px-4 py-3">
          <h2 class="text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
            Productos
          </h2>
          <ul class="mt-1.5 space-y-1">
            <For each={props.order.products}>
              {(product) => (
                <li class="flex items-baseline gap-1.5 text-sm text-stone-800">
                  <span class="font-semibold text-[#36671b]">{product.count} ×</span>
                  <span class="font-medium">{product.title}</span>
                  <Show when={product.productQuantity}>
                    {(qty) => <span class="text-xs text-stone-500">{qty()}</span>}
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </div>

        {/* Shipping destination */}
        <OrderShippingDestination sendTo={props.order.sendTo} />
      </div>

      {/* Action footer */}
      <div class="border-t border-stone-100 bg-stone-50/40 px-4 py-2.5">
        <button
          type="button"
          onClick={() => props.onMarkSent(props.order)}
          class="w-full cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322]"
        >
          Enviar los productos
        </button>
      </div>
    </article>
  );
}
