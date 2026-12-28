import {
  desktopAtRiskClientsResponseSchema,
  type CenterDoc,
  type DesktopAtRiskClient,
  type DesktopAtRiskClientsResponse,
  type DesktopAtRiskRange,
  type DesktopAtRiskRangeCounts,
  type DesktopUser,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { fetchActivePhysicalCenters } from "../centers.js";
import { resolveDesktopAllowedCenters } from "../desktopAuth.js";
import { fetchClientsWithUpcomingBookings } from "../upcomingBookingClients.js";
import {
  asIdString,
  asNonNegativeInt,
  asOptionalFiniteNumber,
  asOptionalTimestamp,
  asStringOrEmpty,
  isObjectRecord,
} from "./clientRecordParsing.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const AT_RISK_MIN_DAYS = 60;
const AT_RISK_MAX_DAYS = 180;
const AT_RISK_MIN_VISITS = 2;
const DEFAULT_LIMIT = 50;
const MAX_SCAN_DOCS = 2000;

type BucketKey = Exclude<DesktopAtRiskRange, "all">;

function classifyAtRiskBucket(daysSinceLastVisit: number): BucketKey | null {
  if (daysSinceLastVisit < AT_RISK_MIN_DAYS || daysSinceLastVisit > AT_RISK_MAX_DAYS) {
    return null;
  }
  if (daysSinceLastVisit < 90) return "60-90";
  if (daysSinceLastVisit < 120) return "90-120";
  if (daysSinceLastVisit < 150) return "120-150";
  return "150-180";
}

function buildCenterFilterClauses(
  allowedCenterIds: readonly string[],
  centers: readonly CenterDoc[],
): Record<string, unknown>[] {
  const allowedSet = new Set(allowedCenterIds);
  const allowedIndexes = centers.filter((c) => allowedSet.has(c.id)).map((c) => c.index);
  const clauses: Record<string, unknown>[] = [];
  if (allowedIndexes.length > 0) {
    clauses.push(
      { "stats.favoriteCenterIndex": { $in: allowedIndexes } },
      { lastVisitedCenterIndex: { $in: allowedIndexes } },
    );
  }
  clauses.push({
    "stats.favoriteCenterIndex": { $exists: false },
    lastVisitedCenterIndex: { $exists: false },
    user: { $in: [...allowedCenterIds] },
  });
  return clauses;
}

function buildAtRiskFilter(params: {
  allowedCenterIds: readonly string[];
  centers: readonly CenterDoc[];
  nowMs: number;
}): Record<string, unknown> {
  const minLastVisitedMs = params.nowMs - AT_RISK_MAX_DAYS * DAY_MS;
  const maxLastVisitedMs = params.nowMs - AT_RISK_MIN_DAYS * DAY_MS;
  const filter: Record<string, unknown> = {
    deleted: { $ne: true },
    isSmartInactive: { $ne: true },
    "stats.visitsCountYear": { $gte: AT_RISK_MIN_VISITS },
    lastVisited: { $gte: minLastVisitedMs, $lte: maxLastVisitedMs },
  };

  if (params.allowedCenterIds.length > 0) {
    filter.$or = buildCenterFilterClauses(params.allowedCenterIds, params.centers);
  }

  return filter;
}

function resolveClientCenterLabel(
  raw: Record<string, unknown>,
  centerByIndex: ReadonlyMap<number, CenterDoc>,
  centerById: ReadonlyMap<string, CenterDoc>,
): string | null {
  const stats = isObjectRecord(raw.stats) ? raw.stats : null;
  const favIdx = asOptionalFiniteNumber(stats?.favoriteCenterIndex);
  if (favIdx !== null && centerByIndex.has(favIdx)) {
    return centerByIndex.get(favIdx)!.label;
  }
  const lastIdx = asOptionalFiniteNumber(raw.lastVisitedCenterIndex);
  if (lastIdx !== null && centerByIndex.has(lastIdx)) {
    return centerByIndex.get(lastIdx)!.label;
  }
  const userSlug = asStringOrEmpty(raw.user);
  return userSlug ? (centerById.get(userSlug)?.label ?? null) : null;
}

function mapRawAtRiskClient(
  raw: Record<string, unknown>,
  nowMs: number,
  centerByIndex: ReadonlyMap<number, CenterDoc>,
  centerById: ReadonlyMap<string, CenterDoc>,
): DesktopAtRiskClient | null {
  const id = asIdString(raw._id);
  const lastVisitMs = asOptionalTimestamp(raw.lastVisited);
  if (!id || lastVisitMs === null) return null;

  const stats = isObjectRecord(raw.stats) ? raw.stats : null;
  const notifications = isObjectRecord(raw.notifications) ? raw.notifications : null;
  const visitsCountYear = asNonNegativeInt(stats?.visitsCountYear);
  const daysSinceLastVisit = Math.max(0, Math.floor((nowMs - lastVisitMs) / DAY_MS));

  return {
    id,
    name: asStringOrEmpty(raw.name),
    surname: asStringOrEmpty(raw.surname),
    tel: asStringOrEmpty(raw.tel),
    email: asStringOrEmpty(raw.email),
    emailBounced: raw.emailBounced === true,
    wantsNewsletter: notifications?.promotions !== "none",
    visitsCountYear,
    lastVisitMs,
    daysSinceLastVisit,
    centerLabel: resolveClientCenterLabel(raw, centerByIndex, centerById),
  };
}

function partitionAtRiskClients(
  rawDocs: readonly unknown[],
  params: {
    nowMs: number;
    range: DesktopAtRiskRange;
    limit: number;
    centers: readonly CenterDoc[];
    upcomingClientIds: ReadonlySet<string>;
  },
): { counts: DesktopAtRiskRangeCounts; items: DesktopAtRiskClient[] } {
  const centerByIndex = new Map(params.centers.map((c) => [c.index, c]));
  const centerById = new Map(params.centers.map((c) => [c.id, c]));
  const counts: DesktopAtRiskRangeCounts = {
    all: 0,
    "60-90": 0,
    "90-120": 0,
    "120-150": 0,
    "150-180": 0,
  };
  const items: DesktopAtRiskClient[] = [];

  for (const raw of rawDocs) {
    const mapped = mapRawAtRiskClient(
      raw as Record<string, unknown>,
      params.nowMs,
      centerByIndex,
      centerById,
    );
    if (!mapped || params.upcomingClientIds.has(mapped.id)) continue;
    const bucket = classifyAtRiskBucket(mapped.daysSinceLastVisit);
    if (!bucket) continue;
    counts.all += 1;
    counts[bucket] += 1;
    if ((params.range === "all" || params.range === bucket) && items.length < params.limit) {
      items.push(mapped);
    }
  }

  return { counts, items };
}

/**
 * Fetches regular clients (≥2 visits in the last year) who have not visited in 60–180 days,
 * scoped to the physical centers associated with the logged-in desktop user and filterable by month range.
 */
export async function fetchDesktopAtRiskClients(
  db: Db,
  desktopUser: DesktopUser,
  options: { range?: DesktopAtRiskRange; limit?: number; nowMs?: number } = {},
): Promise<DesktopAtRiskClientsResponse> {
  const nowMs = options.nowMs ?? Date.now();
  const range = options.range ?? "all";
  const limit = Math.min(100, Math.max(1, Math.trunc(options.limit ?? DEFAULT_LIMIT)));
  const centers = await fetchActivePhysicalCenters(db);
  const allowedCenterIds = resolveDesktopAllowedCenters(desktopUser);
  const filter = buildAtRiskFilter({ allowedCenterIds, centers, nowMs });

  const [rawDocs, upcomingClientIds] = await Promise.all([
    db
      .collection("users")
      .find(filter, {
        projection: {
          _id: 1,
          name: 1,
          surname: 1,
          tel: 1,
          email: 1,
          emailBounced: 1,
          "notifications.promotions": 1,
          user: 1,
          lastVisited: 1,
          lastVisitedCenterIndex: 1,
          "stats.visitsCountYear": 1,
          "stats.favoriteCenterIndex": 1,
        },
      })
      .sort({ lastVisited: -1, "stats.visitsCountYear": -1, _id: 1 })
      .limit(MAX_SCAN_DOCS)
      .toArray(),
    fetchClientsWithUpcomingBookings(db, nowMs),
  ]);

  const { counts, items } = partitionAtRiskClients(rawDocs, {
    nowMs,
    range,
    limit,
    centers,
    upcomingClientIds,
  });
  return desktopAtRiskClientsResponseSchema.parse({
    total: counts[range],
    counts,
    items,
  });
}
