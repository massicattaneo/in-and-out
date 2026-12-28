import {
  isVipClient,
  type AdminStatisticsOverviewResponse,
  type LegacyUserDoc,
} from "@in-and-out/domain";
import type { ClientVisitAccumulator } from "./bookingsAggregation.js";
import { DAY_MS, round1, round2 } from "./periodMetrics.js";

const AT_RISK_MIN_DAYS = 60;
const AT_RISK_MAX_DAYS = 180;
const AT_RISK_MIN_VISITS = 2;

export interface ClientsSummaryParams {
  activeClientCount: number;
  newClientsCount: number;
  appointmentsCount: number;
  clientPeriodVisits: Map<string, ClientVisitAccumulator>;
  clientHistoricalVisits: Map<string, ClientVisitAccumulator>;
  priorHistoryClients: Set<string>;
  clientSpendInPeriod: Map<string, number>;
  userById: Map<string, LegacyUserDoc>;
  clientsWithUpcomingBookings?: ReadonlySet<string>;
  periodDays: number;
  nowMs: number;
}

interface PeriodSegmentCounts {
  returningCount: number;
  vipCount: number;
  recurrentCount: number;
  newActiveCount: number;
}

function formatClientName(user: LegacyUserDoc | undefined, fallbackId: string): string {
  if (!user) return `Clienta ${fallbackId.slice(-6)}`;
  const full = `${user.name} ${user.surname}`.trim();
  return full || user.email || `Clienta ${fallbackId.slice(-6)}`;
}

function classifyPeriodClientSegments(
  clientPeriodVisits: Map<string, ClientVisitAccumulator>,
  priorHistoryClients: Set<string>,
  clientSpendInPeriod: Map<string, number>,
  periodDays: number,
): PeriodSegmentCounts {
  let returningCount = 0;
  let vipCount = 0;
  let recurrentCount = 0;
  let newActiveCount = 0;

  for (const [clientId, visitStats] of clientPeriodVisits.entries()) {
    const spent = clientSpendInPeriod.get(clientId) ?? 0;
    const isReturning = visitStats.visits >= 2 || priorHistoryClients.has(clientId);
    if (isReturning) returningCount += 1;

    if (isVipClient(visitStats.visits, spent, periodDays)) {
      vipCount += 1;
    } else if (isReturning) {
      recurrentCount += 1;
    } else {
      newActiveCount += 1;
    }
  }

  return { returningCount, vipCount, recurrentCount, newActiveCount };
}

function buildAtRiskClients(
  clientHistoricalVisits: Map<string, ClientVisitAccumulator>,
  userById: Map<string, LegacyUserDoc>,
  nowMs: number,
  clientsWithUpcomingBookings?: ReadonlySet<string>,
): AdminStatisticsOverviewResponse["clients"]["atRiskClients"] {
  const atRiskClients: AdminStatisticsOverviewResponse["clients"]["atRiskClients"] = [];
  for (const [clientId, history] of clientHistoricalVisits.entries()) {
    if (clientsWithUpcomingBookings?.has(clientId)) continue;
    if (history.visits < AT_RISK_MIN_VISITS) continue;
    const daysSince = Math.floor((nowMs - history.lastVisitMs) / DAY_MS);
    if (daysSince < AT_RISK_MIN_DAYS || daysSince > AT_RISK_MAX_DAYS) continue;
    const user = userById.get(clientId);
    atRiskClients.push({
      clientId,
      name: formatClientName(user, clientId),
      email: user?.email ?? "",
      tel: user?.tel ?? "",
      historicalVisits: history.visits,
      lastVisitMs: history.lastVisitMs,
      daysSinceLastVisit: daysSince,
    });
  }
  atRiskClients.sort(
    (a, b) =>
      a.daysSinceLastVisit - b.daysSinceLastVisit || b.historicalVisits - a.historicalVisits,
  );
  return atRiskClients;
}

function buildTopClientRow(
  clientId: string,
  visitStats: ClientVisitAccumulator | undefined,
  spentEur: number,
  user: LegacyUserDoc | undefined,
): AdminStatisticsOverviewResponse["clients"]["topClients"][number] | null {
  const visits = visitStats?.visits ?? 0;
  if (visits === 0 && spentEur === 0) return null;
  return {
    clientId,
    name: formatClientName(user, clientId),
    email: user?.email ?? "",
    tel: user?.tel ?? "",
    visits,
    spentEur,
    avgTicketEur: visits > 0 ? round2(spentEur / visits) : spentEur,
    lastVisitMs: visitStats?.lastVisitMs ?? 0,
  };
}

function buildTopClients(
  clientPeriodVisits: Map<string, ClientVisitAccumulator>,
  clientSpendInPeriod: Map<string, number>,
  userById: Map<string, LegacyUserDoc>,
): AdminStatisticsOverviewResponse["clients"]["topClients"] {
  const topClients: AdminStatisticsOverviewResponse["clients"]["topClients"] = [];
  const allPeriodClientIds = new Set<string>([
    ...clientPeriodVisits.keys(),
    ...clientSpendInPeriod.keys(),
  ]);

  for (const clientId of allPeriodClientIds) {
    const spentEur = round2(clientSpendInPeriod.get(clientId) ?? 0);
    const row = buildTopClientRow(
      clientId,
      clientPeriodVisits.get(clientId),
      spentEur,
      userById.get(clientId),
    );
    if (row) topClients.push(row);
  }

  topClients.sort((a, b) => b.spentEur - a.spentEur || b.visits - a.visits);
  return topClients;
}

function buildClientSegments(
  counts: PeriodSegmentCounts,
  atRiskCount: number,
): AdminStatisticsOverviewResponse["clients"]["segments"] {
  const totalBase = counts.vipCount + counts.recurrentCount + counts.newActiveCount + atRiskCount;
  const share = (count: number) => (totalBase > 0 ? round1((count / totalBase) * 100) : 0);

  return [
    { id: "vip", label: "VIP", count: counts.vipCount, sharePct: share(counts.vipCount) },
    {
      id: "recurrent",
      label: "Recurrentes",
      count: counts.recurrentCount,
      sharePct: share(counts.recurrentCount),
    },
    {
      id: "new",
      label: "1ª visita",
      count: counts.newActiveCount,
      sharePct: share(counts.newActiveCount),
    },
    { id: "at_risk", label: "En riesgo", count: atRiskCount, sharePct: share(atRiskCount) },
  ];
}

export function buildClientsSummary(
  params: ClientsSummaryParams,
): AdminStatisticsOverviewResponse["clients"] {
  const segmentCounts = classifyPeriodClientSegments(
    params.clientPeriodVisits,
    params.priorHistoryClients,
    params.clientSpendInPeriod,
    params.periodDays,
  );
  const atRiskClients = buildAtRiskClients(
    params.clientHistoricalVisits,
    params.userById,
    params.nowMs,
    params.clientsWithUpcomingBookings,
  );
  const topClients = buildTopClients(
    params.clientPeriodVisits,
    params.clientSpendInPeriod,
    params.userById,
  );

  const returningRatePct =
    params.clientPeriodVisits.size > 0
      ? round1((segmentCounts.returningCount / params.clientPeriodVisits.size) * 100)
      : 0;
  const avgVisitsPerClient =
    params.activeClientCount > 0 ? round2(params.appointmentsCount / params.activeClientCount) : 0;

  return {
    activeCount: params.activeClientCount,
    newCount: params.newClientsCount,
    returningCount: segmentCounts.returningCount,
    returningRatePct,
    avgVisitsPerClient,
    segments: buildClientSegments(segmentCounts, atRiskClients.length),
    topClients: topClients.slice(0, 15),
    atRiskClients: atRiskClients.slice(0, 20),
  };
}
