import { workerDocSchema } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import {
  collectWorkerIndexesWithEntries,
  ensureWorkerHolidaysIndexes,
} from "./holidayPersistence.js";

export interface ImportLegacyWorkerHolidaysResult {
  year: number;
  insertedCount: number;
  skippedCount: number;
}

async function insertLegacyAnnualAllocation(params: {
  db: Db;
  workerIndex: number;
  year: number;
  days: number;
  nowMs: number;
  createdBy?: string;
}): Promise<void> {
  await params.db.collection("workerHolidays").insertOne({
    _id: new ObjectId(),
    workerIndex: params.workerIndex,
    year: params.year,
    days: params.days,
    category: "annual",
    description: "Migración inicial",
    expiresAt: null,
    created: params.nowMs,
    ...(params.createdBy ? { createdBy: params.createdBy } : {}),
  });
}

/**
 * One-time idempotent migration from legacy `workers.totalHolidays` into `workerHolidays`.
 * Only inserts for active non-waiting-list workers with `totalHolidays > 0` that have no entries for `year`.
 */
export async function importLegacyWorkerHolidays(
  db: Db,
  params: { year: number; createdBy?: string; nowMs?: number },
): Promise<ImportLegacyWorkerHolidaysResult> {
  await ensureWorkerHolidaysIndexes(db);
  const nowMs = params.nowMs ?? Date.now();

  const [rawWorkers, existingEntries] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workerHolidays").find({ year: params.year }).toArray(),
  ]);

  const workersWithEntries = collectWorkerIndexesWithEntries(existingEntries);
  let insertedCount = 0;
  let skippedCount = 0;

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const worker = parsed.data;
    if (worker.deleted || worker.isWaitingList) continue;

    const legacyDays = typeof worker.totalHolidays === "number" ? worker.totalHolidays : 0;
    if (legacyDays <= 0 || workersWithEntries.has(worker.index)) {
      skippedCount += 1;
      continue;
    }

    await insertLegacyAnnualAllocation({
      db,
      workerIndex: worker.index,
      year: params.year,
      days: legacyDays,
      nowMs,
      createdBy: params.createdBy,
    });
    workersWithEntries.add(worker.index);
    insertedCount += 1;
  }

  return {
    year: params.year,
    insertedCount,
    skippedCount,
  };
}
