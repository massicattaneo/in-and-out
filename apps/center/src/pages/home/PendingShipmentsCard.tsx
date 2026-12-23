import type { DesktopPendingProductOrder } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";
import {
  formatCurrencyEur,
  formatShortSpanishDate,
  getMadridDateTimeParts,
} from "../cashDateUtils";

export interface PendingShipmentsCardProps {
  orders: DesktopPendingProductOrder[];
  loading: boolean;
  error: string | null;
}

function formatClientFullName(order: DesktopPendingProductOrder): string {
  if (!order.client) return "Cliente desconocido";
  const full = `${order.client.name} ${order.client.surname}`.trim();
  return full || order.client.email || "Cliente sin nombre";
}

function formatOrderDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatShortSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function PendingOrderCard(props: { order: DesktopPendingProductOrder }) {
  return (
    <article class="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3.5 transition hover:border-stone-300/80">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <Show
            when={props.order.client}
            fallback={
              <span class="text-sm font-semibold text-stone-900">
                {formatClientFullName(props.order)}
              </span>
            }
          >
            {(client) => (
              <A
                href={`/clientes/${encodeURIComponent(client().id)}`}
                class="text-sm font-semibold text-stone-900 hover:text-[#36671b] hover:underline"
              >
                {formatClientFullName(props.order)}
              </A>
            )}
          </Show>
          <p class="mt-0.5 text-xs text-stone-500">{formatOrderDate(props.order.timestamp)}</p>
        </div>

        <span class="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-stone-900 tabular-nums shadow-2xs ring-1 ring-stone-200/80">
          {formatCurrencyEur(props.order.amountEur)}
        </span>
      </div>

      <ul class="mt-2.5 space-y-1">
        <For each={props.order.products}>
          {(product) => (
            <li class="flex items-baseline gap-1.5 text-xs text-stone-800">
              <span class="rounded bg-[#f2f9ee] px-1.5 py-0.5 text-[11px] font-bold text-[#36671b] tabular-nums">
                {product.count}×
              </span>
              <span class="font-medium">{product.title}</span>
              <Show when={product.productQuantity}>
                <span class="text-stone-500">({product.productQuantity})</span>
              </Show>
            </li>
          )}
        </For>
      </ul>

      <Show when={props.order.sendTo}>
        {(sendTo) => (
          <div class="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-stone-200/70 pt-2 text-[11px] text-stone-600">
            <span class="font-semibold text-stone-700 uppercase">Enviar a:</span>
            <span>
              {[
                sendTo().name,
                sendTo().address,
                [sendTo().cap, sendTo().city].filter(Boolean).join(" "),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <Show when={sendTo().tel}>
              <span class="text-stone-500">· Tel. {sendTo().tel}</span>
            </Show>
          </div>
        )}
      </Show>
    </article>
  );
}

export function PendingShipmentsCard(props: PendingShipmentsCardProps) {
  const totalPendingProducts = createMemo(() =>
    props.orders.reduce((sum, order) => sum + order.pendingProductCount, 0),
  );

  return (
    <section
      aria-label="Envíos pendientes"
      class="flex flex-col rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-7"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-sm font-semibold text-stone-900">Envíos pendientes</h2>
          <Show when={!props.loading}>
            <span
              class={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                props.orders.length > 0 ? "bg-rose-50 text-rose-700" : "bg-[#f2f9ee] text-[#36671b]"
              }`}
            >
              {props.orders.length} {props.orders.length === 1 ? "pedido" : "pedidos"}
            </span>
            <Show when={totalPendingProducts() > 0}>
              <span class="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                {totalPendingProducts()} {totalPendingProducts() === 1 ? "producto" : "productos"}
              </span>
            </Show>
          </Show>
        </div>

        <A
          href="/pedidos"
          class="text-xs font-semibold text-[#36671b] transition hover:text-[#284f13] hover:underline"
        >
          Gestionar en Pedidos →
        </A>
      </div>

      <div class="p-4">
        <Show when={props.error}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>

        <Show
          when={!props.loading}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">Cargando envíos pendientes...</p>
          }
        >
          <Show
            when={props.orders.length > 0}
            fallback={
              <Show when={!props.error}>
                <div class="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-4 py-8 text-center">
                  <span class="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f9ee] text-sm font-bold text-[#36671b]">
                    ✓
                  </span>
                  <p class="text-sm font-medium text-stone-800">No hay envíos pendientes</p>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Todos los pedidos online de productos han sido enviados.
                  </p>
                </div>
              </Show>
            }
          >
            <div class="space-y-3">
              <For each={props.orders}>{(order) => <PendingOrderCard order={order} />}</For>
            </div>
          </Show>
        </Show>
      </div>
    </section>
  );
}
