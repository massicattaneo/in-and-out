import {
  bookingDocSchema,
  getAdminMadridParts,
  type BookingDoc,
  type CenterDoc,
  type TreatmentDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import {
  computeMergedIntervalTotals,
  createBookingIntervalTracker,
  DAY_MS,
  getBookingDurationHours,
  getBucketKeyAndLabel,
  isClientAppointment,
  pushBookingInterval,
  type BookingIntervalTracker,
  type CalendarCenterResolver,
  type CenterStatAccumulator,
  type StatisticsTimeframe,
  type TimelineBucket,
} from "./periodMetrics.js";

export interface ClientVisitAccumulator {
  visits: number;
  lastVisitMs: number;
}

export interface TreatmentStatAccumulator {
  count: number;
  estimatedRevenueEur: number;
  totalHours: number;
}

export interface CategoryStatAccumulator {
  appointmentsCount: number;
  estimatedRevenueEur: number;
  totalHours: number;
}

export interface WorkerStatAccumulator {
  label: string;
  fullName: string;
  appointmentsCount: number;
  bookedHours: number;
  clients: Set<string>;
  onlineBookingsCount: number;
  estimatedRevenueEur: number;
}

export interface BookingsAggregationResult {
  appointmentsCount: number;
  previousAppointmentsCount: number;
  bookedHours: number;
  previousBookedHours: number;
  mergedBookedHours: number;
  previousMergedBookedHours: number;
  workerMergedBookedHours: Map<string, number>;
  centerMergedBookedHours: Map<string, number>;
  onlineBookingsCount: number;
  previousOnlineBookingsCount: number;
  leadTimeSumDays: number;
  leadTimeCount: number;
  currentClientsSet: Set<string>;
  previousClientsSet: Set<string>;
  priorHistoryClients: Set<string>;
  clientPeriodVisits: Map<string, ClientVisitAccumulator>;
  clientHistoricalVisits: Map<string, ClientVisitAccumulator>;
  treatmentStats: Map<string, TreatmentStatAccumulator>;
  categoryStats: Map<string, CategoryStatAccumulator>;
  workerStats: Map<string, WorkerStatAccumulator>;
}

export interface BookingsAggregationParams {
  rawBookings: readonly unknown[];
  timeframe: StatisticsTimeframe;
  workerIdFilter: string | undefined;
  targetCenterIndex: number | undefined;
  isNonPhysicalCenterFilter: boolean;
  workerById: Map<string, WorkerDoc>;
  centerByIndex: Map<number, CenterDoc>;
  treatmentById: Map<string, TreatmentDoc>;
  worktimeCenterByWorkerDate: ReadonlyMap<string, number>;
  resolveCenterIndex: CalendarCenterResolver;
  centerStats: Map<string, CenterStatAccumulator>;
  bucketByKey: Map<string, TimelineBucket>;
}

interface FilteredBookingContext {
  booking: BookingDoc;
  worker: WorkerDoc | undefined;
  dateStr: string;
  resolvedCenter: CenterDoc | undefined;
}

function createEmptyBookingsAggregation(): BookingsAggregationResult {
  return {
    appointmentsCount: 0,
    previousAppointmentsCount: 0,
    bookedHours: 0,
    previousBookedHours: 0,
    mergedBookedHours: 0,
    previousMergedBookedHours: 0,
    workerMergedBookedHours: new Map(),
    centerMergedBookedHours: new Map(),
    onlineBookingsCount: 0,
    previousOnlineBookingsCount: 0,
    leadTimeSumDays: 0,
    leadTimeCount: 0,
    currentClientsSet: new Set(),
    previousClientsSet: new Set(),
    priorHistoryClients: new Set(),
    clientPeriodVisits: new Map(),
    clientHistoricalVisits: new Map(),
    treatmentStats: new Map(),
    categoryStats: new Map(),
    workerStats: new Map(),
  };
}

function getBookingEndMs(booking: BookingDoc, hours: number): number {
  return booking.end > booking.start ? booking.end : booking.start + hours * 3_600_000;
}

function matchesWorkerFilter(
  workerIdFilter: string | undefined,
  bookingWorkerId: string,
  worker: WorkerDoc | undefined,
): boolean {
  if (!workerIdFilter) return true;
  return worker?.id === workerIdFilter || bookingWorkerId === workerIdFilter;
}

function resolveBookingCenterIndex(
  worker: WorkerDoc | undefined,
  dateStr: string,
  params: BookingsAggregationParams,
): number | undefined {
  if (!worker) return undefined;
  return (
    params.worktimeCenterByWorkerDate.get(`${worker.index}:${dateStr}`) ??
    params.resolveCenterIndex(dateStr, worker.index)
  );
}

function resolveFilteredBooking(
  raw: unknown,
  params: BookingsAggregationParams,
): FilteredBookingContext | null {
  if (params.isNonPhysicalCenterFilter) return null;
  const parsed = bookingDocSchema.safeParse(raw);
  if (!parsed.success) return null;
  const booking = parsed.data;
  if (booking.start > params.timeframe.effectiveEndMs || !isClientAppointment(booking)) {
    return null;
  }

  const worker = params.workerById.get(booking.workerId);
  if (worker?.isWaitingList) return null;
  if (!matchesWorkerFilter(params.workerIdFilter, booking.workerId, worker)) return null;

  const madrid = getAdminMadridParts(booking.start);
  const resolvedCenterIdx = resolveBookingCenterIndex(worker, madrid.dateStr, params);
  if (params.targetCenterIndex !== undefined && resolvedCenterIdx !== params.targetCenterIndex) {
    return null;
  }

  const resolvedCenter =
    resolvedCenterIdx !== undefined ? params.centerByIndex.get(resolvedCenterIdx) : undefined;
  return { booking, worker, dateStr: madrid.dateStr, resolvedCenter };
}

function recordClientVisit(
  map: Map<string, ClientVisitAccumulator>,
  clientId: string,
  bookingStart: number,
): void {
  const existing = map.get(clientId) ?? { visits: 0, lastVisitMs: 0 };
  existing.visits += 1;
  if (bookingStart > existing.lastVisitMs) existing.lastVisitMs = bookingStart;
  map.set(clientId, existing);
}

function recordBookingLeadTime(booking: BookingDoc, result: BookingsAggregationResult): void {
  if (booking.created <= 0 || booking.start <= booking.created) return;
  const leadDays = (booking.start - booking.created) / DAY_MS;
  if (leadDays <= 180) {
    result.leadTimeSumDays += leadDays;
    result.leadTimeCount += 1;
  }
}

function recordBookingTreatments(
  booking: BookingDoc,
  hours: number,
  treatmentById: Map<string, TreatmentDoc>,
  result: BookingsAggregationResult,
): number {
  const perTreatmentHours =
    booking.treatments.length > 0 ? hours / booking.treatments.length : hours;
  let bookingEstimatedRevenueEur = 0;

  for (const treatmentId of booking.treatments) {
    const treatmentDoc = treatmentById.get(treatmentId);
    const price = treatmentDoc?.price ?? 0;
    bookingEstimatedRevenueEur += price;
    const treatmentHours =
      treatmentDoc && treatmentDoc.averageDuration > 0
        ? treatmentDoc.averageDuration / 60
        : perTreatmentHours;

    const treatmentEntry = result.treatmentStats.get(treatmentId) ?? {
      count: 0,
      estimatedRevenueEur: 0,
      totalHours: 0,
    };
    treatmentEntry.count += 1;
    treatmentEntry.estimatedRevenueEur += price;
    treatmentEntry.totalHours += treatmentHours;
    result.treatmentStats.set(treatmentId, treatmentEntry);

    const categoryKey = treatmentDoc?.type?.trim() || "Otros";
    const categoryEntry = result.categoryStats.get(categoryKey) ?? {
      appointmentsCount: 0,
      estimatedRevenueEur: 0,
      totalHours: 0,
    };
    categoryEntry.appointmentsCount += 1;
    categoryEntry.estimatedRevenueEur += price;
    categoryEntry.totalHours += treatmentHours;
    result.categoryStats.set(categoryKey, categoryEntry);
  }

  return bookingEstimatedRevenueEur;
}

function recordWorkerBooking(
  params: {
    worker: WorkerDoc;
    booking: BookingDoc;
    hours: number;
    clientKey: string;
    estimatedRevenueEur: number;
  },
  workerStats: Map<string, WorkerStatAccumulator>,
): void {
  const entry = workerStats.get(params.worker.id) ?? {
    label: params.worker.label,
    fullName: params.worker.fullName,
    appointmentsCount: 0,
    bookedHours: 0,
    clients: new Set<string>(),
    onlineBookingsCount: 0,
    estimatedRevenueEur: 0,
  };
  entry.appointmentsCount += 1;
  entry.bookedHours += params.hours;
  if (params.clientKey) entry.clients.add(params.clientKey);
  if (params.booking.source === "client") entry.onlineBookingsCount += 1;
  entry.estimatedRevenueEur += params.estimatedRevenueEur;
  workerStats.set(params.worker.id, entry);
}

function recordCurrentBookingIntervals(params: {
  booking: BookingDoc;
  hours: number;
  workerKey: string;
  resolvedCenter: CenterDoc | undefined;
  intervals: BookingIntervalTracker;
}): void {
  const { booking, hours, workerKey, resolvedCenter, intervals } = params;
  if (hours <= 0) return;
  const interval: [number, number] = [booking.start, getBookingEndMs(booking, hours)];
  pushBookingInterval(intervals.currentByWorker, workerKey, interval);
  if (resolvedCenter) {
    pushBookingInterval(
      intervals.currentByCenterWorker,
      `${resolvedCenter.id}::${workerKey}`,
      interval,
    );
  }
}

function recordCurrentPeriodBooking(params: {
  context: FilteredBookingContext;
  clientId: string;
  aggParams: BookingsAggregationParams;
  result: BookingsAggregationResult;
  intervals: BookingIntervalTracker;
}): void {
  const { context, clientId, aggParams, result, intervals } = params;
  const { booking, worker, dateStr, resolvedCenter } = context;
  result.appointmentsCount += 1;
  const hours = getBookingDurationHours(booking);
  result.bookedHours += hours;

  recordCurrentBookingIntervals({
    booking,
    hours,
    workerKey: worker?.id ?? booking.workerId,
    resolvedCenter,
    intervals,
  });

  if (booking.source === "client") result.onlineBookingsCount += 1;
  recordBookingLeadTime(booking, result);

  if (resolvedCenter) {
    const centerStat = aggParams.centerStats.get(resolvedCenter.id);
    if (centerStat) centerStat.appointmentsCount += 1;
  }

  const { key } = getBucketKeyAndLabel(dateStr, aggParams.timeframe.granularity);
  const bucket = aggParams.bucketByKey.get(key);
  if (bucket) bucket.appointmentsCount += 1;

  const clientKey = clientId || booking.email.trim();
  if (clientKey) result.currentClientsSet.add(clientKey);
  if (clientId) recordClientVisit(result.clientPeriodVisits, clientId, booking.start);

  const estimatedRevenueEur = recordBookingTreatments(
    booking,
    hours,
    aggParams.treatmentById,
    result,
  );
  if (worker) {
    recordWorkerBooking(
      { worker, booking, hours, clientKey, estimatedRevenueEur },
      result.workerStats,
    );
  }
}

function recordPreviousPeriodBooking(
  context: FilteredBookingContext,
  clientId: string,
  result: BookingsAggregationResult,
  intervals: BookingIntervalTracker,
): void {
  const { booking, worker } = context;
  result.previousAppointmentsCount += 1;
  const hours = getBookingDurationHours(booking);
  result.previousBookedHours += hours;
  if (hours > 0) {
    const workerKey = worker?.id ?? booking.workerId;
    pushBookingInterval(intervals.previousByWorker, workerKey, [
      booking.start,
      getBookingEndMs(booking, hours),
    ]);
  }
  if (booking.source === "client") result.previousOnlineBookingsCount += 1;
  const clientKey = clientId || booking.email.trim();
  if (clientKey) result.previousClientsSet.add(clientKey);
}

export function aggregateBookings(params: BookingsAggregationParams): BookingsAggregationResult {
  const result = createEmptyBookingsAggregation();
  const intervals = createBookingIntervalTracker();
  const { prevStartMs, rangeStartMs } = params.timeframe;

  for (const raw of params.rawBookings) {
    const context = resolveFilteredBooking(raw, params);
    if (!context) continue;

    const { booking } = context;
    const clientId = booking.clientId?.trim() || "";
    if (clientId) {
      recordClientVisit(result.clientHistoricalVisits, clientId, booking.start);
      if (booking.start < rangeStartMs) result.priorHistoryClients.add(clientId);
    }

    if (booking.start >= prevStartMs && booking.start < rangeStartMs) {
      recordPreviousPeriodBooking(context, clientId, result, intervals);
      continue;
    }

    if (booking.start < rangeStartMs) continue;
    recordCurrentPeriodBooking({ context, clientId, aggParams: params, result, intervals });
  }

  Object.assign(result, computeMergedIntervalTotals(intervals));
  return result;
}
