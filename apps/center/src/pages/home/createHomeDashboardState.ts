import type {
  DesktopAtRiskClient,
  DesktopAtRiskClientsResponse,
  DesktopAtRiskRange,
  DesktopAtRiskRangeCounts,
  DesktopCenter,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, on } from "solid-js";
import type { HomePageProps } from "../HomePage";
import { getTodayMadridDateStr } from "../cashDateUtils";

const EMPTY_AT_RISK_COUNTS: DesktopAtRiskRangeCounts = {
  all: 0,
  "60-90": 0,
  "90-120": 0,
  "120-150": 0,
  "150-180": 0,
};

function toErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

async function fetchDashboardSnapshots(params: {
  desktopClient: HomePageProps["desktopClient"];
  isWorker: boolean;
  atRiskRange: DesktopAtRiskRange;
}): Promise<{
  centersResult: PromiseSettledResult<DesktopCenter[]>;
  atRiskResult: PromiseSettledResult<DesktopAtRiskClientsResponse> | null;
}> {
  const centersPromise = params.desktopClient.centers.list.query();
  if (params.isWorker) {
    const [centersResult] = await Promise.allSettled([centersPromise]);
    return { centersResult, atRiskResult: null };
  }

  const [centersResult, atRiskResult] = await Promise.allSettled([
    centersPromise,
    params.desktopClient.clients.atRisk.query({ range: params.atRiskRange }),
  ]);

  return { centersResult, atRiskResult };
}

function createDashboardSignals() {
  const [centers, setCenters] = createSignal<DesktopCenter[]>([]);
  const [loadingCenters, setLoadingCenters] = createSignal(true);
  const [centersError, setCentersError] = createSignal<string | null>(null);

  const [atRiskClients, setAtRiskClients] = createSignal<DesktopAtRiskClient[]>([]);
  const [atRiskTotal, setAtRiskTotal] = createSignal(0);
  const [atRiskCounts, setAtRiskCounts] =
    createSignal<DesktopAtRiskRangeCounts>(EMPTY_AT_RISK_COUNTS);
  const [atRiskRange, setAtRiskRange] = createSignal<DesktopAtRiskRange>("60-90");
  const [loadingAtRisk, setLoadingAtRisk] = createSignal(false);
  const [atRiskError, setAtRiskError] = createSignal<string | null>(null);

  return {
    centers,
    setCenters,
    loadingCenters,
    setLoadingCenters,
    centersError,
    setCentersError,
    atRiskClients,
    setAtRiskClients,
    atRiskTotal,
    setAtRiskTotal,
    atRiskCounts,
    setAtRiskCounts,
    atRiskRange,
    setAtRiskRange,
    loadingAtRisk,
    setLoadingAtRisk,
    atRiskError,
    setAtRiskError,
  };
}

type DashboardSignals = ReturnType<typeof createDashboardSignals>;

function prepareDashboardLoad(signals: DashboardSignals, worker: boolean): void {
  signals.setLoadingCenters(true);
  signals.setCentersError(null);
  if (worker) {
    signals.setAtRiskClients([]);
    signals.setAtRiskTotal(0);
    signals.setAtRiskCounts(EMPTY_AT_RISK_COUNTS);
    signals.setLoadingAtRisk(false);
    return;
  }
  signals.setLoadingAtRisk(true);
  signals.setAtRiskError(null);
}

function applyCentersResult(
  signals: DashboardSignals,
  centersResult: PromiseSettledResult<DesktopCenter[]>,
): void {
  if (centersResult.status === "fulfilled") {
    signals.setCenters(centersResult.value);
  } else {
    signals.setCentersError(
      toErrorMessage(centersResult.reason, "No se pudieron cargar los centros."),
    );
  }
  signals.setLoadingCenters(false);
}

function applyAtRiskResult(
  signals: DashboardSignals,
  atRiskResult: PromiseSettledResult<DesktopAtRiskClientsResponse>,
): void {
  if (atRiskResult.status === "fulfilled" && atRiskResult.value) {
    signals.setAtRiskClients(atRiskResult.value.items);
    signals.setAtRiskTotal(atRiskResult.value.total);
    signals.setAtRiskCounts(atRiskResult.value.counts);
  } else if (atRiskResult.status === "rejected") {
    signals.setAtRiskError(
      toErrorMessage(atRiskResult.reason, "No se pudieron cargar las clientas en riesgo."),
    );
  }
  signals.setLoadingAtRisk(false);
}

async function fetchAtRiskRangeUpdate(params: {
  desktopClient: HomePageProps["desktopClient"];
  range: DesktopAtRiskRange;
  signals: DashboardSignals;
  isCurrent: () => boolean;
}): Promise<void> {
  params.signals.setLoadingAtRisk(true);
  params.signals.setAtRiskError(null);
  try {
    const res = await params.desktopClient.clients.atRisk.query({ range: params.range });
    if (!params.isCurrent()) return;
    params.signals.setAtRiskClients(res.items);
    params.signals.setAtRiskTotal(res.total);
    params.signals.setAtRiskCounts(res.counts);
  } catch (reason) {
    if (!params.isCurrent()) return;
    params.signals.setAtRiskError(
      toErrorMessage(reason, "No se pudieron cargar las clientas en riesgo."),
    );
  } finally {
    if (params.isCurrent()) params.signals.setLoadingAtRisk(false);
  }
}

export function createHomeDashboardState(props: HomePageProps) {
  const todayDateStr = createMemo(() => getTodayMadridDateStr());
  const isWorker = createMemo(() => props.user?.kind === "worker");
  const signals = createDashboardSignals();
  let loadSeq = 0;
  let atRiskSeq = 0;

  const selectAtRiskRange = async (range: DesktopAtRiskRange) => {
    signals.setAtRiskRange(range);
    if (!props.desktopClient || isWorker()) return;
    const seq = ++atRiskSeq;
    await fetchAtRiskRangeUpdate({
      desktopClient: props.desktopClient,
      range,
      signals,
      isCurrent: () => seq === atRiskSeq,
    });
  };

  const loadDashboard = async () => {
    if (!props.desktopClient) return;
    const seq = ++loadSeq;
    atRiskSeq += 1;
    const worker = isWorker();
    prepareDashboardLoad(signals, worker);

    const { centersResult, atRiskResult } = await fetchDashboardSnapshots({
      desktopClient: props.desktopClient,
      isWorker: worker,
      atRiskRange: signals.atRiskRange(),
    });
    if (seq !== loadSeq) return;

    applyCentersResult(signals, centersResult);
    if (atRiskResult) applyAtRiskResult(signals, atRiskResult);
  };

  createEffect(
    on(
      () => [props.desktopClient, props.user?.id, props.user?.kind] as const,
      () => void loadDashboard(),
    ),
  );

  const isRefreshing = createMemo(() => signals.loadingCenters() || signals.loadingAtRisk());
  const showCenterBadgeOnAtRisk = createMemo(
    () => props.user?.kind === "admin" || (props.user?.permissions.centers.length ?? 0) > 1,
  );

  return {
    todayDateStr,
    isWorker,
    isRefreshing,
    showCenterBadgeOnAtRisk,
    loadDashboard,
    selectAtRiskRange,
    ...signals,
  };
}
