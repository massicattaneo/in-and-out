import {
  addDaysToDateStr,
  diffCalendarDays,
  getMadridDateStartEndMs,
  roundCurrency,
  type AdminStatisticsOverviewInput,
  type BookingDoc,
  type CalendarDoc,
  type CashDoc,
} from "@in-and-out/domain";
import { sumMergedIntervalHours } from "../adminHr/calendarSchedule.js";
import { resolveDayCalendarSlots } from "../booking.js";

export const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
export const DAY_MS = 24 * 60 * 60 * 1000;

export const ISO_DAY_LABELS: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

const MONTH_SHORT_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

export type StatisticsGranularity = "day" | "week" | "month";

export interface TimelineBucket {
  key: string;
  label: string;
  revenueEur: number;
  appointmentsCount: number;
  salesCount: number;
}

export interface CenterStatAccumulator {
  revenueEur: number;
  salesCount: number;
  appointmentsCount: number;
}

export interface StatisticsTimeframe {
  fromDate: string;
  toDate: string;
  previousFromDate: string;
  previousToDate: string;
  granularity: StatisticsGranularity;
  prevStartMs: number;
  rangeStartMs: number;
  rangeEndMs: number;
  effectiveEndMs: number;
  retentionLookbackStartMs: number;
  nowMs: number;
}

export type CalendarCenterResolver = (dateStr: string, workerIndex: number) => number | undefined;

export function round2(value: number): number {
  return roundCurrency(value);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

export function toIsoWeekday(dayOfWeek: number): number {
  return dayOfWeek === 0 ? 7 : dayOfWeek;
}

export function isClientAppointment(booking: BookingDoc): boolean {
  if (booking.treatments.length > 0) return true;
  if (booking.clientId && booking.clientId.trim().length > 0) return true;
  if (booking.email && booking.email.trim().length > 0) return true;
  return false;
}

export function isRealCashSale(cash: CashDoc): boolean {
  if (cash.amount <= 0) return false;
  if (cash.isDeposit) return false;
  if (cash.description.trim() === BANK_DEPOSIT_DESCRIPTION) return false;
  return true;
}

export function getBookingDurationHours(booking: BookingDoc): number {
  if (booking.end > booking.start) return (booking.end - booking.start) / 3_600_000;
  if (booking.duration > 0) return booking.duration / 60;
  return 0;
}

export interface BookingIntervalTracker {
  currentByWorker: Map<string, Array<[number, number]>>;
  previousByWorker: Map<string, Array<[number, number]>>;
  currentByCenterWorker: Map<string, Array<[number, number]>>;
}

export function createBookingIntervalTracker(): BookingIntervalTracker {
  return {
    currentByWorker: new Map(),
    previousByWorker: new Map(),
    currentByCenterWorker: new Map(),
  };
}

export function pushBookingInterval(
  map: Map<string, Array<[number, number]>>,
  key: string,
  interval: [number, number],
): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(interval);
    return;
  }
  map.set(key, [interval]);
}

export function computeMergedIntervalTotals(tracker: BookingIntervalTracker): {
  mergedBookedHours: number;
  previousMergedBookedHours: number;
  workerMergedBookedHours: Map<string, number>;
  centerMergedBookedHours: Map<string, number>;
} {
  let mergedBookedHours = 0;
  const workerMergedBookedHours = new Map<string, number>();
  for (const [workerId, intervals] of tracker.currentByWorker.entries()) {
    const merged = sumMergedIntervalHours(intervals);
    workerMergedBookedHours.set(workerId, merged);
    mergedBookedHours += merged;
  }

  let previousMergedBookedHours = 0;
  for (const intervals of tracker.previousByWorker.values()) {
    previousMergedBookedHours += sumMergedIntervalHours(intervals);
  }

  const centerMergedBookedHours = new Map<string, number>();
  for (const [centerWorkerKey, intervals] of tracker.currentByCenterWorker.entries()) {
    const centerId = centerWorkerKey.split("::")[0];
    if (!centerId) continue;
    const merged = sumMergedIntervalHours(intervals);
    centerMergedBookedHours.set(centerId, (centerMergedBookedHours.get(centerId) ?? 0) + merged);
  }

  return {
    mergedBookedHours,
    previousMergedBookedHours,
    workerMergedBookedHours,
    centerMergedBookedHours,
  };
}

export function createCalendarCenterResolver(
  calendars: readonly CalendarDoc[],
): CalendarCenterResolver {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr: string, workerIndex: number): number | undefined => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

export function resolveGranularity(spanDays: number): StatisticsGranularity {
  if (spanDays <= 45) return "day";
  if (spanDays <= 185) return "week";
  return "month";
}

export function getWeekStartDateStr(dateStr: string): string {
  const [year, month, dayOfMonth] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, dayOfMonth ?? 1));
  const day = utc.getUTCDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDaysToDateStr(dateStr, diffToMon);
}

export function getBucketKeyAndLabel(
  dateStr: string,
  granularity: StatisticsGranularity,
): { key: string; label: string } {
  if (granularity === "day") {
    const [, month, day] = dateStr.split("-");
    const monthName = MONTH_SHORT_ES[Math.max(0, Number(month) - 1)] ?? month ?? "";
    return { key: dateStr, label: `${Number(day)} ${monthName}` };
  }
  if (granularity === "week") {
    const weekStart = getWeekStartDateStr(dateStr);
    const [, month, day] = weekStart.split("-");
    const monthName = MONTH_SHORT_ES[Math.max(0, Number(month) - 1)] ?? month ?? "";
    return { key: weekStart, label: `Sem ${Number(day)} ${monthName}` };
  }
  const [year, month] = dateStr.split("-");
  const monthName = MONTH_SHORT_ES[Math.max(0, Number(month) - 1)] ?? month ?? "";
  return { key: `${year}-${month}`, label: `${monthName} ${String(year).slice(-2)}` };
}

export function buildEmptyBuckets(
  fromDate: string,
  toDate: string,
  granularity: StatisticsGranularity,
): TimelineBucket[] {
  const bucketsByKey = new Map<string, TimelineBucket>();
  let cursor = fromDate;
  let guard = 0;
  while (cursor <= toDate && guard < 2000) {
    guard += 1;
    const { key, label } = getBucketKeyAndLabel(cursor, granularity);
    if (!bucketsByKey.has(key)) {
      bucketsByKey.set(key, { key, label, revenueEur: 0, appointmentsCount: 0, salesCount: 0 });
    }
    cursor = addDaysToDateStr(cursor, 1);
  }
  return Array.from(bucketsByKey.values());
}

export function buildStatisticsTimeframe(
  input: AdminStatisticsOverviewInput,
  nowMs: number,
): StatisticsTimeframe {
  const spanDays = Math.max(1, diffCalendarDays(input.fromDate, input.toDate) + 1);
  const previousToDate = addDaysToDateStr(input.fromDate, -1);
  const previousFromDate = addDaysToDateStr(previousToDate, -(spanDays - 1));
  const granularity = resolveGranularity(spanDays);
  const prevStartMs = getMadridDateStartEndMs(previousFromDate).startMs;
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;
  const effectiveEndMs = Math.min(rangeEndMs, nowMs);
  const retentionLookbackStartMs = Math.min(prevStartMs, nowMs - 365 * DAY_MS);

  return {
    fromDate: input.fromDate,
    toDate: input.toDate,
    previousFromDate,
    previousToDate,
    granularity,
    prevStartMs,
    rangeStartMs,
    rangeEndMs,
    effectiveEndMs,
    retentionLookbackStartMs,
    nowMs,
  };
}
