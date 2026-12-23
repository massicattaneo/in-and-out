import {
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  desktopCenterSchema,
  diffIsoDays,
  publicCenterSchema,
  type CalendarDoc,
  type CenterDayHours,
  type CenterDoc,
  type ClosureDoc,
  type DesktopCenter,
  type PublicCenter,
  type PublicCenterClosure,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { dateRangeOverlaps, getMadridDateParts, getMadridDayRange } from "./booking.js";

interface CurrentWeekDay {
  dayOfWeek: number;
  dateStr: string;
  dayStartMs: number;
  dayEndMs: number;
}

interface ShiftSlotLike {
  centerIndex: number;
  workerIndex: number;
  from: number;
  to: number;
}

/** Formats a decimal hour (e.g. `9.5`) into `HH:MM` (`"09:30"`). */
export function formatDecimalHour(decimalHour: number): string {
  const wholeHours = Math.floor(decimalHour);
  const minutes = Math.round((decimalHour - wholeHours) * 60);
  const adjustedHours = minutes === 60 ? wholeHours + 1 : wholeHours;
  const adjustedMinutes = minutes === 60 ? 0 : minutes;
  return `${String(adjustedHours).padStart(2, "0")}:${String(adjustedMinutes).padStart(2, "0")}`;
}

function getMadridWeekMondayIso(timestampMs: number): string {
  const { year, month, day, dayOfWeek } = getMadridDateParts(timestampMs);
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  return new Date(Date.UTC(year, month - 1, day - mondayOffset)).toISOString().slice(0, 10);
}

function buildCurrentMadridWeekDays(nowMs: number): CurrentWeekDay[] {
  const { year, month, day, dayOfWeek } = getMadridDateParts(nowMs);
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const days: CurrentWeekDay[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const candidateUtc = new Date(Date.UTC(year, month - 1, day - mondayOffset + offset));
    const dateStr = candidateUtc.toISOString().slice(0, 10);
    const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
    days.push({
      dayOfWeek: candidateUtc.getUTCDay(),
      dateStr,
      dayStartMs,
      dayEndMs,
    });
  }

  return days;
}

function selectCurrentWeekSlots(calendar: CalendarDoc, currentWeekMonday: string) {
  const calendarStartMonday = getMadridWeekMondayIso(calendar.from);
  const daysElapsed = diffIsoDays(calendarStartMonday, currentWeekMonday);
  const weekIndex = Math.max(0, Math.floor(daysElapsed / 7)) % calendar.weeks.length;
  return calendar.weeks[weekIndex] ?? null;
}

function isEffectiveWorkerClosure(closure: ClosureDoc): boolean {
  if (closure.workerIndex === undefined) return false;
  if (closure.type === "exception") return true;
  return closure.type === "holiday" && closure.status === "accepted";
}

function collectClosedWorkersForDay(
  workerClosures: readonly ClosureDoc[],
  day: CurrentWeekDay,
): Set<number> {
  const closedWorkers = new Set<number>();
  for (const closure of workerClosures) {
    if (closure.workerIndex === undefined) continue;
    if (!dateRangeOverlaps(day.dayStartMs, day.dayEndMs + 1, closure.from, closure.to + 1)) {
      continue;
    }
    closedWorkers.add(closure.workerIndex);
  }
  return closedWorkers;
}

function resolveEffectiveDaySlots(
  regularSlots: readonly ShiftSlotLike[],
  calendar: CalendarDoc,
  day: CurrentWeekDay,
  workerClosures: readonly ClosureDoc[],
): ShiftSlotLike[] {
  const dayExceptions = calendar.exceptions.filter(
    (exc) => getMadridDateParts(exc.timestamp).dateStr === day.dateStr,
  );
  const overriddenWorkers = new Set(dayExceptions.map((exc) => exc.workerIndex));
  const mergedSlots: ShiftSlotLike[] = [
    ...regularSlots.filter((slot) => !overriddenWorkers.has(slot.workerIndex)),
    ...dayExceptions,
  ];
  const closedWorkers = collectClosedWorkersForDay(workerClosures, day);
  return mergedSlots.filter((slot) => slot.to > slot.from && !closedWorkers.has(slot.workerIndex));
}

function accumulateDayCenterBounds(
  slots: readonly ShiftSlotLike[],
  dayOfWeek: number,
  result: Map<number, CenterDayHours[]>,
): void {
  const boundsByCenter = new Map<number, { minFrom: number; maxTo: number }>();

  for (const slot of slots) {
    const existing = boundsByCenter.get(slot.centerIndex);
    if (!existing) {
      boundsByCenter.set(slot.centerIndex, { minFrom: slot.from, maxTo: slot.to });
    } else {
      existing.minFrom = Math.min(existing.minFrom, slot.from);
      existing.maxTo = Math.max(existing.maxTo, slot.to);
    }
  }

  for (const [centerIndex, bounds] of boundsByCenter.entries()) {
    const entries = result.get(centerIndex) ?? [];
    entries.push({
      dayOfWeek,
      open: formatDecimalHour(bounds.minFrom),
      close: formatDecimalHour(bounds.maxTo),
    });
    result.set(centerIndex, entries);
  }
}

async function fetchWeekWorkerClosures(
  db: Db,
  weekStartMs: number,
  weekEndMs: number,
): Promise<ClosureDoc[]> {
  const rawClosures = await db
    .collection("closures")
    .find({
      workerIndex: { $exists: true },
      from: { $lte: weekEndMs },
      to: { $gte: weekStartMs },
    })
    .toArray();

  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success && isEffectiveWorkerClosure(parsed.data)) {
      closures.push(parsed.data);
    }
  }
  return closures;
}

async function fetchActiveCalendar(db: Db, nowMs: number): Promise<CalendarDoc | null> {
  const rawCalendar = await db
    .collection("calendars")
    .find({ from: { $lte: nowMs }, to: { $gte: nowMs } })
    .sort({ from: -1 })
    .limit(1)
    .next();

  if (!rawCalendar) return null;

  const parsed = calendarDocSchema.safeParse(rawCalendar);
  if (!parsed.success || parsed.data.weeks.length === 0) return null;

  const calendar = parsed.data;
  if (calendar.from > nowMs || calendar.to < nowMs) return null;
  return calendar;
}

/**
 * Derives opening hours strictly from the current Madrid week of the active calendar,
 * applying only current-week exceptions and accepted worker absences without merging prior weeks.
 */
export async function deriveWeeklyHoursByCenter(
  db: Db,
  nowMs = Date.now(),
): Promise<Map<number, CenterDayHours[]>> {
  const result = new Map<number, CenterDayHours[]>();
  const calendar = await fetchActiveCalendar(db, nowMs);
  if (!calendar) return result;

  const weekDays = buildCurrentMadridWeekDays(nowMs);
  const firstDay = weekDays[0];
  const lastDay = weekDays[6];
  if (!firstDay || !lastDay) return result;

  const activeWeek = selectCurrentWeekSlots(calendar, firstDay.dateStr);
  if (!activeWeek) return result;

  const workerClosures = await fetchWeekWorkerClosures(db, firstDay.dayStartMs, lastDay.dayEndMs);

  for (const day of weekDays) {
    const regularSlots = activeWeek.days[day.dayOfWeek] ?? [];
    const effectiveSlots = resolveEffectiveDaySlots(regularSlots, calendar, day, workerClosures);
    accumulateDayCenterBounds(effectiveSlots, day.dayOfWeek, result);
  }

  for (const entries of result.values()) {
    entries.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }

  return result;
}

/** Fetches and validates active physical beauty center documents from MongoDB. */
export async function fetchActivePhysicalCenters(db: Db): Promise<CenterDoc[]> {
  const rawCenters = await db
    .collection("centers")
    .find({ closed: false, physical: true })
    .sort({ index: 1 })
    .toArray();

  return rawCenters.map((raw) => centerDocSchema.parse(raw));
}

export interface StudioClosureRecord extends PublicCenterClosure {
  centerIndex?: number;
}

function toMadridClosureDateRange(fromMs: number, toMs: number): { from: string; to: string } {
  const fromStr = getMadridDateParts(fromMs).dateStr;
  const toParts = getMadridDateParts(toMs);
  const effectiveToMs =
    toMs > fromMs && toParts.hours === 0 && toParts.minutes === 0 && toParts.seconds === 0
      ? toMs - 1
      : toMs;
  const toStr = getMadridDateParts(effectiveToMs).dateStr;
  return {
    from: fromStr,
    to: toStr >= fromStr ? toStr : fromStr,
  };
}

/** Fetches active and upcoming studio-level closures (`bankHoliday` / `closure`) from MongoDB. */
export async function fetchStudioClosures(
  db: Db,
  nowMs = Date.now(),
): Promise<StudioClosureRecord[]> {
  const todayStr = getMadridDateParts(nowMs).dateStr;
  const { dayStartMs } = getMadridDayRange(todayStr);

  const rawClosures = await db
    .collection("closures")
    .find({
      type: { $in: ["bankHoliday", "closure"] },
      to: { $gte: dayStartMs },
    })
    .toArray();

  const records: StudioClosureRecord[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const doc = parsed.data;
    if (doc.type !== "bankHoliday" && doc.type !== "closure") continue;
    if (doc.workerIndex !== undefined) continue;
    const { from, to } = toMadridClosureDateRange(doc.from, doc.to);
    records.push({
      centerIndex: doc.centerIndex,
      from,
      to,
      type: doc.type,
      description: doc.description.trim(),
    });
  }
  return records;
}

function projectCenterWithSchedule(
  center: CenterDoc,
  hoursByCenter: ReadonlyMap<number, CenterDayHours[]>,
  closures: readonly StudioClosureRecord[],
) {
  const matchingClosures: PublicCenterClosure[] = closures
    .filter((c) => c.centerIndex === undefined || c.centerIndex === center.index)
    .map(({ from, to, type, description }) => ({ from, to, type, description }));

  return {
    ...center,
    weeklyHours: hoursByCenter.get(center.index) ?? [],
    ...(matchingClosures.length > 0 ? { closures: matchingClosures } : {}),
  };
}

/** Projects center documents, derived weekly hours, and studio closures into public DTOs. */
export function buildPublicCenters(
  centers: readonly CenterDoc[],
  hoursByCenter: ReadonlyMap<number, CenterDayHours[]>,
  closures: readonly StudioClosureRecord[] = [],
): PublicCenter[] {
  return centers.map((center) =>
    publicCenterSchema.parse(projectCenterWithSchedule(center, hoursByCenter, closures)),
  );
}

/** Projects center documents, derived weekly hours, and studio closures into desktop staff DTOs. */
export function buildDesktopCenters(
  centers: readonly CenterDoc[],
  hoursByCenter: ReadonlyMap<number, CenterDayHours[]>,
  closures: readonly StudioClosureRecord[] = [],
): DesktopCenter[] {
  return centers.map((center) =>
    desktopCenterSchema.parse(projectCenterWithSchedule(center, hoursByCenter, closures)),
  );
}

/** Fetches active physical beauty centers from MongoDB with derived weekly opening hours and closures. */
export async function listPublicCenters(db: Db, nowMs = Date.now()): Promise<PublicCenter[]> {
  const [centers, hoursByCenter, closures] = await Promise.all([
    fetchActivePhysicalCenters(db),
    deriveWeeklyHoursByCenter(db, nowMs),
    fetchStudioClosures(db, nowMs),
  ]);

  return buildPublicCenters(centers, hoursByCenter, closures);
}
