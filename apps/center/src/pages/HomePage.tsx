import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  MAX_DRAWER_CASH_EUR,
  type DesktopCashCenterSummary,
  type DesktopCashDayResponse,
  type DesktopCenter,
  type DesktopPendingProductOrder,
  type DesktopUser,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import {
  formatCurrencyEur,
  formatDateStr,
  formatLongSpanishDate,
  formatShortSpanishDate,
  getDateStrWeekday,
  getMadridDateTimeParts,
  getTodayMadridDateStr,
  parseDateStrParts,
} from "./cashDateUtils";

export interface HomePageProps {
  desktopClient: DesktopApiClient;
  user: DesktopUser | null;
  onPendingCountChange?: (count: number) => void;
}

function getYesterdayDateStr(todayDateStr: string): string {
  const { year, month, day } = parseDateStrParts(todayDateStr);
  return formatDateStr(year, month, day - 1);
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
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

function selectCenterCashSummaries(
  day: DesktopCashDayResponse | null,
  user: DesktopUser | null,
): DesktopCashCenterSummary[] {
  if (!day) return [];
  const physical = day.summaries.filter((summary) => !summary.isOnline);
  if (user?.kind === "center") {
    const own = physical.filter((summary) => summary.centerId === user.id);
    if (own.length > 0) return own;
  }
  return physical;
}

function resolveCenterTodayHours(
  center: DesktopCenter,
  todayDateStr: string,
): { open: boolean; label: string } {
  const activeClosure = center.closures?.find(
    (closure) => todayDateStr >= closure.from && todayDateStr <= closure.to,
  );
  if (activeClosure) {
    return {
      open: false,
      label: activeClosure.description
        ? `Cerrado (${activeClosure.description})`
        : "Cerrado hoy",
    };
  }

  const weekday = getDateStrWeekday(todayDateStr);
  const todayHours = center.weeklyHours.find((entry) => entry.dayOfWeek === weekday);
  if (!todayHours) {
    return { open: false, label: "Cerrado hoy" };
  }
  return {
    open: true,
    label: `Hoy ${todayHours.open}–${todayHours.close}`,
  };
}

function sanitizeTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function HomePage(props: HomePageProps) {
  const todayDateStr = createMemo(() => getTodayMadridDateStr());
  const yesterdayDateStr = createMemo(() => getYesterdayDateStr(todayDateStr()));
  const isWorker = createMemo(() => props.user?.kind === "worker");

  const [pendingOrders, setPendingOrders] = createSignal<DesktopPendingProductOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = createSignal(false);
  const [ordersError, setOrdersError] = createSignal<string | null>(null);

  const [todayCash, setTodayCash] = createSignal<DesktopCashDayResponse | null>(null);
  const [yesterdayCash, setYesterdayCash] = createSignal<DesktopCashDayResponse | null>(null);
  const [loadingCash, setLoadingCash] = createSignal(true);
  const [cashError, setCashError] = createSignal<string | null>(null);

  const [centers, setCenters] = createSignal<DesktopCenter[]>([]);
  const [loadingCenters, setLoadingCenters] = createSignal(true);
  const [centersError, setCentersError] = createSignal<string | null>(null);

  let loadSeq = 0;

  const loadDashboard = async () => {
    if (!props.desktopClient) return;
    const seq = ++loadSeq;
    const worker = isWorker();
    const today = todayDateStr();
    const yesterday = yesterdayDateStr();

    setLoadingCenters(true);
    setCentersError(null);

    if (!worker) {
      setLoadingOrders(true);
      setOrdersError(null);
      setLoadingCash(true);
      setCashError(null);
    } else {
      setPendingOrders([]);
      setTodayCash(null);
      setYesterdayCash(null);
      setLoadingOrders(false);
      setLoadingCash(false);
    }

    const centersPromise = props.desktopClient.centers.list.query();
    const ordersPromise = worker ? null : props.desktopClient.orders.pendingProducts.query();
    const todayCashPromise = worker ? null : props.desktopClient.cash.day.query({ date: today });
    const yesterdayCashPromise = worker
      ? null
      : props.desktopClient.cash.day.query({ date: yesterday });

    const [centersResult, ordersResult, todayCashResult, yesterdayCashResult] =
      await Promise.allSettled([
        centersPromise,
        ordersPromise ?? Promise.resolve(null),
        todayCashPromise ?? Promise.resolve(null),
        yesterdayCashPromise ?? Promise.resolve(null),
      ]);

    if (seq !== loadSeq) return;

    if (centersResult.status === "fulfilled") {
      setCenters(centersResult.value);
    } else {
      setCentersError(
        centersResult.reason instanceof Error
          ? centersResult.reason.message
          : "No se pudieron cargar los centros.",
      );
    }
    setLoadingCenters(false);

    if (!worker) {
      if (ordersResult.status === "fulfilled" && ordersResult.value) {
        setPendingOrders(ordersResult.value);
        props.onPendingCountChange?.(ordersResult.value.length);
      } else if (ordersResult.status === "rejected") {
        setOrdersError(
          ordersResult.reason instanceof Error
            ? ordersResult.reason.message
            : "No se pudieron cargar los envíos pendientes.",
        );
      }
      setLoadingOrders(false);

      const cashErrors: string[] = [];
      if (todayCashResult.status === "fulfilled") {
        setTodayCash(todayCashResult.value);
      } else {
        cashErrors.push(
          todayCashResult.reason instanceof Error
            ? todayCashResult.reason.message
            : "No se pudo cargar la caja de hoy.",
        );
      }
      if (yesterdayCashResult.status === "fulfilled") {
        setYesterdayCash(yesterdayCashResult.value);
      } else {
        cashErrors.push(
          yesterdayCashResult.reason instanceof Error
            ? yesterdayCashResult.reason.message
            : "No se pudo cargar la caja de ayer.",
        );
      }
      setCashError(cashErrors.length > 0 ? cashErrors[0]! : null);
      setLoadingCash(false);
    }
  };

  createEffect(
    on(
      () => [props.desktopClient, props.user?.id, props.user?.kind] as const,
      () => {
        void loadDashboard();
      },
    ),
  );

  const totalPendingProducts = createMemo(() =>
    pendingOrders().reduce((sum, order) => sum + order.pendingProductCount, 0),
  );

  const todayCenterSummaries = createMemo(() =>
    selectCenterCashSummaries(todayCash(), props.user),
  );

  const yesterdayCenterSummaries = createMemo(() =>
    selectCenterCashSummaries(yesterdayCash(), props.user),
  );

  const isRefreshing = createMemo(() => loadingCenters() || loadingOrders() || loadingCash());

  return (
    <section
      aria-label="Inicio"
      class="h-full w-full overflow-y-auto p-4 md:p-5"
    >
      <div class="mx-auto flex max-w-7xl flex-col gap-4">
        {/* Top bar */}
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <h1 class="text-base font-semibold tracking-tight text-stone-900">
              Hola{props.user?.name ? `, ${props.user.name}` : ""}
            </h1>
            <p class="text-xs text-stone-500">
              {capitalizeFirst(formatLongSpanishDate(todayDateStr()))}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Show when={isWorker()}>
              <A
                href="/citas"
                class="rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322]"
              >
                Ver citas
              </A>
              <A
                href="/clientes"
                class="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
              >
                Clientes
              </A>
            </Show>
            <button
              type="button"
              disabled={isRefreshing()}
              onClick={() => void loadDashboard()}
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRefreshing() ? "Actualizando..." : "Actualizar"}
            </button>
          </div>
        </div>

        {/* Main dashboard grid */}
        <div
          class={
            isWorker()
              ? "grid grid-cols-1 gap-4"
              : "grid grid-cols-1 items-start gap-4 lg:grid-cols-12"
          }
        >
          {/* Left column: Pending shipments (non-worker only) */}
          <Show when={!isWorker()}>
            <section
              aria-label="Envíos pendientes"
              class="flex flex-col rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-7"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-sm font-semibold text-stone-900">Envíos pendientes</h2>
                  <Show when={!loadingOrders()}>
                    <span
                      class={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        pendingOrders().length > 0
                          ? "bg-rose-50 text-rose-700"
                          : "bg-[#f2f9ee] text-[#36671b]"
                      }`}
                    >
                      {pendingOrders().length}{" "}
                      {pendingOrders().length === 1 ? "pedido" : "pedidos"}
                    </span>
                    <Show when={totalPendingProducts() > 0}>
                      <span class="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                        {totalPendingProducts()}{" "}
                        {totalPendingProducts() === 1 ? "producto" : "productos"}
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
                <Show when={ordersError()}>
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
                  when={!loadingOrders()}
                  fallback={
                    <p class="py-6 text-center text-xs text-stone-500">
                      Cargando envíos pendientes...
                    </p>
                  }
                >
                  <Show
                    when={pendingOrders().length > 0}
                    fallback={
                      <Show when={!ordersError()}>
                        <div class="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/70 px-4 py-8 text-center">
                          <span class="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#f2f9ee] text-sm font-bold text-[#36671b]">
                            ✓
                          </span>
                          <p class="text-sm font-medium text-stone-800">
                            No hay envíos pendientes
                          </p>
                          <p class="mt-0.5 text-xs text-stone-500">
                            Todos los pedidos online de productos han sido enviados.
                          </p>
                        </div>
                      </Show>
                    }
                  >
                    <div class="space-y-3">
                      <For each={pendingOrders()}>
                        {(order) => (
                          <article class="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3.5 transition hover:border-stone-300/80">
                            <div class="flex flex-wrap items-start justify-between gap-2">
                              <div class="min-w-0">
                                <Show
                                  when={order.client}
                                  fallback={
                                    <span class="text-sm font-semibold text-stone-900">
                                      {formatClientFullName(order)}
                                    </span>
                                  }
                                >
                                  {(client) => (
                                    <A
                                      href={`/clientes/${encodeURIComponent(client().id)}`}
                                      class="text-sm font-semibold text-stone-900 hover:text-[#36671b] hover:underline"
                                    >
                                      {formatClientFullName(order)}
                                    </A>
                                  )}
                                </Show>
                                <p class="mt-0.5 text-xs text-stone-500">
                                  {formatOrderDate(order.timestamp)}
                                </p>
                              </div>

                              <span class="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-stone-900 shadow-2xs ring-1 ring-stone-200/80 tabular-nums">
                                {formatCurrencyEur(order.amountEur)}
                              </span>
                            </div>

                            <ul class="mt-2.5 space-y-1">
                              <For each={order.products}>
                                {(product) => (
                                  <li class="flex items-baseline gap-1.5 text-xs text-stone-800">
                                    <span class="rounded bg-[#f2f9ee] px-1.5 py-0.5 text-[11px] font-bold text-[#36671b] tabular-nums">
                                      {product.count}×
                                    </span>
                                    <span class="font-medium">{product.title}</span>
                                    <Show when={product.productQuantity}>
                                      <span class="text-stone-500">
                                        ({product.productQuantity})
                                      </span>
                                    </Show>
                                  </li>
                                )}
                              </For>
                            </ul>

                            <Show when={order.sendTo}>
                              {(sendTo) => (
                                <div class="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-stone-200/70 pt-2 text-[11px] text-stone-600">
                                  <span class="font-semibold text-stone-700 uppercase">
                                    Enviar a:
                                  </span>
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
                        )}
                      </For>
                    </div>
                  </Show>
                </Show>
              </div>
            </section>
          </Show>

          {/* Right column: Center Cash (Today & Yesterday) + Centers directory */}
          <div
            class={
              isWorker()
                ? "flex flex-col gap-4"
                : "flex flex-col gap-4 lg:col-span-5"
            }
          >
            {/* Cash summary card (non-worker only, center-only, today & yesterday) */}
            <Show when={!isWorker()}>
              <section
                aria-label="Resumen de caja del centro"
                class="rounded-xl border border-stone-200/80 bg-white shadow-xs"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
                  <h2 class="text-sm font-semibold text-stone-900">Caja del centro</h2>
                  <A
                    href="/caja"
                    class="text-xs font-semibold text-[#36671b] transition hover:text-[#284f13] hover:underline"
                  >
                    Ir a Caja →
                  </A>
                </div>

                <div class="space-y-3 p-4">
                  <Show when={cashError()}>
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
                    when={!loadingCash()}
                    fallback={
                      <p class="py-4 text-center text-xs text-stone-500">
                        Cargando resumen de caja...
                      </p>
                    }
                  >
                    {/* Caja de hoy */}
                    <div class="space-y-2">
                      <div class="flex items-center justify-between">
                        <h3 class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                          Caja de hoy
                        </h3>
                        <span class="text-[11px] text-stone-500">
                          {formatShortSpanishDate(todayDateStr())}
                        </span>
                      </div>

                      <Show
                        when={todayCenterSummaries().length > 0}
                        fallback={
                          <p class="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500">
                            Sin datos de caja para hoy.
                          </p>
                        }
                      >
                        <For each={todayCenterSummaries()}>
                          {(summary) => {
                            const entradas = () => summary.card + summary.cash;
                            const drawerWarning = () =>
                              summary.totalDrawerCash >= MAX_DRAWER_CASH_EUR;
                            return (
                              <div class="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3">
                                <div class="flex items-center justify-between gap-2">
                                  <div class="flex items-center gap-2">
                                    <span
                                      class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                                      style={{ "background-color": summary.color || "#56ab29" }}
                                      aria-hidden="true"
                                    />
                                    <span class="text-xs font-semibold text-stone-900">
                                      {summary.label}
                                    </span>
                                  </div>
                                  <span class="text-sm font-bold text-[#36671b] tabular-nums">
                                    {formatCurrencyEur(entradas())}
                                  </span>
                                </div>

                                <div class="mt-2 grid grid-cols-3 gap-2 text-xs">
                                  <div class="rounded-lg bg-white px-2 py-1.5 ring-1 ring-stone-200/70">
                                    <div class="text-[10px] font-medium text-stone-500 uppercase">
                                      Tarjeta
                                    </div>
                                    <div class="mt-0.5 font-semibold text-stone-900 tabular-nums">
                                      {formatCurrencyEur(summary.card)}
                                    </div>
                                  </div>
                                  <div class="rounded-lg bg-white px-2 py-1.5 ring-1 ring-stone-200/70">
                                    <div class="text-[10px] font-medium text-stone-500 uppercase">
                                      Efectivo
                                    </div>
                                    <div class="mt-0.5 font-semibold text-stone-900 tabular-nums">
                                      {formatCurrencyEur(summary.cash)}
                                    </div>
                                  </div>
                                  <div
                                    class={`rounded-lg px-2 py-1.5 ring-1 ${
                                      drawerWarning()
                                        ? "bg-amber-50 ring-amber-300"
                                        : "bg-white ring-stone-200/70"
                                    }`}
                                  >
                                    <div class="text-[10px] font-medium text-stone-500 uppercase">
                                      En caja
                                    </div>
                                    <div
                                      class={`mt-0.5 font-semibold tabular-nums ${
                                        drawerWarning() ? "text-amber-800" : "text-stone-900"
                                      }`}
                                    >
                                      {formatCurrencyEur(summary.totalDrawerCash)}
                                    </div>
                                  </div>
                                </div>

                                <Show when={summary.debit !== 0 || summary.deposit !== 0}>
                                  <div class="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-stone-600 tabular-nums">
                                    <Show when={summary.debit !== 0}>
                                      <span>Gastos: {formatCurrencyEur(summary.debit)}</span>
                                    </Show>
                                    <Show when={summary.deposit !== 0}>
                                      <span>Depósitos: {formatCurrencyEur(summary.deposit)}</span>
                                    </Show>
                                  </div>
                                </Show>
                              </div>
                            );
                          }}
                        </For>
                      </Show>
                    </div>

                    {/* Caja de ayer */}
                    <div class="space-y-2 border-t border-stone-100 pt-3">
                      <div class="flex items-center justify-between">
                        <h3 class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                          Caja de ayer
                        </h3>
                        <A
                          href={`/caja?date=${yesterdayDateStr()}`}
                          class="text-[11px] font-medium text-stone-500 transition hover:text-[#36671b] hover:underline"
                        >
                          {formatShortSpanishDate(yesterdayDateStr())} →
                        </A>
                      </div>

                      <Show
                        when={yesterdayCenterSummaries().length > 0}
                        fallback={
                          <p class="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500">
                            Sin datos de caja para ayer.
                          </p>
                        }
                      >
                        <For each={yesterdayCenterSummaries()}>
                          {(summary) => {
                            const entradas = () => summary.card + summary.cash;
                            return (
                              <div class="rounded-xl border border-stone-200/70 bg-stone-50/40 px-3 py-2.5">
                                <div class="flex items-center justify-between gap-2">
                                  <div class="flex items-center gap-2">
                                    <span
                                      class="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/10"
                                      style={{ "background-color": summary.color || "#56ab29" }}
                                      aria-hidden="true"
                                    />
                                    <span class="text-xs font-semibold text-stone-800">
                                      {summary.label}
                                    </span>
                                  </div>
                                  <span class="text-xs font-bold text-stone-900 tabular-nums">
                                    {formatCurrencyEur(entradas())}
                                  </span>
                                </div>
                                <div class="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-stone-600 tabular-nums">
                                  <span>Tarjeta: {formatCurrencyEur(summary.card)}</span>
                                  <span>Efectivo: {formatCurrencyEur(summary.cash)}</span>
                                  <span>En caja: {formatCurrencyEur(summary.totalDrawerCash)}</span>
                                  <Show when={summary.debit !== 0}>
                                    <span>Gastos: {formatCurrencyEur(summary.debit)}</span>
                                  </Show>
                                </div>
                              </div>
                            );
                          }}
                        </For>
                      </Show>
                    </div>
                  </Show>
                </div>
              </section>
            </Show>

            {/* Centers directory */}
            <section
              aria-label="Directorio de centros"
              class="rounded-xl border border-stone-200/80 bg-white shadow-xs"
            >
              <div class="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                <h2 class="text-sm font-semibold text-stone-900">Centros y teléfonos</h2>
                <span class="text-[11px] text-stone-500">
                  {centers().length} {centers().length === 1 ? "centro" : "centros"}
                </span>
              </div>

              <div class="p-4">
                <Show when={centersError()}>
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
                  when={!loadingCenters()}
                  fallback={
                    <p class="py-4 text-center text-xs text-stone-500">Cargando centros...</p>
                  }
                >
                  <div
                    class={
                      isWorker()
                        ? "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3"
                        : "space-y-2.5"
                    }
                  >
                    <For each={centers()}>
                      {(center) => {
                        const todayHours = () => resolveCenterTodayHours(center, todayDateStr());
                        return (
                          <article class="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <div class="flex items-center gap-2">
                                <span
                                  class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                                  style={{ "background-color": center.color || "#56ab29" }}
                                  aria-hidden="true"
                                />
                                <h3 class="text-xs font-semibold text-stone-900">
                                  {center.label}
                                </h3>
                              </div>
                              <span
                                class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  todayHours().open
                                    ? "bg-[#f2f9ee] text-[#36671b]"
                                    : "bg-stone-200/80 text-stone-600"
                                }`}
                              >
                                {todayHours().label}
                              </span>
                            </div>

                            <Show when={center.address}>
                              <p class="mt-1.5 text-xs text-stone-600">{center.address}</p>
                            </Show>

                            <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              <Show when={center.phone}>
                                <div class="flex items-center gap-1">
                                  <span class="text-[10px] font-semibold text-stone-500 uppercase">
                                    TEL:
                                  </span>
                                  <a
                                    href={sanitizeTelHref(center.phone)}
                                    class="font-medium text-stone-800 hover:text-[#36671b] hover:underline"
                                  >
                                    {center.phone}
                                  </a>
                                </div>
                              </Show>
                              <Show when={center.mobile}>
                                <div class="flex items-center gap-1">
                                  <span class="text-[10px] font-semibold text-stone-500 uppercase">
                                    MÓVIL:
                                  </span>
                                  <a
                                    href={sanitizeTelHref(center.mobile)}
                                    class="font-medium text-stone-800 hover:text-[#36671b] hover:underline"
                                  >
                                    {center.mobile}
                                  </a>
                                </div>
                              </Show>
                            </div>
                          </article>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}
