import {
  getAdminMadridParts,
  workerHolidayDocSchema,
  type AdminWorkerHolidayItem,
  type WorkerHolidayDoc,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Filter } from "mongodb";

let workerHolidaysIndexesEnsured = false;

export function buildHolidayIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const candidates: Array<string | ObjectId> = [id];
  if (ObjectId.isValid(id)) {
    candidates.push(new ObjectId(id));
  }
  return candidates.length === 1 ? { _id: id } : { _id: { $in: candidates } };
}

export function toWorkerHolidayItem(doc: WorkerHolidayDoc): AdminWorkerHolidayItem {
  return {
    id: doc._id,
    workerIndex: doc.workerIndex,
    year: doc.year,
    days: doc.days,
    category: doc.category,
    description: doc.description,
    expiresAt: doc.expiresAt ?? null,
    created: doc.created,
    updatedAt: doc.updatedAt ?? null,
    createdBy: doc.createdBy ?? null,
  };
}

export function collectWorkerIndexesWithEntries(rawEntries: readonly unknown[]): Set<number> {
  const workerIndexes = new Set<number>();
  for (const raw of rawEntries) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (parsed.success) {
      workerIndexes.add(parsed.data.workerIndex);
    }
  }
  return workerIndexes;
}

/** Ensures MongoDB 3.6-compatible indexes on `workerHolidays` (safe on mock DBs). */
export async function ensureWorkerHolidaysIndexes(db: Db): Promise<void> {
  if (workerHolidaysIndexesEnsured) return;
  const col = db.collection("workerHolidays");
  if (typeof col.createIndex !== "function") {
    workerHolidaysIndexesEnsured = true;
    return;
  }
  try {
    await col.createIndex({ workerIndex: 1, year: 1 });
    await col.createIndex({ year: 1 });
    workerHolidaysIndexesEnsured = true;
  } catch {
    // Non-fatal on restricted or mock DB environments.
  }
}

/** Returns today's Spain date string (`YYYY-MM-DD`). */
export function getTodayMadridDateStr(nowMs = Date.now()): string {
  return getAdminMadridParts(nowMs).dateStr;
}
