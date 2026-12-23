import type { Db } from "mongodb";
import { getMadridDateParts, getMadridDayRange } from "../repositories/booking.js";
import { recomputeClientStatsForBatch } from "./clientStats/batchRecompute.js";
import { collectNormalizedClientIds } from "./clientStats/clientIdentifiers.js";
import { loadSharedContext } from "./clientStats/sharedContext.js";
import { computeClientSnapshot } from "./clientStats/snapshotCalculator.js";
import {
  DAY_NOTE_PROCESS_ID,
  DEFAULT_BATCH_SIZE,
  type BackfillClientStatsOptions,
  type BackfillClientStatsResult,
  type ComputedClientSnapshot,
  type UpdateDailyClientStatsOptions,
  type UpdateDailyClientStatsResult,
} from "./clientStats/types.js";

export { computeClientSnapshot, recomputeClientStatsForBatch };
export type {
  BackfillClientStatsOptions,
  BackfillClientStatsResult,
  ComputedClientSnapshot,
  UpdateDailyClientStatsOptions,
  UpdateDailyClientStatsResult,
};

async function findActiveClientIdsForRange(
  db: Db,
  dayStartMs: number,
  rangeEndMs: number,
): Promise<string[]> {
  const [todayBookings, todayCash, todayBonuses] = await Promise.all([
    db
      .collection("bookings")
      .find(
        {
          start: { $gte: dayStartMs, $lte: rangeEndMs },
          processId: { $ne: DAY_NOTE_PROCESS_ID },
        },
        { projection: { clientId: 1 } },
      )
      .toArray(),
    db
      .collection("cash")
      .find({ date: { $gte: dayStartMs, $lte: rangeEndMs } }, { projection: { clientId: 1 } })
      .toArray(),
    db
      .collection("bonus")
      .find(
        { "transactions.created": { $gte: dayStartMs, $lte: rangeEndMs } },
        { projection: { clientId: 1 } },
      )
      .toArray(),
  ]);

  return collectNormalizedClientIds([
    ...todayBookings.map((doc) => doc.clientId),
    ...todayCash.map((doc) => doc.clientId),
    ...todayBonuses.map((doc) => doc.clientId),
  ]);
}

async function findAllHistoricalClientIds(db: Db, nowMs: number): Promise<string[]> {
  const [bookingClientIds, cashClientIds, bonusClientIds] = await Promise.all([
    db.collection("bookings").distinct("clientId", {
      processId: { $ne: DAY_NOTE_PROCESS_ID },
      start: { $lte: nowMs },
    }),
    db.collection("cash").distinct("clientId", { date: { $lte: nowMs } }),
    db.collection("bonus").distinct("clientId", {}),
  ]);

  return collectNormalizedClientIds([...bookingClientIds, ...cashClientIds, ...bonusClientIds]);
}

/**
 * Daily 22:00 Europe/Madrid job: finds all clients with activity today (`bookings`, `cash`,
 * or `bonus.transactions`) and recomputes their `lastVisited`, `lastVisitedCenterIndex`,
 * and `stats` idempotently.
 */
export async function updateDailyClientStats(
  options: UpdateDailyClientStatsOptions,
): Promise<UpdateDailyClientStatsResult> {
  const { db, logger, dryRun = false } = options;
  const nowMs = options.nowMs ?? Date.now();
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const clientIds = await findActiveClientIdsForRange(db, dayStartMs, Math.min(dayEndMs, nowMs));
  if (clientIds.length === 0) {
    logger?.info({ dateStr, clientsTouched: 0 }, "Daily client stats job: no active clients today");
    return { dateStr, clientsTouched: 0, clientsUpdated: 0, dryRun };
  }

  const ctx = await loadSharedContext(db);
  let clientsUpdated = 0;
  for (let i = 0; i < clientIds.length; i += DEFAULT_BATCH_SIZE) {
    const batch = clientIds.slice(i, i + DEFAULT_BATCH_SIZE);
    clientsUpdated += await recomputeClientStatsForBatch({
      db,
      ctx,
      clientIds: batch,
      nowMs,
      dryRun,
    });
  }

  logger?.info(
    { dateStr, clientsTouched: clientIds.length, clientsUpdated, dryRun },
    "Daily client stats update finished",
  );

  return {
    dateStr,
    clientsTouched: clientIds.length,
    clientsUpdated,
    dryRun,
  };
}

/**
 * One-shot backfill: recomputes `lastVisited`, `lastVisitedCenterIndex`, and `stats`
 * across all historical clients with at least one booking, cash record, or bonus.
 */
export async function backfillAllClientStats(
  options: BackfillClientStatsOptions,
): Promise<BackfillClientStatsResult> {
  const { db, logger, dryRun = false, onProgress } = options;
  const nowMs = options.nowMs ?? Date.now();
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_BATCH_SIZE);
  const startedAt = Date.now();

  const allCandidateIds = await findAllHistoricalClientIds(db, nowMs);
  const totalCandidates = allCandidateIds.length;
  const candidateIds =
    options.limit !== undefined && options.limit > 0
      ? allCandidateIds.slice(0, options.limit)
      : allCandidateIds;

  const ctx = await loadSharedContext(db);
  let clientsProcessed = 0;
  let clientsUpdated = 0;

  for (let i = 0; i < candidateIds.length; i += batchSize) {
    const batch = candidateIds.slice(i, i + batchSize);
    const updated = await recomputeClientStatsForBatch({
      db,
      ctx,
      clientIds: batch,
      nowMs,
      dryRun,
    });
    clientsProcessed += batch.length;
    clientsUpdated += updated;
    onProgress?.({
      batchIndex: Math.floor(i / batchSize) + 1,
      processed: clientsProcessed,
      total: candidateIds.length,
      updated: clientsUpdated,
    });
  }

  const durationMs = Date.now() - startedAt;
  logger?.info(
    { totalCandidates, clientsProcessed, clientsUpdated, dryRun, durationMs },
    "Historical client stats backfill finished",
  );

  return {
    totalCandidates,
    clientsProcessed,
    clientsUpdated,
    dryRun,
    durationMs,
  };
}
