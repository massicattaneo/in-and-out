import {
  desktopClientDetailSchema,
  FREQUENT_ANNUAL_MIN_VISITS,
  FREQUENT_ANNUAL_SPEND_EUR,
  isVipClient,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { hasClientUpcomingBooking } from "../upcomingBookingClients.js";
import {
  asIdString,
  asNonNegativeInt,
  asOptionalFiniteNumber,
  asOptionalNonEmptyString,
  asOptionalTimestamp,
  asStringOrEmpty,
  buildDesktopClientIdFilter,
  isObjectRecord,
} from "./clientRecordParsing.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const RECENT_REVIEW_WINDOW_MS = 14 * MS_PER_DAY;

interface RawClientStats {
  firstVisited?: unknown;
  visitsCount?: unknown;
  visitsCountYear?: unknown;
  avgDaysBetweenVisits?: unknown;
  totalSpentYear?: unknown;
  favoriteCenterIndex?: unknown;
  lastWorkerId?: unknown;
  favoriteWorkerId?: unknown;
  favoriteTreatmentId?: unknown;
  updatedAt?: unknown;
}

type ClientLoyaltyTier = NonNullable<DesktopClientDetail["stats"]>["tier"];

// Qualitative loyalty indicator only — monetary spend is intentionally never exposed to center UI.
function computeLoyaltyTier(
  visitsCount: number,
  visitsCountYear: number,
  totalSpentYear: number,
): ClientLoyaltyTier {
  if (isVipClient(visitsCountYear, totalSpentYear)) return "vip";
  if (
    visitsCountYear >= FREQUENT_ANNUAL_MIN_VISITS ||
    totalSpentYear >= FREQUENT_ANNUAL_SPEND_EUR
  ) {
    return "frequent";
  }
  if (visitsCount >= 2) return "regular";
  if (visitsCount === 1) return "new";
  return null;
}

function isClientAtRisk(
  visitsCountYear: number,
  lastVisitedMs: number | null,
  nowMs: number,
  hasUpcomingBooking: boolean,
): boolean {
  if (hasUpcomingBooking || visitsCountYear < 2 || lastVisitedMs === null) return false;
  const daysSinceLastVisit = (nowMs - lastVisitedMs) / MS_PER_DAY;
  return daysSinceLastVisit >= 60 && daysSinceLastVisit <= 180;
}

function findCenterLabelByIndex(
  rawCenters: readonly Record<string, unknown>[],
  centerIndex: number | undefined,
): string | null {
  if (centerIndex === undefined) return null;
  const matched = rawCenters.find((center) => center.index === centerIndex);
  return typeof matched?.label === "string" ? matched.label : null;
}

function resolveLastVisitedCenterLabel(
  rawCenters: readonly Record<string, unknown>[],
  lastVisitedCenterIndex: number | undefined,
  userSource: string,
): string | null {
  if (lastVisitedCenterIndex !== undefined) {
    return findCenterLabelByIndex(rawCenters, lastVisitedCenterIndex);
  }
  const matched = rawCenters.find((center) => center.id === userSource);
  return typeof matched?.label === "string" ? matched.label : null;
}

function resolveWorkerDisplayName(workerDoc: Record<string, unknown>, workerId: string): string {
  return (
    asOptionalNonEmptyString(workerDoc.label) ??
    asOptionalNonEmptyString(workerDoc.fullName) ??
    workerId
  );
}

function buildWorkerNameById(workerDocs: readonly Record<string, unknown>[]): Map<string, string> {
  const workerNameById = new Map<string, string>();
  for (const worker of workerDocs) {
    const wid = asStringOrEmpty(worker.id);
    if (!wid) continue;
    workerNameById.set(wid, resolveWorkerDisplayName(worker, wid));
  }
  return workerNameById;
}

async function lookupFavoriteCatalogLabels(
  db: Db,
  refs: {
    favWorkerId: string | null;
    lastWorkerId: string | null;
    favTreatmentId: string | null;
  },
): Promise<{
  workerNameById: Map<string, string>;
  favoriteTreatmentTitle: string | null;
}> {
  const workerIdsToLookup = Array.from(
    new Set([refs.favWorkerId, refs.lastWorkerId].filter((v): v is string => Boolean(v))),
  );

  const [workerDocs, treatmentDoc] = await Promise.all([
    workerIdsToLookup.length > 0
      ? db
          .collection("workers")
          .find({ id: { $in: workerIdsToLookup } })
          .toArray()
          .catch(() => [])
      : Promise.resolve([]),
    refs.favTreatmentId
      ? db
          .collection("treatments")
          .findOne({ id: refs.favTreatmentId })
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const treatmentTitle =
    treatmentDoc && isObjectRecord(treatmentDoc)
      ? asOptionalNonEmptyString(treatmentDoc.title)
      : null;

  return {
    workerNameById: buildWorkerNameById(workerDocs as Record<string, unknown>[]),
    favoriteTreatmentTitle: treatmentTitle ?? refs.favTreatmentId,
  };
}

async function buildClientStatsSummary(params: {
  db: Db;
  rawStats: RawClientStats;
  rawCenters: readonly Record<string, unknown>[];
  lastVisitedMs: number | null;
  nowMs: number;
  hasUpcomingBooking: boolean;
}): Promise<DesktopClientDetail["stats"]> {
  const { db, rawStats, rawCenters, lastVisitedMs, nowMs, hasUpcomingBooking } = params;
  const visitsCount = asNonNegativeInt(rawStats.visitsCount);
  const visitsCountYear = asNonNegativeInt(rawStats.visitsCountYear);
  const totalSpentYear = asOptionalFiniteNumber(rawStats.totalSpentYear) ?? 0;

  const favCenterIdx =
    typeof rawStats.favoriteCenterIndex === "number" ? rawStats.favoriteCenterIndex : undefined;
  const favWorkerId = asOptionalNonEmptyString(rawStats.favoriteWorkerId);
  const lastWorkerId = asOptionalNonEmptyString(rawStats.lastWorkerId);
  const favTreatmentId = asOptionalNonEmptyString(rawStats.favoriteTreatmentId);

  const { workerNameById, favoriteTreatmentTitle } = await lookupFavoriteCatalogLabels(db, {
    favWorkerId,
    lastWorkerId,
    favTreatmentId,
  });

  return {
    tier: computeLoyaltyTier(visitsCount, visitsCountYear, totalSpentYear),
    atRisk: isClientAtRisk(visitsCountYear, lastVisitedMs, nowMs, hasUpcomingBooking),
    firstVisited: asOptionalTimestamp(rawStats.firstVisited),
    visitsCount,
    visitsCountYear,
    avgDaysBetweenVisits: asOptionalFiniteNumber(rawStats.avgDaysBetweenVisits),
    favoriteCenterLabel: findCenterLabelByIndex(rawCenters, favCenterIdx),
    favoriteWorkerName: favWorkerId ? (workerNameById.get(favWorkerId) ?? favWorkerId) : null,
    lastWorkerName: lastWorkerId ? (workerNameById.get(lastWorkerId) ?? lastWorkerId) : null,
    favoriteTreatmentTitle,
  };
}

function extractValidRawStats(doc: Record<string, unknown>): RawClientStats | null {
  if (!isObjectRecord(doc.stats)) return null;
  const stats = doc.stats as RawClientStats;
  return typeof stats.updatedAt === "number" && stats.updatedAt > 0 ? stats : null;
}

function buildClientOrIdFilter(field: "clientId" | "userId", id: string): Record<string, unknown> {
  if (ObjectId.isValid(id)) {
    return { $or: [{ [field]: id }, { [field]: new ObjectId(id) }] };
  }
  return { [field]: id };
}

async function safeFindOne(
  db: Db,
  collectionName: string,
  filter: Record<string, unknown>,
): Promise<unknown> {
  try {
    return await db.collection(collectionName).findOne(filter, { projection: { _id: 1 } });
  } catch {
    return null;
  }
}

async function computeCanRequestReview(params: {
  db: Db;
  clientId: string;
  lastVisitedMs: number | null;
  nowMs: number;
}): Promise<boolean> {
  const twoWeeksAgoMs = params.nowMs - RECENT_REVIEW_WINDOW_MS;
  const hasRecentLastVisit =
    params.lastVisitedMs !== null &&
    params.lastVisitedMs >= twoWeeksAgoMs &&
    params.lastVisitedMs <= params.nowMs;

  const clientIdFilter = buildClientOrIdFilter("clientId", params.clientId);
  const userIdFilter = buildClientOrIdFilter("userId", params.clientId);

  const [recentBooking, existingReview, existingReviewComm] = await Promise.all([
    hasRecentLastVisit
      ? Promise.resolve({ _id: "from-last-visited" })
      : safeFindOne(params.db, "bookings", {
          ...clientIdFilter,
          processId: { $ne: 96 },
          start: { $gte: twoWeeksAgoMs, $lte: params.nowMs },
        }),
    safeFindOne(params.db, "reviews", userIdFilter),
    safeFindOne(params.db, "communications", { ...clientIdFilter, action: "googleReview" }),
  ]);

  return Boolean(recentBooking) && !existingReview && !existingReviewComm;
}

function resolveReviewCenterId(
  rawCenters: readonly Record<string, unknown>[],
  lastVisitedCenterIndex: number | undefined,
  favoriteCenterIndex: number | undefined,
  userSource: string,
): string | null {
  for (const idx of [lastVisitedCenterIndex, favoriteCenterIndex]) {
    if (idx === undefined) continue;
    const match = rawCenters.find((c) => c.index === idx);
    const matchedId = match ? asOptionalNonEmptyString(match.id) : null;
    if (matchedId) return matchedId;
  }
  const byUser = rawCenters.find((c) => c.id === userSource);
  return byUser ? asOptionalNonEmptyString(byUser.id) : null;
}

function assembleDesktopClientDetail(params: {
  id: string;
  doc: Record<string, unknown>;
  rawCenters: readonly Record<string, unknown>[];
  lastVisitedCenterIndex: number | undefined;
  favCenterIdx: number | undefined;
  lastVisitedMs: number | null;
  statsSummary: DesktopClientDetail["stats"];
  canRequestReview: boolean;
}): DesktopClientDetail {
  const { id, doc, rawCenters, lastVisitedCenterIndex, favCenterIdx, lastVisitedMs } = params;
  const notifications = isObjectRecord(doc.notifications) ? doc.notifications : null;
  const userSource = asStringOrEmpty(doc.user);

  return desktopClientDetailSchema.parse({
    id,
    name: asStringOrEmpty(doc.name),
    surname: asStringOrEmpty(doc.surname),
    tel: asStringOrEmpty(doc.tel),
    email: asStringOrEmpty(doc.email),
    emailBounced: doc.emailBounced === true,
    emailBounceReason: asOptionalNonEmptyString(doc.emailBounceReason),
    user: userSource,
    notes: asStringOrEmpty(doc.notes),
    wantsNewsletter: notifications?.promotions !== "none",
    inactive: doc.deleted === true || doc.isSmartInactive === true,
    created: asOptionalTimestamp(doc.created),
    lastVisited: lastVisitedMs,
    lastVisitedCenterLabel: resolveLastVisitedCenterLabel(
      rawCenters,
      lastVisitedCenterIndex,
      userSource,
    ),
    lastActionOnline: asOptionalTimestamp(doc.lastActionOnline),
    canRequestReview: params.canRequestReview,
    reviewCenterId: params.canRequestReview
      ? resolveReviewCenterId(rawCenters, lastVisitedCenterIndex, favCenterIdx, userSource)
      : null,
    ...(params.statsSummary ? { stats: params.statsSummary } : {}),
  });
}

/** Fetches a single client's basic profile details for `/clientes/:id`. */
export async function fetchDesktopClientById(
  db: Db,
  clientId: string,
  nowMs = Date.now(),
): Promise<DesktopClientDetail | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const [rawClient, rawCenterDocs] = await Promise.all([
    db.collection("users").findOne(buildDesktopClientIdFilter(trimmed)),
    db.collection("centers").find({}).toArray(),
  ]);

  if (!rawClient) return null;
  const doc = rawClient as Record<string, unknown>;
  const id = asIdString(doc._id);
  if (!id) return null;

  const rawCenters = rawCenterDocs as Record<string, unknown>[];
  const lastVisitedCenterIndex =
    typeof doc.lastVisitedCenterIndex === "number" ? doc.lastVisitedCenterIndex : undefined;
  const lastVisitedMs = asOptionalTimestamp(doc.lastVisited);
  const rawStats = extractValidRawStats(doc);
  const favCenterIdx =
    typeof rawStats?.favoriteCenterIndex === "number" ? rawStats.favoriteCenterIndex : undefined;

  const [hasUpcomingBooking, canRequestReview] = await Promise.all([
    rawStats ? hasClientUpcomingBooking(db, id, nowMs) : Promise.resolve(false),
    computeCanRequestReview({ db, clientId: id, lastVisitedMs, nowMs }),
  ]);

  const statsSummary = rawStats
    ? await buildClientStatsSummary({
        db,
        rawStats,
        rawCenters,
        lastVisitedMs,
        nowMs,
        hasUpcomingBooking,
      })
    : undefined;

  return assembleDesktopClientDetail({
    id,
    doc,
    rawCenters,
    lastVisitedCenterIndex,
    favCenterIdx,
    lastVisitedMs,
    statsSummary,
    canRequestReview,
  });
}
