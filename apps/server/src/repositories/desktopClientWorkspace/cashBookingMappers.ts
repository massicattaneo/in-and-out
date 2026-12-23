import {
  calendarDocSchema,
  type CalendarDoc,
  type DesktopClientBookingItem,
  type DesktopClientCashItem,
} from "@in-and-out/domain";
import { getMadridDateParts, resolveDayCalendarSlots } from "../booking.js";
import type { CatalogLookup } from "./catalogLookup.js";
import {
  asIdString,
  normalizeCashType,
  readFiniteNumber,
  readString,
} from "./clientRecordQueries.js";

interface WorkerSummary {
  index: number;
  label: string;
  fullName: string;
}

export function mapCashDocuments(
  rawCash: readonly unknown[],
  todayDateStr: string,
): DesktopClientCashItem[] {
  const cash: DesktopClientCashItem[] = [];

  for (const raw of rawCash) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    const date = readFiniteNumber(row.date, Number.NaN);
    if (!id || !Number.isFinite(date)) continue;

    cash.push({
      id,
      amount: readFiniteNumber(row.amount),
      date,
      description: readString(row.description),
      type: normalizeCashType(row.type),
      user: readString(row.user),
      cart: Array.isArray(row.cart)
        ? row.cart.filter((item): item is string => typeof item === "string")
        : [],
      isToday: getMadridDateParts(date).dateStr === todayDateStr,
    });
  }

  return cash.sort((a, b) => b.date - a.date);
}

function parseCalendars(rawCalendars: readonly unknown[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  return calendars;
}

function indexWorkersById(rawWorkers: readonly unknown[]): Map<string, WorkerSummary> {
  const workerById = new Map<string, WorkerSummary>();
  for (const raw of rawWorkers) {
    const worker = raw as Record<string, unknown>;
    if (typeof worker.id !== "string") continue;
    workerById.set(worker.id, {
      index: typeof worker.index === "number" ? worker.index : -1,
      label: readString(worker.label),
      fullName: readString(worker.fullName),
    });
  }
  return workerById;
}

function resolveBookingSummary(row: Record<string, unknown>, lookup: CatalogLookup): string {
  const rawSummary = readString(row.summary).replace(/\n/g, " ").trim();
  if (rawSummary) return rawSummary;

  const treatmentIds = Array.isArray(row.treatments)
    ? row.treatments.filter((t): t is string => typeof t === "string")
    : [];
  const treatmentTitles = treatmentIds
    .map((tid) => lookup.treatmentTitleById.get(tid))
    .filter((t): t is string => Boolean(t));

  if (treatmentTitles.length > 0) return treatmentTitles.join(", ");
  return readString(row.label) || "Sin descripción";
}

function resolveBookingCenterLabel(params: {
  worker: WorkerSummary | undefined;
  start: number;
  calendars: readonly CalendarDoc[];
  daySlotsCache: Map<string, ReturnType<typeof resolveDayCalendarSlots>>;
  centerLabelByIndex: ReadonlyMap<number, string>;
}): string {
  const { worker, start, calendars, daySlotsCache, centerLabelByIndex } = params;
  const dateStr = getMadridDateParts(start).dateStr;
  let slots = daySlotsCache.get(dateStr);
  if (!slots) {
    slots = resolveDayCalendarSlots([...calendars], dateStr);
    daySlotsCache.set(dateStr, slots);
  }
  const slot = worker ? slots.find((s) => s.workerIndex === worker.index) : undefined;
  return slot ? (centerLabelByIndex.get(slot.centerIndex) ?? "") : "";
}

export function mapBookingDocuments(params: {
  rawBookings: readonly unknown[];
  rawWorkers: readonly unknown[];
  rawCalendars: readonly unknown[];
  allPhysicalCenters: readonly { index: number; label: string }[];
  lookup: CatalogLookup;
  nowMs: number;
}): DesktopClientBookingItem[] {
  const { rawBookings, rawWorkers, rawCalendars, allPhysicalCenters, lookup, nowMs } = params;
  const calendars = parseCalendars(rawCalendars);
  const daySlotsCache = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  const workerById = indexWorkersById(rawWorkers);
  const centerLabelByIndex = new Map<number, string>(
    allPhysicalCenters.map((c) => [c.index, c.label]),
  );

  const bookings: DesktopClientBookingItem[] = [];
  for (const raw of rawBookings) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    const start = readFiniteNumber(row.start, Number.NaN);
    if (!id || !Number.isFinite(start)) continue;

    const end = readFiniteNumber(row.end, start);
    const worker = workerById.get(readString(row.workerId));
    const centerLabel = resolveBookingCenterLabel({
      worker,
      start,
      calendars,
      daySlotsCache,
      centerLabelByIndex,
    });

    bookings.push({
      id,
      start,
      end,
      summary: resolveBookingSummary(row, lookup),
      centerLabel,
      workerLabel: worker?.label ?? "",
      workerFullName: worker?.fullName || worker?.label || "",
      isFuture: start > nowMs,
    });
  }

  return bookings.sort((a, b) => b.start - a.start);
}
