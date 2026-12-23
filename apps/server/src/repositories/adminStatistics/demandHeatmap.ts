import {
  adminDemandHeatmapResponseSchema,
  bookingDocSchema,
  calendarDocSchema,
  centerDocSchema,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  treatmentDocSchema,
  workerDocSchema,
  type AdminDemandHeatmapInput,
  type AdminDemandHeatmapResponse,
  type BookingDoc,
  type CalendarDoc,
  type CenterDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  createCalendarCenterResolver,
  getBookingDurationHours,
  isClientAppointment,
  ISO_DAY_LABELS,
  round1,
  round2,
  toIsoWeekday,
  type CalendarCenterResolver,
} from "./periodMetrics.js";

interface HeatmapSnapshot {
  centerById: Map<string, CenterDoc>;
  workerById: Map<string, WorkerDoc>;
  treatmentPriceById: Map<string, number>;
  resolveCenterIndex: CalendarCenterResolver;
  rawBookings: unknown[];
}

interface HeatmapCellAccumulator {
  count: number;
  hours: number;
  estimatedRevenueEur: number;
}

interface HeatmapAxisAccumulator {
  count: number;
  hours: number;
}

interface HeatmapAggregation {
  cellMap: Map<string, HeatmapCellAccumulator>;
  dayTotals: Map<number, HeatmapAxisAccumulator>;
  hourTotals: Map<number, HeatmapAxisAccumulator>;
  totalBookings: number;
  totalHours: number;
  minHour: number;
  maxHour: number;
}

interface HeatmapFilterContext {
  rangeStartMs: number;
  effectiveEndMs: number;
  targetCenterIndex: number | undefined;
  workerFilter: Set<string> | null;
  treatmentFilter: Set<string> | null;
}

async function loadHeatmapSnapshot(
  db: Db,
  rangeStartMs: number,
  effectiveEndMs: number,
): Promise<HeatmapSnapshot> {
  const [rawCenters, rawWorkers, rawTreatments, rawCalendars, rawBookings] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: rangeStartMs, $lte: effectiveEndMs } })
      .toArray(),
  ]);

  const centerById = new Map<string, CenterDoc>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) centerById.set(parsed.data.id, parsed.data);
  }

  const workerById = new Map<string, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerById.set(parsed.data.id, parsed.data);
    workerById.set(String(parsed.data.index), parsed.data);
  }

  const treatmentPriceById = new Map<string, number>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (parsed.success) treatmentPriceById.set(parsed.data.id, parsed.data.price);
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }

  return {
    centerById,
    workerById,
    treatmentPriceById,
    resolveCenterIndex: createCalendarCenterResolver(calendars),
    rawBookings,
  };
}

function matchesWorkerAndTreatmentFilters(
  booking: BookingDoc,
  worker: WorkerDoc | undefined,
  filters: HeatmapFilterContext,
): boolean {
  if (
    filters.workerFilter &&
    !filters.workerFilter.has(booking.workerId) &&
    !(worker && filters.workerFilter.has(worker.id))
  ) {
    return false;
  }
  if (filters.treatmentFilter) {
    const hasMatch = booking.treatments.some((id) => filters.treatmentFilter?.has(id));
    if (!hasMatch) return false;
  }
  return true;
}

function resolveEligibleHeatmapBooking(
  raw: unknown,
  snapshot: HeatmapSnapshot,
  filters: HeatmapFilterContext,
): { booking: BookingDoc; dayOfWeek: number; hour: number } | null {
  const parsed = bookingDocSchema.safeParse(raw);
  if (!parsed.success) return null;
  const booking = parsed.data;
  if (booking.start < filters.rangeStartMs || booking.start > filters.effectiveEndMs) return null;
  if (!isClientAppointment(booking)) return null;

  const worker = snapshot.workerById.get(booking.workerId);
  if (worker?.isWaitingList) return null;
  if (!matchesWorkerAndTreatmentFilters(booking, worker, filters)) return null;

  const madrid = getAdminMadridParts(booking.start);
  if (filters.targetCenterIndex !== undefined) {
    const resolvedCenterIdx =
      worker !== undefined ? snapshot.resolveCenterIndex(madrid.dateStr, worker.index) : undefined;
    if (resolvedCenterIdx !== filters.targetCenterIndex) return null;
  }

  return { booking, dayOfWeek: toIsoWeekday(madrid.dayOfWeek), hour: madrid.hours };
}

function incrementAxisTotal(
  map: Map<number, HeatmapAxisAccumulator>,
  key: number,
  hours: number,
): void {
  const entry = map.get(key) ?? { count: 0, hours: 0 };
  entry.count += 1;
  entry.hours += hours;
  map.set(key, entry);
}

function aggregateHeatmapBookings(
  snapshot: HeatmapSnapshot,
  filters: HeatmapFilterContext,
): HeatmapAggregation {
  const cellMap = new Map<string, HeatmapCellAccumulator>();
  const dayTotals = new Map<number, HeatmapAxisAccumulator>();
  const hourTotals = new Map<number, HeatmapAxisAccumulator>();
  let totalBookings = 0;
  let totalHours = 0;
  let minHour = 9;
  let maxHour = 20;

  for (const raw of snapshot.rawBookings) {
    const resolved = resolveEligibleHeatmapBooking(raw, snapshot, filters);
    if (!resolved) continue;

    const { booking, dayOfWeek, hour } = resolved;
    if (hour < minHour) minHour = hour;
    if (hour > maxHour) maxHour = hour;

    const hours = getBookingDurationHours(booking);
    const estimatedRevenueEur = booking.treatments.reduce(
      (sum, treatmentId) => sum + (snapshot.treatmentPriceById.get(treatmentId) ?? 0),
      0,
    );

    totalBookings += 1;
    totalHours += hours;

    const cellKey = `${dayOfWeek}:${hour}`;
    const cell = cellMap.get(cellKey) ?? { count: 0, hours: 0, estimatedRevenueEur: 0 };
    cell.count += 1;
    cell.hours += hours;
    cell.estimatedRevenueEur += estimatedRevenueEur;
    cellMap.set(cellKey, cell);

    incrementAxisTotal(dayTotals, dayOfWeek, hours);
    incrementAxisTotal(hourTotals, hour, hours);
  }

  return { cellMap, dayTotals, hourTotals, totalBookings, totalHours, minHour, maxHour };
}

function buildHoursRange(minHour: number, maxHour: number): number[] {
  const hoursList: number[] = [];
  for (let hour = minHour; hour <= maxHour; hour += 1) {
    hoursList.push(hour);
  }
  return hoursList;
}

function buildHeatmapCells(
  hoursList: readonly number[],
  cellMap: Map<string, HeatmapCellAccumulator>,
  totalBookings: number,
): AdminDemandHeatmapResponse["cells"] {
  const cells: AdminDemandHeatmapResponse["cells"] = [];
  for (let day = 1; day <= 7; day += 1) {
    for (const hour of hoursList) {
      const stat = cellMap.get(`${day}:${hour}`);
      const count = stat?.count ?? 0;
      cells.push({
        dayOfWeek: day,
        hour,
        count,
        hours: round1(stat?.hours ?? 0),
        estimatedRevenueEur: round2(stat?.estimatedRevenueEur ?? 0),
        sharePct: totalBookings > 0 ? round1((count / totalBookings) * 100) : 0,
      });
    }
  }
  return cells;
}

function buildHeatmapDaySummaries(
  dayTotals: Map<number, HeatmapAxisAccumulator>,
  totalBookings: number,
): AdminDemandHeatmapResponse["byDay"] {
  return [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const stat = dayTotals.get(day) ?? { count: 0, hours: 0 };
    return {
      dayOfWeek: day,
      dayLabel: ISO_DAY_LABELS[day] ?? String(day),
      count: stat.count,
      hours: round1(stat.hours),
      sharePct: totalBookings > 0 ? round1((stat.count / totalBookings) * 100) : 0,
    };
  });
}

function buildHeatmapHourSummaries(
  hoursList: readonly number[],
  hourTotals: Map<number, HeatmapAxisAccumulator>,
  totalBookings: number,
): AdminDemandHeatmapResponse["byHour"] {
  return hoursList.map((hour) => {
    const stat = hourTotals.get(hour) ?? { count: 0, hours: 0 };
    return {
      hour,
      count: stat.count,
      hours: round1(stat.hours),
      sharePct: totalBookings > 0 ? round1((stat.count / totalBookings) * 100) : 0,
    };
  });
}

function toHeatmapSlotInsight(cell: AdminDemandHeatmapResponse["cells"][number] | null) {
  if (!cell) return null;
  return {
    dayOfWeek: cell.dayOfWeek,
    dayLabel: ISO_DAY_LABELS[cell.dayOfWeek] ?? String(cell.dayOfWeek),
    hour: cell.hour,
    count: cell.count,
    sharePct: cell.sharePct,
  };
}

function buildHeatmapInsights(
  cells: readonly AdminDemandHeatmapResponse["cells"][number][],
  byDay: readonly AdminDemandHeatmapResponse["byDay"][number][],
  totalBookings: number,
): AdminDemandHeatmapResponse["insights"] {
  const nonZeroCells = cells.filter((cell) => cell.count > 0);
  const peakCell =
    nonZeroCells.length > 0
      ? nonZeroCells.reduce((best, cur) => (cur.count > best.count ? cur : best), nonZeroCells[0]!)
      : null;

  const weekdayNonZero = nonZeroCells.filter((cell) => cell.dayOfWeek >= 1 && cell.dayOfWeek <= 5);
  const quietPool = weekdayNonZero.length > 0 ? weekdayNonZero : nonZeroCells;
  const quietCell =
    quietPool.length > 1
      ? quietPool.reduce((low, cur) => (cur.count < low.count ? cur : low), quietPool[0]!)
      : null;

  const busiestDay =
    totalBookings > 0 && byDay.length > 0
      ? byDay.reduce((best, cur) => (cur.count > best.count ? cur : best), byDay[0]!)
      : null;

  return {
    peakSlot: toHeatmapSlotInsight(peakCell),
    quietestActiveSlot: toHeatmapSlotInsight(quietCell),
    busiestDay: busiestDay && busiestDay.count > 0 ? busiestDay : null,
  };
}

export async function getAdminDemandHeatmap(
  db: Db,
  input: AdminDemandHeatmapInput,
  nowMs = Date.now(),
): Promise<AdminDemandHeatmapResponse> {
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;
  const effectiveEndMs = Math.min(rangeEndMs, nowMs);

  const snapshot = await loadHeatmapSnapshot(db, rangeStartMs, effectiveEndMs);
  const filters: HeatmapFilterContext = {
    rangeStartMs,
    effectiveEndMs,
    targetCenterIndex: input.centerId ? snapshot.centerById.get(input.centerId)?.index : undefined,
    workerFilter: input.workerIds && input.workerIds.length > 0 ? new Set(input.workerIds) : null,
    treatmentFilter:
      input.treatmentIds && input.treatmentIds.length > 0 ? new Set(input.treatmentIds) : null,
  };

  const aggregated = aggregateHeatmapBookings(snapshot, filters);
  const hoursList = buildHoursRange(aggregated.minHour, aggregated.maxHour);
  const cells = buildHeatmapCells(hoursList, aggregated.cellMap, aggregated.totalBookings);
  const byDay = buildHeatmapDaySummaries(aggregated.dayTotals, aggregated.totalBookings);
  const byHour = buildHeatmapHourSummaries(
    hoursList,
    aggregated.hourTotals,
    aggregated.totalBookings,
  );

  return adminDemandHeatmapResponseSchema.parse({
    totalBookings: aggregated.totalBookings,
    totalHours: round1(aggregated.totalHours),
    hours: hoursList,
    cells,
    byDay,
    byHour,
    insights: buildHeatmapInsights(cells, byDay, aggregated.totalBookings),
  });
}
