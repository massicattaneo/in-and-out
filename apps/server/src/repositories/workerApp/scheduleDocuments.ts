import {
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  workerHolidayDocSchema,
  type BookingDoc,
  type CalendarDoc,
  type CenterDoc,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerCenterBadge,
  type WorkerDayStatus,
  type WorkerDoc,
  type WorkerHolidayLedgerEntry,
  type WorkerProfile,
  type WorkerShiftSlot,
} from "@in-and-out/domain";
import { ObjectId, type Filter } from "mongodb";
import { resolveDayCalendarSlots } from "../booking.js";

export interface ResolvedWorkerDaySchedule {
  dayStatus: WorkerDayStatus;
  center: WorkerCenterBadge | null;
  slots: WorkerShiftSlot[];
  closureDescription: string | null;
}

export function buildIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const trimmed = id.trim();
  const candidates: Array<string | ObjectId> = [trimmed];
  if (ObjectId.isValid(trimmed)) {
    candidates.push(new ObjectId(trimmed));
  }
  return candidates.length === 1 ? { _id: trimmed } : { _id: { $in: candidates } };
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

export function formatDecimalHour(decimalHour: number): string {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatMadridTime(timestampMs: number): string {
  const parts = getAdminMadridParts(timestampMs);
  return `${String(parts.hours).padStart(2, "0")}:${String(parts.minutes).padStart(2, "0")}`;
}

export function formatSpanishDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function createCalendarCenterResolver(
  calendars: readonly CalendarDoc[],
): ResolveWorkerCenterForDate {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr, _dayOfWeek, _dayMiddayMs, workerIndex) => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

export function toWorkerProfile(worker: WorkerDoc): WorkerProfile {
  return {
    _id: worker._id,
    id: worker.id,
    index: worker.index,
    label: worker.label,
    fullName: worker.fullName,
    email: worker.email ?? "",
    photo: worker.photo ?? "",
    autoAcceptHours: Boolean(worker.autoAcceptHours),
  };
}

export function toCenterBadge(center: CenterDoc): WorkerCenterBadge {
  return {
    index: center.index,
    id: center.id,
    label: center.label,
    color: center.color,
    address: center.address,
  };
}

export function isClientAppointment(booking: BookingDoc): boolean {
  if (booking.treatments.length > 0) return true;
  if (booking.clientId && booking.clientId.trim().length > 0) return true;
  if (booking.email && booking.email.trim().length > 0) return true;
  return false;
}

export function parseCalendars(rawDocs: readonly unknown[]): CalendarDoc[] {
  const out: CalendarDoc[] = [];
  for (const raw of rawDocs) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export function parseClosures(rawDocs: readonly unknown[]): ClosureDoc[] {
  const out: ClosureDoc[] = [];
  for (const raw of rawDocs) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export function parseCentersByIndex(rawDocs: readonly unknown[]): Map<number, CenterDoc> {
  const map = new Map<number, CenterDoc>();
  for (const raw of rawDocs) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) {
      map.set(parsed.data.index, parsed.data);
    }
  }
  return map;
}

export function parseLedgerEntries(rawDocs: readonly unknown[]): WorkerHolidayLedgerEntry[] {
  const out: WorkerHolidayLedgerEntry[] = [];
  for (const raw of rawDocs) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    out.push({
      id: parsed.data._id,
      workerIndex: parsed.data.workerIndex,
      year: parsed.data.year,
      days: parsed.data.days,
      category: parsed.data.category,
      description: parsed.data.description,
      expiresAt: parsed.data.expiresAt ?? null,
      created: parsed.data.created,
    });
  }
  return out;
}

function findOverlappingWorkerClosure(params: {
  closures: readonly ClosureDoc[];
  workerIndex: number;
  startMs: number;
  endMs: number;
}): ClosureDoc | undefined {
  const { closures, workerIndex, startMs, endMs } = params;
  return closures.find((closure) => {
    if (closure.workerIndex !== workerIndex) return false;
    if (closure.from > endMs || closure.to < startMs) return false;
    if (closure.type === "exception") return true;
    return closure.type === "holiday" && closure.status === "accepted";
  });
}

function findOverlappingCenterClosure(params: {
  closures: readonly ClosureDoc[];
  centerIndex: number;
  startMs: number;
  endMs: number;
}): ClosureDoc | undefined {
  const { closures, centerIndex, startMs, endMs } = params;
  return closures.find(
    (closure) =>
      (closure.type === "bankHoliday" || closure.type === "closure") &&
      closure.centerIndex === centerIndex &&
      closure.from <= endMs &&
      closure.to >= startMs,
  );
}

function formatWorkerShiftSlots(
  calendars: readonly CalendarDoc[],
  workerIndex: number,
  dateStr: string,
): { sortedSlots: ReturnType<typeof resolveDayCalendarSlots>; formattedSlots: WorkerShiftSlot[] } {
  const daySlots = resolveDayCalendarSlots(calendars, dateStr).filter(
    (slot) => slot.workerIndex === workerIndex && slot.to > slot.from,
  );
  const sortedSlots = [...daySlots].sort((a, b) => a.from - b.from);
  const formattedSlots: WorkerShiftSlot[] = sortedSlots.map((slot) => ({
    from: slot.from,
    to: slot.to,
    fromLabel: formatDecimalHour(slot.from),
    toLabel: formatDecimalHour(slot.to),
  }));
  return { sortedSlots, formattedSlots };
}

export function resolveWorkerDayStatus(params: {
  calendars: readonly CalendarDoc[];
  closures: readonly ClosureDoc[];
  centersByIndex: Map<number, CenterDoc>;
  workerIndex: number;
  dateStr: string;
}): ResolvedWorkerDaySchedule {
  const { calendars, closures, centersByIndex, workerIndex, dateStr } = params;
  const { startMs, endMs } = getMadridDateStartEndMs(dateStr);
  const { sortedSlots, formattedSlots } = formatWorkerShiftSlots(calendars, workerIndex, dateStr);
  const firstSlot = sortedSlots[0];
  const assignedCenter =
    firstSlot !== undefined ? (centersByIndex.get(firstSlot.centerIndex) ?? null) : null;
  const centerBadge = assignedCenter ? toCenterBadge(assignedCenter) : null;

  const workerClosure = findOverlappingWorkerClosure({ closures, workerIndex, startMs, endMs });
  if (workerClosure) {
    return {
      dayStatus: workerClosure.type === "exception" ? "exception" : "holiday",
      center: centerBadge,
      slots: [],
      closureDescription: workerClosure.description || null,
    };
  }

  if (assignedCenter) {
    const centerClosure = findOverlappingCenterClosure({
      closures,
      centerIndex: assignedCenter.index,
      startMs,
      endMs,
    });
    if (centerClosure) {
      return {
        dayStatus: "center_closure",
        center: centerBadge,
        slots: [],
        closureDescription: centerClosure.description || null,
      };
    }
  }

  if (formattedSlots.length > 0) {
    return {
      dayStatus: "working",
      center: centerBadge,
      slots: formattedSlots,
      closureDescription: null,
    };
  }

  return { dayStatus: "day_off", center: null, slots: [], closureDescription: null };
}
