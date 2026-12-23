import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashDayResponse,
  DesktopCenter,
  DesktopPendingProductOrder,
  DesktopUser,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createEffect, createMemo, createSignal, on, Show } from "solid-js";
import {
  formatDateStr,
  formatLongSpanishDate,
  getTodayMadridDateStr,
  parseDateStrParts,
} from "./cashDateUtils";
import { CenterCashSummaryCard } from "./home/CenterCashSummaryCard";
import { CentersDirectoryCard } from "./home/CentersDirectoryCard";
import { PendingShipmentsCard } from "./home/PendingShipmentsCard";

export interface HomePageProps {
  desktopClient: DesktopApiClient;
  user: DesktopUser | null;
  onPendingCountChange?: (count: number) => void;
}

interface NonWorkerDashboardResults {
  ordersResult: PromiseSettledResult<DesktopPendingProductOrder[]>;
  todayCashResult: PromiseSettledResult<DesktopCashDayResponse>;
  yesterdayCashResult: PromiseSettledResult<DesktopCashDayResponse>;
}

function getYesterdayDateStr(todayDateStr: string): string {
  const { year, month, day } = parseDateStrParts(todayDateStr);
  return formatDateStr(year, month, day - 1);
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function toErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

async function fetchDashboardSnapshots(params: {
  desktopClient: DesktopApiClient;
  isWorker: boolean;
  todayDateStr: string;
  yesterdayDateStr: string;
}): Promise<{
  centersResult: PromiseSettledResult<DesktopCenter[]>;
  nonWorkerResults: NonWorkerDashboardResults | null;
}> {
  const centersPromise = params.desktopClient.centers.list.query();
  if (params.isWorker) {
    const [centersResult] = await Promise.allSettled([centersPromise]);
    return { centersResult, nonWorkerResults: null };
  }

  const [centersResult, ordersResult, todayCashResult, yesterdayCashResult] =
    await Promise.allSettled([
      centersPromise,
      params.desktopClient.orders.pendingProducts.query(),
      params.desktopClient.cash.day.query({ date: params.todayDateStr }),
      params.desktopClient.cash.day.query({ date: params.yesterdayDateStr }),
    ]);

  return {
    centersResult,
    nonWorkerResults: { ordersResult, todayCashResult, yesterdayCashResult },
  };
}

function HomeGreetingBar(props: {
  userName?: string;
  todayDateStr: string;
  isWorker: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-4 py-3 shadow-xs">
      <div>
        <h1 class="text-base font-semibold tracking-tight text-stone-900">
          Hola{props.userName ? `, ${props.userName}` : ""}
        </h1>
        <p class="text-xs text-stone-500">
          {capitalizeFirst(formatLongSpanishDate(props.todayDateStr))}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Show when={props.isWorker}>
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
          disabled={props.isRefreshing}
          onClick={() => props.onRefresh()}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.isRefreshing ? "Actualizando..." : "Actualizar"}
        </button>
      </div>
    </div>
  );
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

  const prepareDashboardLoad = (worker: boolean) => {
    setLoadingCenters(true);
    setCentersError(null);
    if (worker) {
      setPendingOrders([]);
      setTodayCash(null);
      setYesterdayCash(null);
      setLoadingOrders(false);
      setLoadingCash(false);
      return;
    }
    setLoadingOrders(true);
    setOrdersError(null);
    setLoadingCash(true);
    setCashError(null);
  };

  const applyCentersResult = (result: PromiseSettledResult<DesktopCenter[]>) => {
    if (result.status === "fulfilled") {
      setCenters(result.value);
    } else {
      setCentersError(toErrorMessage(result.reason, "No se pudieron cargar los centros."));
    }
    setLoadingCenters(false);
  };

  const applyOrdersResult = (result: PromiseSettledResult<DesktopPendingProductOrder[]>) => {
    if (result.status === "fulfilled" && result.value) {
      setPendingOrders(result.value);
      props.onPendingCountChange?.(result.value.length);
    } else if (result.status === "rejected") {
      setOrdersError(toErrorMessage(result.reason, "No se pudieron cargar los envíos pendientes."));
    }
    setLoadingOrders(false);
  };

  const applyCashResults = (
    todayResult: PromiseSettledResult<DesktopCashDayResponse>,
    yesterdayResult: PromiseSettledResult<DesktopCashDayResponse>,
  ) => {
    const cashErrors: string[] = [];
    if (todayResult.status === "fulfilled") {
      setTodayCash(todayResult.value);
    } else {
      cashErrors.push(toErrorMessage(todayResult.reason, "No se pudo cargar la caja de hoy."));
    }
    if (yesterdayResult.status === "fulfilled") {
      setYesterdayCash(yesterdayResult.value);
    } else {
      cashErrors.push(toErrorMessage(yesterdayResult.reason, "No se pudo cargar la caja de ayer."));
    }
    setCashError(cashErrors[0] ?? null);
    setLoadingCash(false);
  };

  const loadDashboard = async () => {
    if (!props.desktopClient) return;
    const seq = ++loadSeq;
    const worker = isWorker();

    prepareDashboardLoad(worker);

    const { centersResult, nonWorkerResults } = await fetchDashboardSnapshots({
      desktopClient: props.desktopClient,
      isWorker: worker,
      todayDateStr: todayDateStr(),
      yesterdayDateStr: yesterdayDateStr(),
    });

    if (seq !== loadSeq) return;

    applyCentersResult(centersResult);
    if (nonWorkerResults) {
      applyOrdersResult(nonWorkerResults.ordersResult);
      applyCashResults(nonWorkerResults.todayCashResult, nonWorkerResults.yesterdayCashResult);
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

  const isRefreshing = createMemo(() => loadingCenters() || loadingOrders() || loadingCash());

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto p-4 md:p-5">
      <div class="mx-auto flex max-w-7xl flex-col gap-4">
        <HomeGreetingBar
          userName={props.user?.name}
          todayDateStr={todayDateStr()}
          isWorker={isWorker()}
          isRefreshing={isRefreshing()}
          onRefresh={() => void loadDashboard()}
        />

        <CentersDirectoryCard
          centers={centers()}
          loading={loadingCenters()}
          error={centersError()}
          todayDateStr={todayDateStr()}
        />

        <Show when={!isWorker()}>
          <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <PendingShipmentsCard
              orders={pendingOrders()}
              loading={loadingOrders()}
              error={ordersError()}
            />
            <CenterCashSummaryCard
              todayCash={todayCash()}
              yesterdayCash={yesterdayCash()}
              user={props.user}
              todayDateStr={todayDateStr()}
              yesterdayDateStr={yesterdayDateStr()}
              loading={loadingCash()}
              error={cashError()}
            />
          </div>
        </Show>
      </div>
    </section>
  );
}
