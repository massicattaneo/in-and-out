import {
  addDaysToDateStr,
  closureDocSchema,
  getAdminMadridParts,
  toMadridClosureDateSpan,
  worktimeDocSchema,
  type CalendarDoc,
  type ClosureDoc,
  type WorkerDoc,
  type WorktimeDoc,
} from "@in-and-out/domain";
import { madridLocalToUtcMs, resolveDayCalendarSlots } from "./booking.js";

const MAX_ENUMERATED_DAYS = 2000;

export interface RangeClosureSets {
  workerOffDays: Set<string>;
  centerClosedDays: Set<string>;
}

export interface ResolvedShiftEntry {
  worker: WorkerDoc;
  centerIndex: number;
  netHours: number;
}

export function enumerateIsoDates(fromDate: string, toDate: string): string[] {
  if (toDate < fromDate) return [];
  const dates: string[] = [];
  let cursor = fromDate;
  let guard = 0;
  while (cursor <= toDate && guard < MAX_ENUMERATED_DAYS) {
    guard += 1;
    dates.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
  }
  return dates;
}

function addPrefixedDates(target: Set<string>, prefix: number, dates: readonly string[]): void {
  for (const d of dates) target.add(`${prefix}:${d}`);
}

function isPersonalOffClosure(closure: ClosureDoc): boolean {
  return (
    closure.type === "exception" || (closure.type === "holiday" && closure.status === "accepted")
  );
}

function isCenterClosedClosure(closure: ClosureDoc): boolean {
  return closure.type === "bankHoliday" || closure.type === "closure";
}

function recordClosureDates(
  closure: ClosureDoc,
  ctx: {
    fromDate: string;
    toDate: string;
    workerOffDays: Set<string>;
    centerClosedDays: Set<string>;
  },
): void {
  const span = toMadridClosureDateSpan(closure.from, closure.to);
  if (span.toDate < ctx.fromDate || span.fromDate > ctx.toDate) return;

  const clampedFrom = span.fromDate < ctx.fromDate ? ctx.fromDate : span.fromDate;
  const clampedTo = span.toDate > ctx.toDate ? ctx.toDate : span.toDate;
  const dates = enumerateIsoDates(clampedFrom, clampedTo);

  if (isPersonalOffClosure(closure) && closure.workerIndex !== undefined) {
    addPrefixedDates(ctx.workerOffDays, closure.workerIndex, dates);
    return;
  }
  if (isCenterClosedClosure(closure) && closure.centerIndex !== undefined) {
    addPrefixedDates(ctx.centerClosedDays, closure.centerIndex, dates);
  }
}

export function collectClosuresForRange(
  rawClosures: readonly unknown[],
  fromDate: string,
  toDate: string,
): RangeClosureSets {
  const workerOffDays = new Set<string>();
  const centerClosedDays = new Set<string>();
  if (toDate < fromDate) return { workerOffDays, centerClosedDays };

  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    recordClosureDates(parsed.data, { fromDate, toDate, workerOffDays, centerClosedDays });
  }

  return { workerOffDays, centerClosedDays };
}

export function collectParsedClosuresForRange(
  closures: readonly ClosureDoc[],
  fromDate: string,
  toDate: string,
): RangeClosureSets {
  const workerOffDays = new Set<string>();
  const centerClosedDays = new Set<string>();
  if (toDate < fromDate) return { workerOffDays, centerClosedDays };

  for (const closure of closures) {
    recordClosureDates(closure, { fromDate, toDate, workerOffDays, centerClosedDays });
  }
  return { workerOffDays, centerClosedDays };
}

export function computeWorktimeEffectiveHours(wt: WorktimeDoc, effectiveEndMs: number): number {
  const clampedTo = Math.min(wt.to, effectiveEndMs);
  if (clampedTo <= wt.from) return 0;
  return (clampedTo - wt.from) / 3_600_000;
}

export function computeSlotElapsedHours(
  dateStr: string,
  slot: { from: number; to: number },
  todayStr: string,
  effectiveEndMs: number,
): number {
  if (slot.to <= slot.from) return 0;
  if (dateStr < todayStr) return slot.to - slot.from;
  if (dateStr > todayStr) return 0;
  const fromMs = madridLocalToUtcMs(dateStr, slot.from);
  const toMs = Math.min(madridLocalToUtcMs(dateStr, slot.to), effectiveEndMs);
  return toMs > fromMs ? (toMs - fromMs) / 3_600_000 : 0;
}

export function applyWorkerDayBreakDeduction(
  rawByWorker: ReadonlyMap<number, ReadonlyMap<number, number>>,
  workerByIndex: ReadonlyMap<number, WorkerDoc>,
): ResolvedShiftEntry[] {
  const resolved: ResolvedShiftEntry[] = [];

  for (const [workerIndex, centerHours] of rawByWorker.entries()) {
    const worker = workerByIndex.get(workerIndex);
    if (!worker) continue;

    let totalRaw = 0;
    for (const h of centerHours.values()) totalRaw += h;
    if (totalRaw <= 0) continue;

    const breakDeduction = totalRaw >= 6 ? worker.breakTimeDuration : 0;
    const netTotal = Math.max(0, totalRaw - breakDeduction);
    const ratio = netTotal / totalRaw;

    for (const [centerIndex, rawHours] of centerHours.entries()) {
      const netHours = rawHours * ratio;
      if (netHours > 0) resolved.push({ worker, centerIndex, netHours });
    }
  }

  return resolved;
}

export function resolveDayCalendarFallbackEntries(params: {
  dateStr: string;
  todayStr: string;
  effectiveEndMs: number;
  calendars: readonly CalendarDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  closures: RangeClosureSets;
  worktimeDaysWithRecords: ReadonlySet<string>;
  matchesWorker: (worker: WorkerDoc | undefined) => boolean;
  targetCenterIndex: number | undefined;
}): ResolvedShiftEntry[] {
  const { dateStr, todayStr, effectiveEndMs, calendars, workerByIndex, closures } = params;
  const slots = resolveDayCalendarSlots(calendars, dateStr);
  const rawByWorker = new Map<number, Map<number, number>>();

  for (const slot of slots) {
    if (params.targetCenterIndex !== undefined && slot.centerIndex !== params.targetCenterIndex) {
      continue;
    }
    const worker = workerByIndex.get(slot.workerIndex);
    if (!params.matchesWorker(worker)) continue;
    if (params.worktimeDaysWithRecords.has(`${slot.workerIndex}:${dateStr}`)) continue;
    if (closures.workerOffDays.has(`${slot.workerIndex}:${dateStr}`)) continue;
    if (closures.centerClosedDays.has(`${slot.centerIndex}:${dateStr}`)) continue;

    const hours = computeSlotElapsedHours(dateStr, slot, todayStr, effectiveEndMs);
    if (hours <= 0) continue;

    const centerMap = rawByWorker.get(slot.workerIndex) ?? new Map<number, number>();
    centerMap.set(slot.centerIndex, (centerMap.get(slot.centerIndex) ?? 0) + hours);
    rawByWorker.set(slot.workerIndex, centerMap);
  }

  return applyWorkerDayBreakDeduction(rawByWorker, workerByIndex);
}

function accumulateDailyWorktimes(params: {
  rawWorktimes: readonly unknown[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  nowMs: number;
  hoursByDate: Map<string, number>;
  worktimeDaysWithRecords: Set<string>;
}): void {
  for (const raw of params.rawWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const wt = parsed.data;
    if (wt.from > params.nowMs) continue;

    const worker = params.workerByIndex.get(wt.workerIndex);
    if (!worker || worker.isWaitingList) continue;

    const dateStr = getAdminMadridParts(wt.from).dateStr;
    params.worktimeDaysWithRecords.add(`${wt.workerIndex}:${dateStr}`);
    if (wt.status !== "worked" && wt.status !== "pending") continue;

    const hours = computeWorktimeEffectiveHours(wt, params.nowMs);
    if (hours > 0) {
      params.hoursByDate.set(dateStr, (params.hoursByDate.get(dateStr) ?? 0) + hours);
    }
  }
}

function accumulateDailyCalendarFallback(params: {
  span: { fromDate: string; toDate: string };
  todayStr: string;
  nowMs: number;
  calendars: readonly CalendarDoc[];
  closures: readonly ClosureDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  worktimeDaysWithRecords: ReadonlySet<string>;
  hoursByDate: Map<string, number>;
}): void {
  const endDate = params.span.toDate > params.todayStr ? params.todayStr : params.span.toDate;
  const closureSets = collectParsedClosuresForRange(params.closures, params.span.fromDate, endDate);
  const isActiveStaff = (worker: WorkerDoc | undefined): boolean =>
    Boolean(worker && !worker.isWaitingList);

  for (const dateStr of enumerateIsoDates(params.span.fromDate, endDate)) {
    const entries = resolveDayCalendarFallbackEntries({
      dateStr,
      todayStr: params.todayStr,
      effectiveEndMs: params.nowMs,
      calendars: params.calendars,
      workerByIndex: params.workerByIndex,
      closures: closureSets,
      worktimeDaysWithRecords: params.worktimeDaysWithRecords,
      matchesWorker: isActiveStaff,
      targetCenterIndex: undefined,
    });
    for (const entry of entries) {
      params.hoursByDate.set(dateStr, (params.hoursByDate.get(dateStr) ?? 0) + entry.netHours);
    }
  }
}

/**
 * Computes total team shift hours keyed by Madrid ISO date (`YYYY-MM-DD`) across the given date spans,
 * prioritizing `worktime` (`worked` + `pending`, with `not-worked` suppressing fallback) and
 * automatically falling back to planned `calendars` minus `closures` and breaks.
 */
export function computeDailyTeamShiftHours(params: {
  rawWorktimes: readonly unknown[];
  closures: readonly ClosureDoc[];
  calendars: readonly CalendarDoc[];
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  spans: ReadonlyArray<{ fromDate: string; toDate: string }>;
  todayStr: string;
  nowMs: number;
}): Map<string, number> {
  const hoursByDate = new Map<string, number>();
  const worktimeDaysWithRecords = new Set<string>();

  accumulateDailyWorktimes({
    rawWorktimes: params.rawWorktimes,
    workerByIndex: params.workerByIndex,
    nowMs: params.nowMs,
    hoursByDate,
    worktimeDaysWithRecords,
  });

  if (params.calendars.length === 0) return hoursByDate;

  for (const span of params.spans) {
    accumulateDailyCalendarFallback({
      span,
      todayStr: params.todayStr,
      nowMs: params.nowMs,
      calendars: params.calendars,
      closures: params.closures,
      workerByIndex: params.workerByIndex,
      worktimeDaysWithRecords,
      hoursByDate,
    });
  }

  return hoursByDate;
}
