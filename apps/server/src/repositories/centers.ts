import {
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  desktopCenterSchema,
  publicCenterSchema,
  type CalendarDoc,
  type CenterDayHours,
  type CenterDoc,
  type DesktopCenter,
  type PublicCenter,
  type PublicCenterClosure,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";

interface ShiftSlotLike {
  centerIndex: number;
  workerIndex: number;
  from: number;
  to: number;
}

interface CenterDayBounds {
  centerIndex: number;
  dayOfWeek: number;
  minFrom: number;
  maxTo: number;
}

/** Formats a decimal hour (e.g. `9.5`) into `HH:MM` (`"09:30"`). */
export function formatDecimalHour(decimalHour: number): string {
  const wholeHours = Math.floor(decimalHour);
  const minutes = Math.round((decimalHour - wholeHours) * 60);
  const adjustedHours = minutes === 60 ? wholeHours + 1 : wholeHours;
  const adjustedMinutes = minutes === 60 ? 0 : minutes;
  return `${String(adjustedHours).padStart(2, "0")}:${String(adjustedMinutes).padStart(2, "0")}`;
}

function accumulateSlotBounds(
  boundsByCenterAndDay: Map<string, CenterDayBounds>,
  dayOfWeek: number,
  slots: readonly ShiftSlotLike[],
): void {
  for (const slot of slots) {
    if (slot.to <= slot.from) continue;
    const key = `${slot.centerIndex}:${dayOfWeek}`;
    const existing = boundsByCenterAndDay.get(key);
    if (!existing) {
      boundsByCenterAndDay.set(key, {
        centerIndex: slot.centerIndex,
        dayOfWeek,
        minFrom: slot.from,
        maxTo: slot.to,
      });
    } else {
      existing.minFrom = Math.min(existing.minFrom, slot.from);
      existing.maxTo = Math.max(existing.maxTo, slot.to);
    }
  }
}

function buildWeeklyHoursMap(
  boundsByCenterAndDay: ReadonlyMap<string, CenterDayBounds>,
): Map<number, CenterDayHours[]> {
  const result = new Map<number, CenterDayHours[]>();

  for (const bounds of boundsByCenterAndDay.values()) {
    const entries = result.get(bounds.centerIndex) ?? [];
    entries.push({
      dayOfWeek: bounds.dayOfWeek,
      open: formatDecimalHour(bounds.minFrom),
      close: formatDecimalHour(bounds.maxTo),
    });
    result.set(bounds.centerIndex, entries);
  }

  for (const entries of result.values()) {
    entries.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }

  return result;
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
 * Derives weekly opening hours from the active calendar by taking the widest
 * `[min(from), max(to)]` boundaries per center and weekday across all scheduled
 * weeks, ignoring schedule exceptions and individual worker absences.
 */
export async function deriveWeeklyHoursByCenter(
  db: Db,
  nowMs = Date.now(),
): Promise<Map<number, CenterDayHours[]>> {
  const calendar = await fetchActiveCalendar(db, nowMs);
  if (!calendar) return new Map<number, CenterDayHours[]>();

  const boundsByCenterAndDay = new Map<string, CenterDayBounds>();
  for (const week of calendar.weeks) {
    for (const [dayOfWeek, slots] of week.days.entries()) {
      accumulateSlotBounds(boundsByCenterAndDay, dayOfWeek, slots);
    }
  }

  return buildWeeklyHoursMap(boundsByCenterAndDay);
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
