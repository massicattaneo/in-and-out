import type {
  AdminStatisticsOverviewResponse,
  BonusCardDoc,
  CenterDoc,
  ProductDoc,
  TreatmentDoc,
  WorkerDoc,
} from "@in-and-out/domain";
import type {
  CategoryStatAccumulator,
  TreatmentStatAccumulator,
  WorkerStatAccumulator,
} from "./bookingsAggregation.js";
import type {
  CatalogSaleAccumulator,
  PaymentMethod,
  PaymentMethodTotal,
} from "./cashAggregation.js";
import { computeOccupancyRatePct, computeRatePerHour } from "./overviewKpis.js";
import { round1, round2, type CenterStatAccumulator } from "./periodMetrics.js";

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  tarjeta: "Tarjeta (TPV)",
  efectivo: "Efectivo",
  online: "Online (Web)",
};

export function buildPaymentMix(
  paymentTotals: Record<PaymentMethod, PaymentMethodTotal>,
  revenueEur: number,
): AdminStatisticsOverviewResponse["paymentMix"] {
  return (["tarjeta", "efectivo", "online"] as const).map((method) => {
    const entry = paymentTotals[method];
    return {
      method,
      label: PAYMENT_LABELS[method],
      amountEur: round2(entry.amount),
      sharePct: revenueEur > 0 ? round1((entry.amount / revenueEur) * 100) : 0,
      count: entry.count,
    };
  });
}

function isInactiveClosedCenter(
  center: CenterDoc | undefined,
  stat: CenterStatAccumulator,
  shiftHours: number,
): boolean {
  if (!center?.closed) return false;
  return stat.revenueEur === 0 && stat.appointmentsCount === 0 && shiftHours === 0;
}

function buildCenterBreakdownRow(params: {
  centerId: string;
  stat: CenterStatAccumulator;
  center: CenterDoc | undefined;
  revenueEur: number;
  shiftHours: number;
  mergedBooked: number;
}): AdminStatisticsOverviewResponse["centersBreakdown"][number] | null {
  const { centerId, stat, center, revenueEur, shiftHours, mergedBooked } = params;
  if (isInactiveClosedCenter(center, stat, shiftHours)) return null;

  const isPhysical = center ? center.physical : centerId !== "online";
  const effectiveShift = isPhysical ? shiftHours : 0;
  const fallbackLabel = centerId === "online" ? "Tienda Online" : centerId;
  return {
    centerId,
    label: center?.label ?? fallbackLabel,
    isPhysical,
    revenueEur: round2(stat.revenueEur),
    sharePct: revenueEur > 0 ? round1((stat.revenueEur / revenueEur) * 100) : 0,
    appointmentsCount: stat.appointmentsCount,
    salesCount: stat.salesCount,
    avgTicketEur: stat.salesCount > 0 ? round2(stat.revenueEur / stat.salesCount) : 0,
    shiftHours: round1(effectiveShift),
    occupancyRatePct: computeOccupancyRatePct(mergedBooked, effectiveShift),
    eurPerShiftHour: computeRatePerHour(stat.revenueEur, effectiveShift),
  };
}

export function buildCentersBreakdown(params: {
  centerStats: Map<string, CenterStatAccumulator>;
  centerById: Map<string, CenterDoc>;
  revenueEur: number;
  centerShiftHoursById: ReadonlyMap<string, number>;
  centerMergedBookedHours: ReadonlyMap<string, number>;
}): AdminStatisticsOverviewResponse["centersBreakdown"] {
  const { centerStats, centerById, revenueEur, centerShiftHoursById, centerMergedBookedHours } =
    params;
  const breakdown: AdminStatisticsOverviewResponse["centersBreakdown"] = [];
  for (const [centerId, stat] of centerStats.entries()) {
    const row = buildCenterBreakdownRow({
      centerId,
      stat,
      center: centerById.get(centerId),
      revenueEur,
      shiftHours: centerShiftHoursById.get(centerId) ?? 0,
      mergedBooked: centerMergedBookedHours.get(centerId) ?? 0,
    });
    if (row) breakdown.push(row);
  }
  breakdown.sort((a, b) => b.revenueEur - a.revenueEur);
  return breakdown;
}

function computeWorkerShareRatio(
  workerStat: WorkerStatAccumulator,
  totalEstimatedRevenue: number,
  totalAppointments: number,
): number {
  if (totalEstimatedRevenue > 0) return workerStat.estimatedRevenueEur / totalEstimatedRevenue;
  if (totalAppointments > 0) return workerStat.appointmentsCount / totalAppointments;
  return 0;
}

function createEmptyWorkerStat(
  workerId: string,
  workerDoc: WorkerDoc | undefined,
): WorkerStatAccumulator {
  return {
    label: workerDoc?.label ?? workerId,
    fullName: workerDoc?.fullName ?? "",
    appointmentsCount: 0,
    bookedHours: 0,
    clients: new Set(),
    onlineBookingsCount: 0,
    estimatedRevenueEur: 0,
  };
}

function buildWorkerRankingRow(params: {
  workerId: string;
  workerStat: WorkerStatAccumulator | undefined;
  workerDoc: WorkerDoc | undefined;
  shiftHours: number;
  mergedBooked: number;
  totalEstimatedRevenue: number;
  totalAppointments: number;
}): AdminStatisticsOverviewResponse["workersRanking"][number] {
  const {
    workerId,
    workerDoc,
    shiftHours,
    mergedBooked,
    totalEstimatedRevenue,
    totalAppointments,
  } = params;
  const stat = params.workerStat ?? createEmptyWorkerStat(workerId, workerDoc);
  const { appointmentsCount, bookedHours, estimatedRevenueEur, onlineBookingsCount } = stat;
  const shareBase = computeWorkerShareRatio(stat, totalEstimatedRevenue, totalAppointments);

  return {
    workerId,
    label: stat.label,
    fullName: stat.fullName,
    appointmentsCount,
    bookedHours: round1(bookedHours),
    shiftHours: round1(shiftHours),
    occupancyRatePct: computeOccupancyRatePct(mergedBooked, shiftHours),
    uniqueClients: stat.clients.size,
    onlineBookingsCount,
    onlineBookingRatePct:
      appointmentsCount > 0 ? round1((onlineBookingsCount / appointmentsCount) * 100) : 0,
    estimatedRevenueEur: round2(estimatedRevenueEur),
    avgTicketEur: appointmentsCount > 0 ? round2(estimatedRevenueEur / appointmentsCount) : 0,
    eurPerHour: bookedHours > 0 ? round2(estimatedRevenueEur / bookedHours) : 0,
    eurPerShiftHour: computeRatePerHour(estimatedRevenueEur, shiftHours),
    sharePct: round1(shareBase * 100),
  };
}

export function buildWorkersRanking(params: {
  workerStats: Map<string, WorkerStatAccumulator>;
  workerShiftHoursById: ReadonlyMap<string, number>;
  workerMergedBookedHours: ReadonlyMap<string, number>;
  workerById: ReadonlyMap<string, WorkerDoc>;
}): AdminStatisticsOverviewResponse["workersRanking"] {
  const { workerStats, workerShiftHoursById, workerMergedBookedHours, workerById } = params;
  let totalEstimatedRevenue = 0;
  let totalAppointments = 0;
  for (const workerStat of workerStats.values()) {
    totalEstimatedRevenue += workerStat.estimatedRevenueEur;
    totalAppointments += workerStat.appointmentsCount;
  }

  const workerIds = new Set<string>([...workerStats.keys(), ...workerShiftHoursById.keys()]);
  const ranking: AdminStatisticsOverviewResponse["workersRanking"] = [];

  for (const workerId of workerIds) {
    const workerStat = workerStats.get(workerId);
    const shiftHours = workerShiftHoursById.get(workerId) ?? 0;
    if (!workerStat && shiftHours <= 0) continue;

    ranking.push(
      buildWorkerRankingRow({
        workerId,
        workerStat,
        workerDoc: workerById.get(workerId),
        shiftHours,
        mergedBooked: workerMergedBookedHours.get(workerId) ?? 0,
        totalEstimatedRevenue,
        totalAppointments,
      }),
    );
  }

  ranking.sort(
    (a, b) =>
      b.estimatedRevenueEur - a.estimatedRevenueEur ||
      b.shiftHours - a.shiftHours ||
      b.appointmentsCount - a.appointmentsCount ||
      a.label.localeCompare(b.label, "es"),
  );
  return ranking;
}

export function buildCategoryAndTreatmentRankings(
  categoryStats: Map<string, CategoryStatAccumulator>,
  treatmentStats: Map<string, TreatmentStatAccumulator>,
  treatmentById: Map<string, TreatmentDoc>,
): {
  categories: AdminStatisticsOverviewResponse["categories"];
  topTreatments: AdminStatisticsOverviewResponse["topTreatments"];
} {
  const totalCategoryTreatments = Array.from(categoryStats.values()).reduce(
    (acc, stat) => acc + stat.appointmentsCount,
    0,
  );

  const categories = Array.from(categoryStats.entries())
    .map(([type, stat]) => ({
      type,
      appointmentsCount: stat.appointmentsCount,
      estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      totalHours: round1(stat.totalHours),
      eurPerHour: stat.totalHours > 0 ? round2(stat.estimatedRevenueEur / stat.totalHours) : 0,
      sharePct:
        totalCategoryTreatments > 0
          ? round1((stat.appointmentsCount / totalCategoryTreatments) * 100)
          : 0,
    }))
    .sort(
      (a, b) =>
        b.estimatedRevenueEur - a.estimatedRevenueEur || b.appointmentsCount - a.appointmentsCount,
    );

  const topTreatments = Array.from(treatmentStats.entries())
    .map(([id, stat]) => {
      const treatmentDoc = treatmentById.get(id);
      return {
        id,
        title: treatmentDoc?.title ?? id,
        type: treatmentDoc?.type ?? "Otros",
        price: treatmentDoc?.price ?? 0,
        durationMin: treatmentDoc?.averageDuration ?? 0,
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
        eurPerHour: stat.totalHours > 0 ? round2(stat.estimatedRevenueEur / stat.totalHours) : 0,
        sharePct:
          totalCategoryTreatments > 0 ? round1((stat.count / totalCategoryTreatments) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur)
    .slice(0, 50);

  return { categories, topTreatments };
}

export function buildTopProducts(
  productSales: Map<string, CatalogSaleAccumulator>,
  productById: Map<string, ProductDoc>,
): AdminStatisticsOverviewResponse["topProducts"] {
  return Array.from(productSales.entries())
    .map(([id, stat]) => {
      const product = productById.get(id);
      return {
        id,
        title: product?.title ?? id,
        category: product?.category ?? "Producto",
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur)
    .slice(0, 12);
}

export function buildTopBonuses(
  bonusSales: Map<string, CatalogSaleAccumulator>,
  bonusById: Map<string, BonusCardDoc>,
): AdminStatisticsOverviewResponse["topBonuses"] {
  return Array.from(bonusSales.entries())
    .map(([id, stat]) => {
      const bonus = bonusById.get(id);
      return {
        id,
        title: bonus?.title ?? id,
        category: "Bono",
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur)
    .slice(0, 12);
}
