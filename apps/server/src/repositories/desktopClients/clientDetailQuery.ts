import { desktopClientDetailSchema, type DesktopClientDetail } from "@in-and-out/domain";
import type { Db } from "mongodb";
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
  if (visitsCountYear >= 5 || totalSpentYear >= 400) return "vip";
  if (visitsCountYear >= 3 || totalSpentYear >= 200) return "frequent";
  if (visitsCount >= 2) return "regular";
  if (visitsCount === 1) return "new";
  return null;
}

function isClientAtRisk(visitsCountYear: number, lastVisitedMs: number | null): boolean {
  if (visitsCountYear < 2 || lastVisitedMs === null) return false;
  const daysSinceLastVisit = (Date.now() - lastVisitedMs) / MS_PER_DAY;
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
}): Promise<DesktopClientDetail["stats"]> {
  const { db, rawStats, rawCenters, lastVisitedMs } = params;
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
    atRisk: isClientAtRisk(visitsCountYear, lastVisitedMs),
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

/** Fetches a single client's basic profile details for `/clientes/:id`. */
export async function fetchDesktopClientById(
  db: Db,
  clientId: string,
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
  const notifications = isObjectRecord(doc.notifications) ? doc.notifications : null;
  const userSource = asStringOrEmpty(doc.user);
  const lastVisitedCenterIndex =
    typeof doc.lastVisitedCenterIndex === "number" ? doc.lastVisitedCenterIndex : undefined;
  const lastVisitedMs = asOptionalTimestamp(doc.lastVisited);
  const rawStats = extractValidRawStats(doc);

  const statsSummary = rawStats
    ? await buildClientStatsSummary({ db, rawStats, rawCenters, lastVisitedMs })
    : undefined;

  return desktopClientDetailSchema.parse({
    id,
    name: asStringOrEmpty(doc.name),
    surname: asStringOrEmpty(doc.surname),
    tel: asStringOrEmpty(doc.tel),
    email: asStringOrEmpty(doc.email),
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
    ...(statsSummary ? { stats: statsSummary } : {}),
  });
}
