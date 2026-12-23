import type {
  AdminStatisticsOverviewResponse,
  BonusCardDoc,
  CenterDoc,
  ProductDoc,
  TreatmentDoc,
} from "@in-and-out/domain";
import type {
  BookingsAggregationResult,
  CategoryStatAccumulator,
  TreatmentStatAccumulator,
  WorkerStatAccumulator,
} from "./bookingsAggregation.js";
import type {
  CashAggregationResult,
  CatalogSaleAccumulator,
  PaymentMethod,
  PaymentMethodTotal,
} from "./cashAggregation.js";
import type { OverviewSnapshot } from "./overviewCollections.js";
import {
  computeDeltaPct,
  round1,
  round2,
  type CenterStatAccumulator,
  type TimelineBucket,
} from "./periodMetrics.js";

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

export function buildCentersBreakdown(
  centerStats: Map<string, CenterStatAccumulator>,
  centerById: Map<string, CenterDoc>,
  revenueEur: number,
): AdminStatisticsOverviewResponse["centersBreakdown"] {
  const breakdown: AdminStatisticsOverviewResponse["centersBreakdown"] = [];
  for (const [centerId, stat] of centerStats.entries()) {
    const center = centerById.get(centerId);
    if (center?.closed && stat.revenueEur === 0 && stat.appointmentsCount === 0) continue;
    breakdown.push({
      centerId,
      label: center?.label ?? (centerId === "online" ? "Tienda Online" : centerId),
      isPhysical: center ? center.physical : centerId !== "online",
      revenueEur: round2(stat.revenueEur),
      sharePct: revenueEur > 0 ? round1((stat.revenueEur / revenueEur) * 100) : 0,
      appointmentsCount: stat.appointmentsCount,
      salesCount: stat.salesCount,
      avgTicketEur: stat.salesCount > 0 ? round2(stat.revenueEur / stat.salesCount) : 0,
    });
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

export function buildWorkersRanking(
  workerStats: Map<string, WorkerStatAccumulator>,
): AdminStatisticsOverviewResponse["workersRanking"] {
  let totalEstimatedRevenue = 0;
  let totalAppointments = 0;
  for (const workerStat of workerStats.values()) {
    totalEstimatedRevenue += workerStat.estimatedRevenueEur;
    totalAppointments += workerStat.appointmentsCount;
  }

  const ranking: AdminStatisticsOverviewResponse["workersRanking"] = [];
  for (const [workerId, workerStat] of workerStats.entries()) {
    const shareBase = computeWorkerShareRatio(workerStat, totalEstimatedRevenue, totalAppointments);
    const { appointmentsCount, bookedHours, estimatedRevenueEur } = workerStat;
    ranking.push({
      workerId,
      label: workerStat.label,
      fullName: workerStat.fullName,
      appointmentsCount,
      bookedHours: round1(bookedHours),
      uniqueClients: workerStat.clients.size,
      onlineBookingsCount: workerStat.onlineBookingsCount,
      onlineBookingRatePct:
        appointmentsCount > 0
          ? round1((workerStat.onlineBookingsCount / appointmentsCount) * 100)
          : 0,
      estimatedRevenueEur: round2(estimatedRevenueEur),
      avgTicketEur: appointmentsCount > 0 ? round2(estimatedRevenueEur / appointmentsCount) : 0,
      eurPerHour: bookedHours > 0 ? round2(estimatedRevenueEur / bookedHours) : 0,
      sharePct: round1(shareBase * 100),
    });
  }

  ranking.sort(
    (a, b) =>
      b.estimatedRevenueEur - a.estimatedRevenueEur ||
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

export function buildFilterOptions(
  snapshot: OverviewSnapshot,
): AdminStatisticsOverviewResponse["filters"] {
  return {
    centers: snapshot.centers
      .filter((center) => !center.closed)
      .map((center) => ({
        id: center.id,
        index: center.index,
        label: center.label,
        isPhysical: center.physical,
      })),
    workers: snapshot.workers
      .filter((worker) => !worker.deleted && !worker.isWaitingList)
      .map((worker) => ({
        id: worker.id,
        index: worker.index,
        label: worker.label,
        fullName: worker.fullName,
      })),
    treatments: snapshot.treatments
      .map((treatment) => ({
        id: treatment.id,
        title: treatment.title,
        type: treatment.type,
      }))
      .sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title)),
  };
}

export function buildOverviewKpis(params: {
  cash: CashAggregationResult;
  bookings: BookingsAggregationResult;
  newClientsCount: number;
  returningRatePct: number;
}): AdminStatisticsOverviewResponse["kpis"] {
  const { cash, bookings, newClientsCount, returningRatePct } = params;
  const avgTicketEur = cash.salesCount > 0 ? round2(cash.revenueEur / cash.salesCount) : 0;
  const previousAvgTicketEur =
    cash.previousSalesCount > 0 ? round2(cash.previousRevenueEur / cash.previousSalesCount) : 0;
  const onlineBookingRatePct =
    bookings.appointmentsCount > 0
      ? round1((bookings.onlineBookingsCount / bookings.appointmentsCount) * 100)
      : 0;
  const previousOnlineBookingRatePct =
    bookings.previousAppointmentsCount > 0
      ? round1((bookings.previousOnlineBookingsCount / bookings.previousAppointmentsCount) * 100)
      : null;
  const activeClientCount = bookings.currentClientsSet.size;

  return {
    revenueEur: round2(cash.revenueEur),
    previousRevenueEur: round2(cash.previousRevenueEur),
    revenueDeltaPct: computeDeltaPct(cash.revenueEur, cash.previousRevenueEur),
    avgTicketEur,
    previousAvgTicketEur,
    avgTicketDeltaPct: computeDeltaPct(avgTicketEur, previousAvgTicketEur),
    appointmentsCount: bookings.appointmentsCount,
    previousAppointmentsCount: bookings.previousAppointmentsCount,
    appointmentsDeltaPct: computeDeltaPct(
      bookings.appointmentsCount,
      bookings.previousAppointmentsCount,
    ),
    bookedHours: round1(bookings.bookedHours),
    onlineBookingRatePct,
    previousOnlineBookingRatePct,
    uniqueClients: activeClientCount,
    previousUniqueClients: bookings.previousClientsSet.size,
    uniqueClientsDeltaPct: computeDeltaPct(activeClientCount, bookings.previousClientsSet.size),
    newClientsCount,
    returningClientRatePct: returningRatePct,
    avgLeadTimeDays:
      bookings.leadTimeCount > 0 ? round1(bookings.leadTimeSumDays / bookings.leadTimeCount) : null,
    salesCount: cash.salesCount,
  };
}

export function buildTimelinePoints(
  buckets: readonly TimelineBucket[],
): AdminStatisticsOverviewResponse["timeline"] {
  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    revenueEur: round2(bucket.revenueEur),
    appointmentsCount: bucket.appointmentsCount,
    salesCount: bucket.salesCount,
    avgTicketEur: bucket.salesCount > 0 ? round2(bucket.revenueEur / bucket.salesCount) : 0,
  }));
}
