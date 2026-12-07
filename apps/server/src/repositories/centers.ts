import {
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  desktopCenterSchema,
  publicCenterSchema,
  type CenterDayHours,
  type CenterDoc,
  type DesktopCenter,
  type PublicCenter,
  type PublicCenterClosure,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Formats a decimal hour (e.g. `9.5`) into `HH:MM` (`"09:30"`). */
export function formatDecimalHour(decimalHour: number): string {
  const wholeHours = Math.floor(decimalHour);
  const minutes = Math.round((decimalHour - wholeHours) * 60);
  const adjustedHours = minutes === 60 ? wholeHours + 1 : wholeHours;
  const adjustedMinutes = minutes === 60 ? 0 : minutes;
  return `${String(adjustedHours).padStart(2, "0")}:${String(adjustedMinutes).padStart(2, "0")}`;
}

export async function deriveWeeklyHoursByCenter(
  db: Db,
  nowMs = Date.now(),
): Promise<Map<number, CenterDayHours[]>> {
  const result = new Map<number, CenterDayHours[]>();
  const calendarsCol = db.collection("calendars");

  let rawCalendar = await calendarsCol
    .find({ from: { $lte: nowMs }, to: { $gte: nowMs } })
    .sort({ from: -1 })
    .limit(1)
    .next();

  if (!rawCalendar) {
    rawCalendar = await calendarsCol.find({}).sort({ from: -1 }).limit(1).next();
  }

  if (!rawCalendar) return result;

  const parsed = calendarDocSchema.safeParse(rawCalendar);
  if (!parsed.success || parsed.data.weeks.length === 0) return result;

  const calendar = parsed.data;
  const elapsedWeeks = Math.max(0, Math.floor((nowMs - calendar.from) / WEEK_MS));
  const weekIndex = elapsedWeeks % calendar.weeks.length;
  const activeWeek = calendar.weeks[weekIndex];
  if (!activeWeek) return result;

  for (const [dayOfWeek, slots] of activeWeek.days.entries()) {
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
