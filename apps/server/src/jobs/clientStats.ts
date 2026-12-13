import {
  calendarDocSchema,
  type CalendarDoc,
  type ClientStats,
} from "@in-and-out/domain";
import { ObjectId, type AnyBulkWriteOperation, type Db } from "mongodb";
import {
  getMadridDateParts,
  getMadridDayRange,
  resolveDayCalendarSlots,
} from "../repositories/booking.js";
import type { JobLogger } from "./dailyScheduler.js";

const DAY_NOTE_PROCESS_ID = 96;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BATCH_SIZE = 200;

interface RawCenterInfo {
  id: string;
  index: number;
  physical: boolean;
  labelLower: string;
}

interface RawWorkerInfo {
  id: string;
  index: number;
  isWaitingList: boolean;
}

interface ClientVisitEvent {
  timestamp: number;
  dateStr: string;
  centerIndex?: number;
}

interface ClientBookingEvent {
  timestamp: number;
  workerId: string;
  treatments: string[];
}

interface ClientCashEvent {
  timestamp: number;
  amount: number;
}

export interface ComputedClientSnapshot {
  lastVisited?: number;
  lastVisitedCenterIndex?: number;
  stats: ClientStats;
}

export interface UpdateDailyClientStatsOptions {
  db: Db;
  logger?: JobLogger;
  nowMs?: number;
  dryRun?: boolean;
}

export interface UpdateDailyClientStatsResult {
  dateStr: string;
  clientsTouched: number;
  clientsUpdated: number;
  dryRun: boolean;
}

export interface BackfillClientStatsOptions {
  db: Db;
  logger?: JobLogger;
  nowMs?: number;
  batchSize?: number;
  limit?: number;
  dryRun?: boolean;
  onProgress?: (progress: {
    batchIndex: number;
    processed: number;
    total: number;
    updated: number;
  }) => void;
}

export interface BackfillClientStatsResult {
  totalCandidates: number;
  clientsProcessed: number;
  clientsUpdated: number;
  dryRun: boolean;
  durationMs: number;
}

interface SharedContext {
  calendars: CalendarDoc[];
  centerById: Map<string, RawCenterInfo>;
  physicalCenters: RawCenterInfo[];
  workerById: Map<string, RawWorkerInfo>;
  slotCache: Map<string, ReturnType<typeof resolveDayCalendarSlots>>;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeClientId(raw: unknown): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (raw instanceof ObjectId) {
    return raw.toHexString();
  }
  if (
    raw &&
    typeof raw === "object" &&
    "toHexString" in raw &&
    typeof (raw as { toHexString?: unknown }).toHexString === "function"
  ) {
    return (raw as { toHexString: () => string }).toHexString();
  }
  return null;
}

/** Matches legacy/new docs where `clientId` may be stored as either string or ObjectId. */
function buildClientIdMatchList(clientIds: string[]): Array<string | ObjectId> {
  const values: Array<string | ObjectId> = [];
  for (const id of clientIds) {
    values.push(id);
    if (ObjectId.isValid(id)) {
      values.push(new ObjectId(id));
    }
  }
  return values;
}

function buildUserIdFilter(clientIds: string[]): Record<string, unknown> {
  const objectIds: ObjectId[] = [];
  const stringIds: string[] = [];
  for (const id of clientIds) {
    stringIds.push(id);
    if (ObjectId.isValid(id)) {
      objectIds.push(new ObjectId(id));
    }
  }
  if (objectIds.length === 0) {
    return { _id: { $in: stringIds } };
  }
  return {
    $or: [{ _id: { $in: objectIds } }, { _id: { $in: stringIds } }],
  };
}

function dateStrToUtcDayMs(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Picks the key with highest count, breaking ties by most recent timestamp. */
function pickTopWithRecency<K>(
  counts: Map<K, { count: number; latestTs: number }>,
): K | undefined {
  let bestKey: K | undefined;
  let bestCount = -1;
  let bestLatestTs = -1;
  for (const [key, info] of counts.entries()) {
    if (
      info.count > bestCount ||
      (info.count === bestCount && info.latestTs > bestLatestTs)
    ) {
      bestKey = key;
      bestCount = info.count;
      bestLatestTs = info.latestTs;
    }
  }
  return bestKey;
}

/** Pure computation of `lastVisited`, `lastVisitedCenterIndex`, and `stats` for one client. */
export function computeClientSnapshot(params: {
  visits: readonly ClientVisitEvent[];
  bookings: readonly ClientBookingEvent[];
  cash: readonly ClientCashEvent[];
  nowMs: number;
  existingLastVisited?: number;
  existingLastVisitedCenterIndex?: number;
}): ComputedClientSnapshot {
  const {
    visits,
    bookings,
    cash,
    nowMs,
    existingLastVisited,
    existingLastVisitedCenterIndex,
  } = params;
  const yearCutoffMs = nowMs - YEAR_MS;

  // 1. First/last visit + distinct visit days + favorite center (by distinct visit days)
  let firstVisited: number | undefined;
  let lastVisited: number | undefined;
  let lastVisitedCenterIndex: number | undefined;

  const visitDayLatestTs = new Map<string, number>();
  const centerDays = new Map<number, Map<string, number>>();

  for (const visit of visits) {
    if (!Number.isFinite(visit.timestamp) || visit.timestamp <= 0) continue;

    if (firstVisited === undefined || visit.timestamp < firstVisited) {
      firstVisited = visit.timestamp;
    }

    if (
      lastVisited === undefined ||
      visit.timestamp > lastVisited ||
      (visit.timestamp === lastVisited &&
        lastVisitedCenterIndex === undefined &&
        visit.centerIndex !== undefined)
    ) {
      lastVisited = visit.timestamp;
      lastVisitedCenterIndex = visit.centerIndex;
    }

    const prevDayTs = visitDayLatestTs.get(visit.dateStr);
    if (prevDayTs === undefined || visit.timestamp > prevDayTs) {
      visitDayLatestTs.set(visit.dateStr, visit.timestamp);
    }

    if (visit.centerIndex !== undefined) {
      let dayMap = centerDays.get(visit.centerIndex);
      if (!dayMap) {
        dayMap = new Map<string, number>();
        centerDays.set(visit.centerIndex, dayMap);
      }
      const prevCenterDayTs = dayMap.get(visit.dateStr);
      if (prevCenterDayTs === undefined || visit.timestamp > prevCenterDayTs) {
        dayMap.set(visit.dateStr, visit.timestamp);
      }
    }
  }

  // Preserve monotonic existing lastVisited if legacy data had a more recent timestamp.
  if (
    typeof existingLastVisited === "number" &&
    Number.isFinite(existingLastVisited) &&
    existingLastVisited > 0 &&
    (lastVisited === undefined || existingLastVisited > lastVisited)
  ) {
    lastVisited = existingLastVisited;
    if (
      typeof existingLastVisitedCenterIndex === "number" &&
      Number.isFinite(existingLastVisitedCenterIndex)
    ) {
      lastVisitedCenterIndex = existingLastVisitedCenterIndex;
    }
  }

  const distinctDays = Array.from(visitDayLatestTs.keys()).sort();
  const visitsCount = distinctDays.length;
  let visitsCountYear = 0;
  for (const latestTs of visitDayLatestTs.values()) {
    if (latestTs >= yearCutoffMs) {
      visitsCountYear += 1;
    }
  }

  let avgDaysBetweenVisits: number | undefined;
  if (distinctDays.length >= 2) {
    const firstDayMs = dateStrToUtcDayMs(distinctDays[0]!);
    const lastDayMs = dateStrToUtcDayMs(distinctDays[distinctDays.length - 1]!);
    const spanDays = Math.max(0, (lastDayMs - firstDayMs) / DAY_MS);
    avgDaysBetweenVisits = roundOneDecimal(spanDays / (distinctDays.length - 1));
  }

  // Recency-weighted score per center so recent visits (last 90d = 4x, last 365d = 3x)
  // outweigh older historical visits (1x) when a client switches their usual center.
  const recent90CutoffMs = nowMs - 90 * DAY_MS;
  const centerScores = new Map<number, { count: number; latestTs: number }>();
  for (const [centerIndex, dayMap] of centerDays.entries()) {
    let latestTs = 0;
    let weightedScore = 0;
    for (const ts of dayMap.values()) {
      if (ts > latestTs) latestTs = ts;
      if (ts >= recent90CutoffMs) {
        weightedScore += 4;
      } else if (ts >= yearCutoffMs) {
        weightedScore += 3;
      } else {
        weightedScore += 1;
      }
    }
    centerScores.set(centerIndex, { count: weightedScore, latestTs });
  }
  const favoriteCenterIndex = pickTopWithRecency(centerScores);

  // 2. Worker & treatment preferences from bookings
  let lastWorkerId: string | undefined;
  let lastWorkerTs = -1;
  const workerCounts = new Map<string, { count: number; latestTs: number }>();
  const treatmentCounts = new Map<string, { count: number; latestTs: number }>();

  for (const booking of bookings) {
    if (booking.workerId) {
      if (booking.timestamp >= lastWorkerTs) {
        lastWorkerTs = booking.timestamp;
        lastWorkerId = booking.workerId;
      }
      const prev = workerCounts.get(booking.workerId);
      workerCounts.set(booking.workerId, {
        count: (prev?.count ?? 0) + 1,
        latestTs: Math.max(prev?.latestTs ?? 0, booking.timestamp),
      });
    }
    for (const trId of booking.treatments) {
      const clean = trId.trim();
      if (!clean) continue;
      const prev = treatmentCounts.get(clean);
      treatmentCounts.set(clean, {
        count: (prev?.count ?? 0) + 1,
        latestTs: Math.max(prev?.latestTs ?? 0, booking.timestamp),
      });
    }
  }

  const favoriteWorkerId = pickTopWithRecency(workerCounts);
  const favoriteTreatmentId = pickTopWithRecency(treatmentCounts);

  // 3. Total spend & last-12m spend from cash
  let totalSpentRaw = 0;
  let totalSpentYearRaw = 0;
  for (const entry of cash) {
    if (!Number.isFinite(entry.amount)) continue;
    totalSpentRaw += entry.amount;
    if (entry.timestamp >= yearCutoffMs) {
      totalSpentYearRaw += entry.amount;
    }
  }

  const stats: ClientStats = {
    ...(firstVisited !== undefined ? { firstVisited } : {}),
    visitsCount,
    visitsCountYear,
    ...(avgDaysBetweenVisits !== undefined ? { avgDaysBetweenVisits } : {}),
    totalSpent: roundCurrency(totalSpentRaw),
    totalSpentYear: roundCurrency(totalSpentYearRaw),
    ...(favoriteCenterIndex !== undefined ? { favoriteCenterIndex } : {}),
    ...(lastWorkerId !== undefined ? { lastWorkerId } : {}),
    ...(favoriteWorkerId !== undefined ? { favoriteWorkerId } : {}),
    ...(favoriteTreatmentId !== undefined ? { favoriteTreatmentId } : {}),
    updatedAt: nowMs,
  };

  return {
    ...(lastVisited !== undefined ? { lastVisited } : {}),
    ...(lastVisitedCenterIndex !== undefined ? { lastVisitedCenterIndex } : {}),
    stats,
  };
}

async function loadSharedContext(db: Db): Promise<SharedContext> {
  const [rawCenters, rawWorkers, rawCalendars] = await Promise.all([
    db.collection("centers").find({}).toArray(),
    db.collection("workers").find({}).toArray(),
    db.collection("calendars").find({}).toArray(),
  ]);

  const centerById = new Map<string, RawCenterInfo>();
  const physicalCenters: RawCenterInfo[] = [];
  for (const raw of rawCenters) {
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const index = typeof raw.index === "number" ? raw.index : -1;
    if (!id || index < 0) continue;
    const info: RawCenterInfo = {
      id,
      index,
      physical: raw.physical === true,
      labelLower: typeof raw.label === "string" ? raw.label.trim().toLowerCase() : "",
    };
    centerById.set(id, info);
    if (info.physical) {
      physicalCenters.push(info);
    }
  }

  const workerById = new Map<string, RawWorkerInfo>();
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

  return {
    calendars,
    centerById,
    physicalCenters,
    workerById,
    slotCache: new Map(),
  };
}

function resolveBookingCenterIndex(
  ctx: SharedContext,
  worker: RawWorkerInfo | undefined,
  dateStr: string,
  label: unknown,
): number | undefined {
  if (worker) {
    let slots = ctx.slotCache.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(ctx.calendars, dateStr);
      ctx.slotCache.set(dateStr, slots);
    }
    const matchedSlot = slots.find((s) => s.workerIndex === worker.index);
    if (matchedSlot) {
      return matchedSlot.centerIndex;
    }
  }

  if (typeof label === "string" && label.trim()) {
    const lower = label.trim().toLowerCase();
    const matchedCenter = ctx.physicalCenters.find(
      (c) => (c.labelLower && lower.includes(c.labelLower)) || lower.includes(c.id.toLowerCase()),
    );
    if (matchedCenter) {
      return matchedCenter.index;
    }
  }

  return undefined;
}

/** Recomputes and writes `lastVisited`, `lastVisitedCenterIndex`, and `stats` for a batch of clients. */
export async function recomputeClientStatsForBatch(params: {
  db: Db;
  ctx: SharedContext;
  clientIds: string[];
  nowMs: number;
  dryRun: boolean;
}): Promise<number> {
  const { db, ctx, clientIds, nowMs, dryRun } = params;
  if (clientIds.length === 0) return 0;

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
        {
          clientId: { $in: clientIdValues },
          start: { $lte: nowMs },
        },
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
        {
          clientId: { $in: clientIdValues },
          date: { $lte: nowMs },
        },
        {
          projection: { clientId: 1, date: 1, amount: 1, user: 1 },
        },
      )
      .toArray(),
    db
      .collection("bonus")
      .find(
        { clientId: { $in: clientIdValues } },
        {
          projection: { clientId: 1, transactions: 1 },
        },
      )
      .toArray(),
  ]);

  const userById = new Map<
    string,
    { _id: unknown; lastVisited?: number; lastVisitedCenterIndex?: number }
  >();
  for (const u of rawUsers) {
    const id = normalizeClientId(u._id);
    if (!id) continue;
    userById.set(id, {
      _id: u._id,
      lastVisited: typeof u.lastVisited === "number" ? u.lastVisited : undefined,
      lastVisitedCenterIndex:
        typeof u.lastVisitedCenterIndex === "number" ? u.lastVisitedCenterIndex : undefined,
    });
  }

  const visitsByClient = new Map<string, ClientVisitEvent[]>();
  const bookingsByClient = new Map<string, ClientBookingEvent[]>();
  const cashByClient = new Map<string, ClientCashEvent[]>();

  const pushVisit = (clientId: string, event: ClientVisitEvent) => {
    let arr = visitsByClient.get(clientId);
    if (!arr) {
      arr = [];
      visitsByClient.set(clientId, arr);
    }
    arr.push(event);
  };

  for (const b of rawBookings) {
    if (b.processId === DAY_NOTE_PROCESS_ID) continue;
    const clientId = normalizeClientId(b.clientId);
    if (!clientId) continue;
    const start = typeof b.start === "number" && Number.isFinite(b.start) ? b.start : 0;
    if (start <= 0 || start > nowMs) continue;

    const workerId = typeof b.workerId === "string" ? b.workerId.trim() : "";
    const worker = workerId ? ctx.workerById.get(workerId) : undefined;
    if (worker?.isWaitingList) continue;

    const dateStr = getMadridDateParts(start).dateStr;
    const centerIndex = resolveBookingCenterIndex(ctx, worker, dateStr, b.label);

    pushVisit(clientId, { timestamp: start, dateStr, centerIndex });

    const treatments = Array.isArray(b.treatments)
      ? b.treatments.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      : [];
    let clientBookings = bookingsByClient.get(clientId);
    if (!clientBookings) {
      clientBookings = [];
      bookingsByClient.set(clientId, clientBookings);
    }
    clientBookings.push({ timestamp: start, workerId, treatments });
  }

  for (const c of rawCash) {
    const clientId = normalizeClientId(c.clientId);
    if (!clientId) continue;
    const date = typeof c.date === "number" && Number.isFinite(c.date) ? c.date : 0;
    if (date <= 0 || date > nowMs) continue;

    const amount = typeof c.amount === "number" && Number.isFinite(c.amount) ? c.amount : 0;
    let clientCash = cashByClient.get(clientId);
    if (!clientCash) {
      clientCash = [];
      cashByClient.set(clientId, clientCash);
    }
    clientCash.push({ timestamp: date, amount });

    const centerId = typeof c.user === "string" ? c.user.trim() : "";
    const center = centerId ? ctx.centerById.get(centerId) : undefined;
    if (center?.physical) {
      pushVisit(clientId, {
        timestamp: date,
        dateStr: getMadridDateParts(date).dateStr,
        centerIndex: center.index,
      });
    }
  }

  for (const bon of rawBonuses) {
    const clientId = normalizeClientId(bon.clientId);
    if (!clientId || !Array.isArray(bon.transactions)) continue;
    for (const tr of bon.transactions) {
      if (!tr || typeof tr !== "object") continue;
      const created =
        typeof (tr as { created?: unknown }).created === "number"
          ? ((tr as { created: number }).created)
          : 0;
      if (created <= 0 || created > nowMs) continue;
      const centerId =
        typeof (tr as { centerId?: unknown }).centerId === "string"
          ? ((tr as { centerId: string }).centerId).trim()
          : "";
      const center = centerId ? ctx.centerById.get(centerId) : undefined;
      if (center?.physical) {
        pushVisit(clientId, {
          timestamp: created,
          dateStr: getMadridDateParts(created).dateStr,
          centerIndex: center.index,
        });
      }
    }
  }

  const bulkOps: AnyBulkWriteOperation[] = [];
  for (const clientId of clientIds) {
    const existingUser = userById.get(clientId);
    if (!existingUser) continue;

    const snapshot = computeClientSnapshot({
      visits: visitsByClient.get(clientId) ?? [],
      bookings: bookingsByClient.get(clientId) ?? [],
      cash: cashByClient.get(clientId) ?? [],
      nowMs,
      existingLastVisited: existingUser.lastVisited,
      existingLastVisitedCenterIndex: existingUser.lastVisitedCenterIndex,
    });

    const $set: Record<string, unknown> = {
      stats: snapshot.stats,
    };
    if (snapshot.lastVisited !== undefined) {
      $set.lastVisited = snapshot.lastVisited;
    }
    if (snapshot.lastVisitedCenterIndex !== undefined) {
      $set.lastVisitedCenterIndex = snapshot.lastVisitedCenterIndex;
    }

    bulkOps.push({
      updateOne: {
        filter: { _id: existingUser._id as ObjectId },
        update: { $set },
      },
    });
  }

  if (bulkOps.length === 0) return 0;

  if (!dryRun) {
    await db.collection("users").bulkWrite(bulkOps, { ordered: false });
  }

  return bulkOps.length;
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

  const [todayBookings, todayCash, todayBonuses] = await Promise.all([
    db
      .collection("bookings")
      .find(
        {
          start: { $gte: dayStartMs, $lte: Math.min(dayEndMs, nowMs) },
          processId: { $ne: DAY_NOTE_PROCESS_ID },
        },
        { projection: { clientId: 1 } },
      )
      .toArray(),
    db
      .collection("cash")
      .find(
        { date: { $gte: dayStartMs, $lte: Math.min(dayEndMs, nowMs) } },
        { projection: { clientId: 1 } },
      )
      .toArray(),
    db
      .collection("bonus")
      .find(
        {
          "transactions.created": { $gte: dayStartMs, $lte: Math.min(dayEndMs, nowMs) },
        },
        { projection: { clientId: 1 } },
      )
      .toArray(),
  ]);

  const touchedIds = new Set<string>();
  for (const b of todayBookings) {
    const id = normalizeClientId(b.clientId);
    if (id) touchedIds.add(id);
  }
  for (const c of todayCash) {
    const id = normalizeClientId(c.clientId);
    if (id) touchedIds.add(id);
  }
  for (const bon of todayBonuses) {
    const id = normalizeClientId(bon.clientId);
    if (id) touchedIds.add(id);
  }

  const clientIds = Array.from(touchedIds);
  if (clientIds.length === 0) {
    logger?.info({ dateStr, clientsTouched: 0 }, "Daily client stats job: no active clients today");
    return {
      dateStr,
      clientsTouched: 0,
      clientsUpdated: 0,
      dryRun,
    };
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

  const [bookingClientIds, cashClientIds, bonusClientIds] = await Promise.all([
    db.collection("bookings").distinct("clientId", {
      processId: { $ne: DAY_NOTE_PROCESS_ID },
      start: { $lte: nowMs },
    }),
    db.collection("cash").distinct("clientId", { date: { $lte: nowMs } }),
    db.collection("bonus").distinct("clientId", {}),
  ]);

  const allIds = new Set<string>();
  for (const raw of [...bookingClientIds, ...cashClientIds, ...bonusClientIds]) {
    const id = normalizeClientId(raw);
    if (id) allIds.add(id);
  }

  let candidateIds = Array.from(allIds);
  const totalCandidates = candidateIds.length;
  if (options.limit !== undefined && options.limit > 0) {
    candidateIds = candidateIds.slice(0, options.limit);
  }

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
