import {
  calendarDocSchema,
  closureDocSchema,
  getMadridDateStartEndMs,
  type CalendarDoc,
  type ClosureDoc,
} from "@in-and-out/domain";
import type { Collection, Db } from "mongodb";
import {
  getMadridDateParts,
  madridLocalToUtcMs,
  resolveDayCalendarSlots,
} from "../repositories/booking.js";
import { addCalendarDays, type JobLogger } from "./dailyScheduler.js";

export interface SyncWorkerHoursOptions {
  db: Db;
  nowMs?: number;
  /** Restrict sync to a single worker index (used for instant sync on Worker App load). */
  workerIndex?: number;
  /** Also check yesterday in `Europe/Madrid` to catch up any shifts missed during downtime (default: true). */
  includeYesterdayCatchUp?: boolean;
  logger?: JobLogger;
}

export interface SyncWorkerHoursResult {
  dates: string[];
  evaluatedShifts: number;
  inserted: number;
  alreadyExisted: number;
  skippedNotEnded: number;
  skippedClosed: number;
}

interface ActiveWorker {
  index: number;
  autoAcceptHours: boolean;
}

interface WorkerHoursSnapshot {
  workersByIndex: Map<number, ActiveWorker>;
  calendars: CalendarDoc[];
  closures: ClosureDoc[];
}

interface WorkerClosureCheckParams {
  closures: readonly ClosureDoc[];
  workerIndex: number;
  centerIndex: number;
  dayStartMs: number;
  dayEndMs: number;
}

type DayCalendarSlot = ReturnType<typeof resolveDayCalendarSlots>[number];

interface UpsertCompletedShiftParams {
  worktimeCol: Collection<Record<string, unknown>>;
  worker: ActiveWorker;
  slot: DayCalendarSlot;
  dateStr: string;
  fromMs: number;
  toMs: number;
  nowMs: number;
  logger?: JobLogger;
}

interface SyncDayShiftsParams {
  worktimeCol: Collection<Record<string, unknown>>;
  snapshot: WorkerHoursSnapshot;
  dateStr: string;
  nowMs: number;
  logger?: JobLogger;
  result: SyncWorkerHoursResult;
}

/** Ensures compound index on `worktime(workerIndex, from, to)` for fast idempotent upserts. */
export async function ensureWorktimeIndexes(db: Db): Promise<void> {
  await db
    .collection("worktime")
    .createIndex({ workerIndex: 1, from: 1, to: 1 }, { name: "worktime_worker_from_to" });
}

function isPersonalWorkerClosure(closure: ClosureDoc, workerIndex: number): boolean {
  if (closure.workerIndex !== workerIndex) return false;
  return (
    closure.type === "exception" || (closure.type === "holiday" && closure.status === "accepted")
  );
}

function isCenterClosure(closure: ClosureDoc, centerIndex: number): boolean {
  return (
    closure.centerIndex === centerIndex &&
    (closure.type === "bankHoliday" || closure.type === "closure")
  );
}

function isWorkerClosedForDay(params: WorkerClosureCheckParams): boolean {
  const { closures, workerIndex, centerIndex, dayStartMs, dayEndMs } = params;
  for (const closure of closures) {
    if (closure.from > dayEndMs || closure.to < dayStartMs) continue;
    if (isPersonalWorkerClosure(closure, workerIndex)) return true;
    if (isCenterClosure(closure, centerIndex)) return true;
  }
  return false;
}

function parseActiveWorkers(
  rawWorkers: readonly Record<string, unknown>[],
): Map<number, ActiveWorker> {
  const workersByIndex = new Map<number, ActiveWorker>();
  for (const raw of rawWorkers) {
    if (raw.isWaitingList === true) continue;
    if (typeof raw.index !== "number" || !Number.isFinite(raw.index)) continue;
    workersByIndex.set(raw.index, {
      index: raw.index,
      autoAcceptHours: raw.autoAcceptHours === true,
    });
  }
  return workersByIndex;
}

function parseCalendarDocs(rawCalendars: readonly Record<string, unknown>[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  return calendars;
}

function parseClosureDocs(rawClosures: readonly Record<string, unknown>[]): ClosureDoc[] {
  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }
  return closures;
}

async function loadWorkerHoursSnapshot(db: Db, workerIndex?: number): Promise<WorkerHoursSnapshot> {
  const workerQuery: Record<string, unknown> =
    workerIndex !== undefined ? { index: workerIndex } : {};

  const [rawWorkers, rawCalendars, rawClosures] = await Promise.all([
    db.collection<Record<string, unknown>>("workers").find(workerQuery).toArray(),
    db.collection<Record<string, unknown>>("calendars").find({}).toArray(),
    db.collection<Record<string, unknown>>("closures").find({}).toArray(),
  ]);

  return {
    workersByIndex: parseActiveWorkers(rawWorkers),
    calendars: parseCalendarDocs(rawCalendars),
    closures: parseClosureDocs(rawClosures),
  };
}

async function upsertCompletedShift(
  params: UpsertCompletedShiftParams,
): Promise<"inserted" | "alreadyExisted"> {
  const { worktimeCol, worker, slot, dateStr, fromMs, toMs, nowMs, logger } = params;
  const status = worker.autoAcceptHours ? "worked" : "pending";
  const upsertRes = await worktimeCol.updateOne(
    {
      workerIndex: worker.index,
      from: fromMs,
      to: toMs,
    },
    {
      $setOnInsert: {
        centerIndex: slot.centerIndex,
        workerIndex: worker.index,
        created: nowMs,
        from: fromMs,
        to: toMs,
        status,
      },
    },
    { upsert: true },
  );

  if (upsertRes.upsertedCount > 0) {
    logger?.info(
      {
        workerIndex: worker.index,
        centerIndex: slot.centerIndex,
        dateStr,
        from: slot.from,
        to: slot.to,
        status,
      },
      "Inserted completed worker shift into worktime",
    );
    return "inserted";
  }

  return "alreadyExisted";
}

async function syncCompletedShiftsForDay(params: SyncDayShiftsParams): Promise<void> {
  const { worktimeCol, snapshot, dateStr, nowMs, logger, result } = params;
  const { startMs: dayStartMs, endMs: dayEndMs } = getMadridDateStartEndMs(dateStr);
  const daySlots = resolveDayCalendarSlots(snapshot.calendars, dateStr);

  for (const slot of daySlots) {
    if (slot.to <= slot.from) continue;
    const worker = snapshot.workersByIndex.get(slot.workerIndex);
    if (!worker) continue;

    result.evaluatedShifts += 1;

    if (
      isWorkerClosedForDay({
        closures: snapshot.closures,
        workerIndex: worker.index,
        centerIndex: slot.centerIndex,
        dayStartMs,
        dayEndMs,
      })
    ) {
      result.skippedClosed += 1;
      continue;
    }

    const fromMs = madridLocalToUtcMs(dateStr, slot.from);
    const toMs = madridLocalToUtcMs(dateStr, slot.to);

    // Only create worktime records once the shift has actually finished.
    if (toMs > nowMs) {
      result.skippedNotEnded += 1;
      continue;
    }

    const outcome = await upsertCompletedShift({
      worktimeCol,
      worker,
      slot,
      dateStr,
      fromMs,
      toMs,
      nowMs,
      logger,
    });
    result[outcome] += 1;
  }
}

/**
 * Inserts `worktime` records for all scheduled shifts that have already ended (`to <= nowMs`).
 * Idempotent via atomic `$setOnInsert` upsert keyed by `(workerIndex, from, to)`.
 */
export async function syncCompletedWorkerHours(
  options: SyncWorkerHoursOptions,
): Promise<SyncWorkerHoursResult> {
  const { db, logger } = options;
  const nowMs = options.nowMs ?? Date.now();
  const includeYesterdayCatchUp = options.includeYesterdayCatchUp ?? true;

  const todayStr = getMadridDateParts(nowMs).dateStr;
  const dates = includeYesterdayCatchUp ? [addCalendarDays(todayStr, -1), todayStr] : [todayStr];

  const snapshot = await loadWorkerHoursSnapshot(db, options.workerIndex);

  const result: SyncWorkerHoursResult = {
    dates,
    evaluatedShifts: 0,
    inserted: 0,
    alreadyExisted: 0,
    skippedNotEnded: 0,
    skippedClosed: 0,
  };

  if (snapshot.workersByIndex.size === 0 || snapshot.calendars.length === 0) {
    return result;
  }

  const worktimeCol = db.collection<Record<string, unknown>>("worktime");

  for (const dateStr of dates) {
    await syncCompletedShiftsForDay({
      worktimeCol,
      snapshot,
      dateStr,
      nowMs,
      logger,
      result,
    });
  }

  return result;
}
