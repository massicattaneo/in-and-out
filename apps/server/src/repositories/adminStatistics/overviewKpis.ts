import type { AdminStatisticsOverviewResponse } from "@in-and-out/domain";
import type { BookingsAggregationResult } from "./bookingsAggregation.js";
import type { CashAggregationResult } from "./cashAggregation.js";
import type { OverviewSnapshot } from "./overviewCollections.js";
import { computeDeltaPct, round1, round2, type TimelineBucket } from "./periodMetrics.js";
import type { ShiftHoursAggregationResult } from "./shiftHoursAggregation.js";

export function computeOccupancyRatePct(
  mergedBookedHours: number,
  shiftHours: number,
): number | null {
  if (shiftHours <= 0) return null;
  return Math.min(100, round1((mergedBookedHours / shiftHours) * 100));
}

export function computeRatePerHour(value: number, shiftHours: number): number | null {
  if (shiftHours <= 0) return null;
  return round2(value / shiftHours);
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

function buildShiftNormalizedKpis(
  cash: CashAggregationResult,
  bookings: BookingsAggregationResult,
  shiftHours: ShiftHoursAggregationResult,
) {
  const curShift = shiftHours.teamShiftHours;
  const prevShift = shiftHours.previousTeamShiftHours;
  const revenuePerShiftHourEur = computeRatePerHour(cash.physicalRevenueEur, curShift);
  const previousRevenuePerShiftHourEur = computeRatePerHour(
    cash.previousPhysicalRevenueEur,
    prevShift,
  );
  const previousNormalizedPhysicalRevenueEur =
    curShift > 0 && prevShift > 0
      ? round2(cash.previousPhysicalRevenueEur * (curShift / prevShift))
      : null;
  const normalizedRevenueDiffEur =
    previousNormalizedPhysicalRevenueEur !== null
      ? round2(cash.physicalRevenueEur - previousNormalizedPhysicalRevenueEur)
      : null;
  const appointmentsPerShiftHour = computeRatePerHour(bookings.appointmentsCount, curShift);
  const previousAppointmentsPerShiftHour = computeRatePerHour(
    bookings.previousAppointmentsCount,
    prevShift,
  );
  const occupancyRatePct = computeOccupancyRatePct(bookings.mergedBookedHours, curShift);
  const previousOccupancyRatePct = computeOccupancyRatePct(
    bookings.previousMergedBookedHours,
    prevShift,
  );

  return {
    previousNormalizedPhysicalRevenueEur,
    normalizedRevenueDiffEur,
    teamShiftHours: round1(curShift),
    previousTeamShiftHours: round1(prevShift),
    teamShiftHoursDeltaPct: computeDeltaPct(curShift, prevShift),
    revenuePerShiftHourEur,
    previousRevenuePerShiftHourEur,
    revenuePerShiftHourDeltaPct:
      previousNormalizedPhysicalRevenueEur !== null
        ? computeDeltaPct(cash.physicalRevenueEur, previousNormalizedPhysicalRevenueEur)
        : null,
    appointmentsPerShiftHour,
    previousAppointmentsPerShiftHour,
    appointmentsPerShiftHourDeltaPct:
      appointmentsPerShiftHour !== null && previousAppointmentsPerShiftHour !== null
        ? computeDeltaPct(appointmentsPerShiftHour, previousAppointmentsPerShiftHour)
        : null,
    occupancyRatePct,
    previousOccupancyRatePct,
    occupancyDeltaPts:
      occupancyRatePct !== null && previousOccupancyRatePct !== null
        ? round1(occupancyRatePct - previousOccupancyRatePct)
        : null,
  };
}

export function buildOverviewKpis(params: {
  cash: CashAggregationResult;
  bookings: BookingsAggregationResult;
  shiftHours: ShiftHoursAggregationResult;
  newClientsCount: number;
  returningRatePct: number;
}): AdminStatisticsOverviewResponse["kpis"] {
  const { cash, bookings, shiftHours, newClientsCount, returningRatePct } = params;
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
    physicalRevenueEur: round2(cash.physicalRevenueEur),
    previousPhysicalRevenueEur: round2(cash.previousPhysicalRevenueEur),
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
    previousBookedHours: round1(bookings.previousBookedHours),
    ...buildShiftNormalizedKpis(cash, bookings, shiftHours),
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
