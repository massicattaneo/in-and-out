import type { AnyBulkWriteOperation, Db, ObjectId } from "mongodb";
import { getMadridDateParts } from "../../repositories/booking.js";
import {
  buildClientIdMatchList,
  buildUserIdFilter,
  normalizeClientId,
} from "./clientIdentifiers.js";
import { resolveBookingCenterIndex } from "./sharedContext.js";
import { computeClientSnapshot } from "./snapshotCalculator.js";
import {
  DAY_NOTE_PROCESS_ID,
  type CenterCatalogEntry,
  type ClientBookingEvent,
  type ClientCashEvent,
  type ClientVisitEvent,
  type SharedStatsContext,
} from "./types.js";

interface ExistingUserSnapshot {
  _id: unknown;
  lastVisited?: number;
  lastVisitedCenterIndex?: number;
}

interface ClientActivityBuckets {
  visitsByClient: Map<string, ClientVisitEvent[]>;
  bookingsByClient: Map<string, ClientBookingEvent[]>;
  cashByClient: Map<string, ClientCashEvent[]>;
}

interface BatchSourceDocuments {
  rawUsers: Record<string, unknown>[];
  rawBookings: Record<string, unknown>[];
  rawCash: Record<string, unknown>[];
  rawBonuses: Record<string, unknown>[];
}

function appendToBucket<K, V>(map: Map<K, V[]>, key: K, item: V): void {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(item);
}

function readTrimmedString(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function readValidTimestamp(raw: unknown, nowMs: number): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > nowMs) return null;
  return raw;
}

function resolvePhysicalCenter(
  ctx: SharedStatsContext,
  rawCenterId: unknown,
): CenterCatalogEntry | undefined {
  const centerId = readTrimmedString(rawCenterId);
  if (!centerId) return undefined;
  const center = ctx.centerById.get(centerId);
  return center?.physical ? center : undefined;
}

function extractBookingTreatments(rawTreatments: unknown): string[] {
  if (!Array.isArray(rawTreatments)) return [];
  return rawTreatments.filter(
    (treatment): treatment is string =>
      typeof treatment === "string" && treatment.trim().length > 0,
  );
}

async function fetchBatchDocuments(
  db: Db,
  clientIds: readonly string[],
  nowMs: number,
): Promise<BatchSourceDocuments> {
  const clientIdValues = buildClientIdMatchList(clientIds);

  const [rawUsers, rawBookings, rawCash, rawBonuses] = await Promise.all([
    db
      .collection("users")
      .find(buildUserIdFilter(clientIds), {
        projection: { _id: 1, lastVisited: 1, lastVisitedCenterIndex: 1 },
      })
      .toArray(),
    db
      .collection("bookings")
      .find(
        { clientId: { $in: clientIdValues }, start: { $lte: nowMs } },
        {
          projection: {
            clientId: 1,
            workerId: 1,
            start: 1,
            processId: 1,
            treatments: 1,
            label: 1,
          },
        },
      )
      .toArray(),
    db
      .collection("cash")
      .find(
        { clientId: { $in: clientIdValues }, date: { $lte: nowMs } },
        { projection: { clientId: 1, date: 1, amount: 1, user: 1 } },
      )
      .toArray(),
    db
      .collection("bonus")
      .find({ clientId: { $in: clientIdValues } }, { projection: { clientId: 1, transactions: 1 } })
      .toArray(),
  ]);

  return { rawUsers, rawBookings, rawCash, rawBonuses };
}

function indexExistingUsers(
  rawUsers: readonly Record<string, unknown>[],
): Map<string, ExistingUserSnapshot> {
  const userById = new Map<string, ExistingUserSnapshot>();
  for (const user of rawUsers) {
    const id = normalizeClientId(user._id);
    if (!id) continue;
    userById.set(id, {
      _id: user._id,
      lastVisited: typeof user.lastVisited === "number" ? user.lastVisited : undefined,
      lastVisitedCenterIndex:
        typeof user.lastVisitedCenterIndex === "number" ? user.lastVisitedCenterIndex : undefined,
    });
  }
  return userById;
}

function recordBookingDocument(
  booking: Record<string, unknown>,
  ctx: SharedStatsContext,
  nowMs: number,
  buckets: ClientActivityBuckets,
): void {
  if (booking.processId === DAY_NOTE_PROCESS_ID) return;
  const clientId = normalizeClientId(booking.clientId);
  if (!clientId) return;

  const start = readValidTimestamp(booking.start, nowMs);
  if (start === null) return;

  const workerId = readTrimmedString(booking.workerId);
  const worker = workerId ? ctx.workerById.get(workerId) : undefined;
  if (worker?.isWaitingList) return;

  const dateStr = getMadridDateParts(start).dateStr;
  const centerIndex = resolveBookingCenterIndex(ctx, worker, dateStr, booking.label);

  appendToBucket(buckets.visitsByClient, clientId, { timestamp: start, dateStr, centerIndex });
  appendToBucket(buckets.bookingsByClient, clientId, {
    timestamp: start,
    workerId,
    treatments: extractBookingTreatments(booking.treatments),
  });
}

function recordCashDocument(
  entry: Record<string, unknown>,
  ctx: SharedStatsContext,
  nowMs: number,
  buckets: ClientActivityBuckets,
): void {
  const clientId = normalizeClientId(entry.clientId);
  if (!clientId) return;

  const date = readValidTimestamp(entry.date, nowMs);
  if (date === null) return;

  const amount =
    typeof entry.amount === "number" && Number.isFinite(entry.amount) ? entry.amount : 0;
  appendToBucket(buckets.cashByClient, clientId, { timestamp: date, amount });

  const center = resolvePhysicalCenter(ctx, entry.user);
  if (center) {
    appendToBucket(buckets.visitsByClient, clientId, {
      timestamp: date,
      dateStr: getMadridDateParts(date).dateStr,
      centerIndex: center.index,
    });
  }
}

function recordBonusTransaction(params: {
  clientId: string;
  transaction: unknown;
  ctx: SharedStatsContext;
  nowMs: number;
  visitsByClient: Map<string, ClientVisitEvent[]>;
}): void {
  const { clientId, transaction, ctx, nowMs, visitsByClient } = params;
  if (!transaction || typeof transaction !== "object") return;

  const created = readValidTimestamp((transaction as { created?: unknown }).created, nowMs);
  if (created === null) return;

  const center = resolvePhysicalCenter(ctx, (transaction as { centerId?: unknown }).centerId);
  if (!center) return;

  appendToBucket(visitsByClient, clientId, {
    timestamp: created,
    dateStr: getMadridDateParts(created).dateStr,
    centerIndex: center.index,
  });
}

function collectBonusVisitEvents(
  rawBonuses: readonly Record<string, unknown>[],
  ctx: SharedStatsContext,
  nowMs: number,
  visitsByClient: Map<string, ClientVisitEvent[]>,
): void {
  for (const bonus of rawBonuses) {
    const clientId = normalizeClientId(bonus.clientId);
    if (!clientId || !Array.isArray(bonus.transactions)) continue;
    for (const transaction of bonus.transactions) {
      recordBonusTransaction({ clientId, transaction, ctx, nowMs, visitsByClient });
    }
  }
}

function buildUserUpdateOps(params: {
  clientIds: readonly string[];
  userById: ReadonlyMap<string, ExistingUserSnapshot>;
  buckets: ClientActivityBuckets;
  nowMs: number;
}): AnyBulkWriteOperation[] {
  const { clientIds, userById, buckets, nowMs } = params;
  const bulkOps: AnyBulkWriteOperation[] = [];

  for (const clientId of clientIds) {
    const existingUser = userById.get(clientId);
    if (!existingUser) continue;

    const snapshot = computeClientSnapshot({
      visits: buckets.visitsByClient.get(clientId) ?? [],
      bookings: buckets.bookingsByClient.get(clientId) ?? [],
      cash: buckets.cashByClient.get(clientId) ?? [],
      nowMs,
      existingLastVisited: existingUser.lastVisited,
      existingLastVisitedCenterIndex: existingUser.lastVisitedCenterIndex,
    });

    const $set: Record<string, unknown> = {
      stats: snapshot.stats,
      ...(snapshot.lastVisited !== undefined ? { lastVisited: snapshot.lastVisited } : {}),
      ...(snapshot.lastVisitedCenterIndex !== undefined
        ? { lastVisitedCenterIndex: snapshot.lastVisitedCenterIndex }
        : {}),
    };

    bulkOps.push({
      updateOne: {
        filter: { _id: existingUser._id as ObjectId },
        update: { $set },
      },
    });
  }

  return bulkOps;
}

/** Recomputes and writes `lastVisited`, `lastVisitedCenterIndex`, and `stats` for a batch of clients. */
export async function recomputeClientStatsForBatch(params: {
  db: Db;
  ctx: SharedStatsContext;
  clientIds: string[];
  nowMs: number;
  dryRun: boolean;
}): Promise<number> {
  const { db, ctx, clientIds, nowMs, dryRun } = params;
  if (clientIds.length === 0) return 0;

  const { rawUsers, rawBookings, rawCash, rawBonuses } = await fetchBatchDocuments(
    db,
    clientIds,
    nowMs,
  );
  const userById = indexExistingUsers(rawUsers);
  const buckets: ClientActivityBuckets = {
    visitsByClient: new Map(),
    bookingsByClient: new Map(),
    cashByClient: new Map(),
  };

  for (const booking of rawBookings) {
    recordBookingDocument(booking, ctx, nowMs, buckets);
  }
  for (const entry of rawCash) {
    recordCashDocument(entry, ctx, nowMs, buckets);
  }
  collectBonusVisitEvents(rawBonuses, ctx, nowMs, buckets.visitsByClient);

  const bulkOps = buildUserUpdateOps({ clientIds, userById, buckets, nowMs });
  if (bulkOps.length === 0) return 0;

  if (!dryRun) {
    await db.collection("users").bulkWrite(bulkOps, { ordered: false });
  }
  return bulkOps.length;
}
