import { calendarDocSchema, type CalendarDoc } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { resolveDayCalendarSlots } from "../../repositories/booking.js";
import type { CenterCatalogEntry, SharedStatsContext, WorkerCatalogEntry } from "./types.js";

function indexCenters(rawCenters: readonly Record<string, unknown>[]): {
  centerById: Map<string, CenterCatalogEntry>;
  physicalCenters: CenterCatalogEntry[];
} {
  const centerById = new Map<string, CenterCatalogEntry>();
  const physicalCenters: CenterCatalogEntry[] = [];

  for (const raw of rawCenters) {
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const index = typeof raw.index === "number" ? raw.index : -1;
    if (!id || index < 0) continue;

    const entry: CenterCatalogEntry = {
      id,
      index,
      physical: raw.physical === true,
      labelLower: typeof raw.label === "string" ? raw.label.trim().toLowerCase() : "",
    };
    centerById.set(id, entry);
    if (entry.physical) {
      physicalCenters.push(entry);
    }
  }

  return { centerById, physicalCenters };
}

function indexWorkers(
  rawWorkers: readonly Record<string, unknown>[],
): Map<string, WorkerCatalogEntry> {
  const workerById = new Map<string, WorkerCatalogEntry>();

  for (const raw of rawWorkers) {
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const index = typeof raw.index === "number" ? raw.index : -1;
    if (!id || index < 0) continue;

    workerById.set(id, {
      id,
      index,
      isWaitingList: raw.isWaitingList === true,
    });
  }

  return workerById;
}

function parseCalendars(rawCalendars: readonly Record<string, unknown>[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse({
      ...raw,
      _id: String(raw._id),
    });
    if (parsed.success) {
      calendars.push(parsed.data);
    }
  }
  return calendars;
}

export async function loadSharedContext(db: Db): Promise<SharedStatsContext> {
  const [rawCenters, rawWorkers, rawCalendars] = await Promise.all([
    db.collection("centers").find({}).toArray(),
    db.collection("workers").find({}).toArray(),
    db.collection("calendars").find({}).toArray(),
  ]);

  const { centerById, physicalCenters } = indexCenters(rawCenters);
  const workerById = indexWorkers(rawWorkers);
  const calendars = parseCalendars(rawCalendars);

  return {
    calendars,
    centerById,
    physicalCenters,
    workerById,
    slotCache: new Map(),
  };
}

function resolveCenterFromCalendar(
  ctx: SharedStatsContext,
  worker: WorkerCatalogEntry,
  dateStr: string,
): number | undefined {
  let slots = ctx.slotCache.get(dateStr);
  if (!slots) {
    slots = resolveDayCalendarSlots(ctx.calendars, dateStr);
    ctx.slotCache.set(dateStr, slots);
  }
  return slots.find((slot) => slot.workerIndex === worker.index)?.centerIndex;
}

function resolveCenterFromLabel(
  physicalCenters: readonly CenterCatalogEntry[],
  label: unknown,
): number | undefined {
  if (typeof label !== "string") return undefined;
  const lower = label.trim().toLowerCase();
  if (!lower) return undefined;

  const matchedCenter = physicalCenters.find(
    (center) =>
      (center.labelLower && lower.includes(center.labelLower)) ||
      lower.includes(center.id.toLowerCase()),
  );
  return matchedCenter?.index;
}

export function resolveBookingCenterIndex(
  ctx: SharedStatsContext,
  worker: WorkerCatalogEntry | undefined,
  dateStr: string,
  label: unknown,
): number | undefined {
  if (worker) {
    const calendarCenter = resolveCenterFromCalendar(ctx, worker, dateStr);
    if (calendarCenter !== undefined) return calendarCenter;
  }
  return resolveCenterFromLabel(ctx.physicalCenters, label);
}
