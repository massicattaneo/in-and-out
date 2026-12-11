import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopPendingProductOrder } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { ConfirmActionDialog } from "./ClientActionDialogs";
import { formatCurrencyEur, formatLongSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

export interface OnlineOrdersPageProps {
  desktopClient: DesktopApiClient;
  /** Invoked whenever the pending orders list is refreshed so the header badge stays in sync. */
  onPendingCountChange?: (count: number) => void;
}

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatClientFullName(order: DesktopPendingProductOrder): string {
  if (!order.client) return "Cliente desconocido";
  const full = `${order.client.name} ${order.client.surname}`.trim();
  return full || order.client.email || "Cliente sin nombre";
}

function formatOrderDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

/** Pending online product shipments page (`/pedidos`). */
export function OnlineOrdersPage(props: OnlineOrdersPageProps) {
  const [orders, setOrders] = createSignal<DesktopPendingProductOrder[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [searchQuery, setSearchQuery] = createSignal("");

  const [confirmOrder, setConfirmOrder] = createSignal<DesktopPendingProductOrder | null>(null);
  const [sendingOrder, setSendingOrder] = createSignal(false);
  const [sendError, setSendError] = createSignal<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await props.desktopClient.orders.pendingProducts.query();
      setOrders(list);
      props.onPendingCountChange?.(list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los envíos pendientes.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadOrders();
  });

  const filteredOrders = createMemo(() => {
    const q = normalizeSearch(searchQuery());
    const list = orders();
    if (!q) return list;
    return list.filter((order) => {
      const haystack = normalizeSearch(
        [
          order.client?.name ?? "",
          order.client?.surname ?? "",
          order.client?.email ?? "",
          order.sendTo?.name ?? "",
          order.sendTo?.address ?? "",
          order.sendTo?.city ?? "",
          order.sendTo?.cap ?? "",
          order.sendTo?.tel ?? "",
          ...order.products.map((p) => `${p.title} ${p.productQuantity}`),
        ].join(" "),
      );
      return haystack.includes(q);
    });
  });

  const totalPendingProducts = createMemo(() =>
    orders().reduce((sum, order) => sum + order.pendingProductCount, 0),
  );

  const handleConfirmSend = async () => {
    const target = confirmOrder();
    if (!target) return;
    setSendingOrder(true);
    setSendError(null);
    try {
      await props.desktopClient.orders.markProductsSent.mutate({ orderId: target.orderId });
      setConfirmOrder(null);
      await loadOrders();
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "No se pudieron marcar los productos como enviados.",
      );
    } finally {
      setSendingOrder(false);
    }
  };

  return (
    <section
      aria-label="Pedidos online"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5"
    >
      {/* Top toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-4 py-3 shadow-xs">
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="text-sm font-semibold tracking-tight text-stone-900">Envíos pendientes</h1>
          <span class="rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-semibold text-[#36671b]">
            {orders().length} {orders().length === 1 ? "pedido" : "pedidos"}
          </span>
          <Show when={totalPendingProducts() > 0}>
            <span class="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
              {totalPendingProducts()} {totalPendingProducts() === 1 ? "producto" : "productos"}
            </span>
          </Show>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
            >
              <path
                fill-rule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                clip-rule="evenodd"
              />
            </svg>
            <input
              type="search"
              aria-label="Buscar envíos pendientes"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Buscar cliente, producto o destino..."
              class="w-64 rounded-lg border border-stone-300 bg-stone-50/70 py-1.5 pr-3 pl-8 text-xs text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={loading()}
            onClick={() => void loadOrders()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading() ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {/* Error banner */}
      <Show when={error()}>
        {(err) => (
          <div
            role="alert"
            class="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800"
          >
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => void loadOrders()}
              class="shrink-0 cursor-pointer rounded-lg bg-rose-900 px-3 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      {/* Main content */}
      <div class="min-h-0 flex-1 overflow-y-auto">
        <Show
          when={!loading()}
          fallback={
            <div class="flex h-48 items-center justify-center rounded-xl border border-stone-200/80 bg-white text-sm text-stone-500">
              Cargando envíos pendientes...
            </div>
          }
        >
          <Show
            when={filteredOrders().length > 0}
            fallback={
              <div class="flex h-48 flex-col items-center justify-center gap-1 rounded-xl border border-stone-200/80 bg-white p-6 text-center">
                <p class="text-sm font-semibold text-stone-700">
                  {orders().length === 0
                    ? "Ningún envío pendiente"
                    : "No hay pedidos que coincidan con la búsqueda"}
                </p>
                <p class="text-xs text-stone-500">
                  {orders().length === 0
                    ? "Todos los productos comprados online ya han sido enviados."
                    : "Prueba con otro nombre, producto o ciudad."}
                </p>
              </div>
            }
          >
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              <For each={filteredOrders()}>
                {(order) => (
                  <article class="flex flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs transition hover:border-stone-300">
                    <div>
                      {/* Buyer & date header */}
                      <div class="flex items-start justify-between gap-3 border-b border-stone-100 bg-stone-50/70 px-4 py-3">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#111111] px-1.5 text-[11px] font-semibold text-white">
                              {order.pendingProductCount}
                            </span>
                            <Show
                              when={order.client}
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
                                  {formatClientFullName(order)}
                                </A>
                              )}
                            </Show>
                          </div>
                          <Show when={order.client?.email}>
                            {(email) => (
                              <p class="mt-0.5 truncate text-xs text-stone-500">{email()}</p>
                            )}
                          </Show>
                        </div>

                        <div class="shrink-0 text-right">
                          <p class="text-xs font-medium text-stone-600">
                            {formatOrderDate(order.timestamp)}
                          </p>
                          <Show when={order.amountEur > 0}>
                            <p class="mt-0.5 text-[11px] text-stone-400">
                              {formatCurrencyEur(order.amountEur)}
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
                          <For each={order.products}>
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
                      <div class="px-4 py-3">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <Show when={order.sendTo?.isGift}>
                            <span class="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-rose-700 uppercase">
                              Es un regalo
                            </span>
                          </Show>
                          <h2 class="text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
                            Enviar a
                          </h2>
                        </div>

                        <Show
                          when={order.sendTo}
                          fallback={
                            <p class="mt-1 text-xs text-stone-400 italic">
                              Sin dirección de envío registrada
                            </p>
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
                    </div>

                    {/* Action footer */}
                    <div class="border-t border-stone-100 bg-stone-50/40 px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSendError(null);
                          setConfirmOrder(order);
                        }}
                        class="w-full cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322]"
                      >
                        Enviar los productos
                      </button>
                    </div>
                  </article>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>

      {/* Confirm shipment dialog */}
      <ConfirmActionDialog
        open={confirmOrder() !== null}
        title="¿Usar compra online?"
        message="¿Has enviado los productos del pedido?"
        confirmLabel="Sí, enviados"
        busy={sendingOrder()}
        error={sendError()}
        onClose={() => {
          if (!sendingOrder()) {
            setConfirmOrder(null);
            setSendError(null);
          }
        }}
        onConfirm={() => void handleConfirmSend()}
      />
    </section>
  );
}
