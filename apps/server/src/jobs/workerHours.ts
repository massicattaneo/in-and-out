import {
  calendarDocSchema,
  closureDocSchema,
  getMadridDateStartEndMs,
  type CalendarDoc,
  type ClosureDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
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

interface ActiveWorkerInfo {
  index: number;
  autoAcceptHours: boolean;
}

/** Ensures compound index on `worktime(workerIndex, from, to)` for fast idempotent upserts. */
export async function ensureWorktimeIndexes(db: Db): Promise<void> {
  await db
    .collection("worktime")
    .createIndex({ workerIndex: 1, from: 1, to: 1 }, { name: "worktime_worker_from_to" });
}

function isWorkerClosedForDay(
  closures: readonly ClosureDoc[],
  workerIndex: number,
  centerIndex: number,
  dayStartMs: number,
  dayEndMs: number,
): boolean {
  for (const closure of closures) {
    if (closure.from > dayEndMs || closure.to < dayStartMs) continue;
    if (closure.workerIndex === workerIndex) {
      if (closure.type === "exception") return true;
      if (closure.type === "holiday" && closure.status === "accepted") return true;
    }
    if (
      (closure.type === "bankHoliday" || closure.type === "closure") &&
      closure.centerIndex === centerIndex
    ) {
      return true;
    }
  }
  return false;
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

  const workerQuery: Record<string, unknown> =
    options.workerIndex !== undefined ? { index: options.workerIndex } : {};

  const [rawWorkers, rawCalendars, rawClosures] = await Promise.all([
    db.collection<Record<string, unknown>>("workers").find(workerQuery).toArray(),
    db.collection<Record<string, unknown>>("calendars").find({}).toArray(),
    db.collection<Record<string, unknown>>("closures").find({}).toArray(),
  ]);

  const workersByIndex = new Map<number, ActiveWorkerInfo>();
  for (const raw of rawWorkers) {
    if (raw.isWaitingList === true) continue;
    const index =
      typeof raw.index === "number" && Number.isFinite(raw.index) ? raw.index : Number.NaN;
    if (!Number.isFinite(index)) continue;
    workersByIndex.set(index, {
      index,
      autoAcceptHours: raw.autoAcceptHours === true,
    });
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }

  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }

  const result: SyncWorkerHoursResult = {
    dates,
    evaluatedShifts: 0,
    inserted: 0,
    alreadyExisted: 0,
    skippedNotEnded: 0,
    skippedClosed: 0,
  };

  if (workersByIndex.size === 0 || calendars.length === 0) {
    return result;
  }

  const worktimeCol = db.collection<Record<string, unknown>>("worktime");

  for (const dateStr of dates) {
    const { startMs: dayStartMs, endMs: dayEndMs } = getMadridDateStartEndMs(dateStr);
    const daySlots = resolveDayCalendarSlots(calendars, dateStr);

    for (const slot of daySlots) {
      if (slot.to <= slot.from) continue;
      const worker = workersByIndex.get(slot.workerIndex);
      if (!worker) continue;

      result.evaluatedShifts += 1;

      if (isWorkerClosedForDay(closures, worker.index, slot.centerIndex, dayStartMs, dayEndMs)) {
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
        result.inserted += 1;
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
      } else {
        result.alreadyExisted += 1;
      }
    }
  }

  return result;
}
