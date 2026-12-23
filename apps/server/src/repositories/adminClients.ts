import {
  assertNever,
  roundCurrency,
  type AdminClientPortfolioInput,
  type AdminClientPortfolioOutput,
  type AdminClientPortfolioRow,
  type AdminClientPortfolioSort,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";

interface ClientStatsRecord {
  firstVisited?: number;
  visitsCount?: number;
  visitsCountYear?: number;
  avgDaysBetweenVisits?: number;
  totalSpent?: number;
  totalSpentYear?: number;
  favoriteCenterIndex?: number;
  lastWorkerId?: string;
  favoriteWorkerId?: string;
  favoriteTreatmentId?: string;
  updatedAt?: number;
}

interface PortfolioAggregationResult {
  totalClients?: number;
  withStatsCount?: number;
  newsletterSubscribedCount?: number;
  sumTotalSpent?: number;
  sumYearlySpent?: number;
  sumVisitsYear?: number;
  sumCadence?: number;
  cadenceCount?: number;
}

interface PortfolioDisplayLookups {
  centerByIndex: Map<number, string>;
  workerById: Map<string, string>;
  treatmentById: Map<string, string>;
}

const USER_PORTFOLIO_PROJECTION = {
  _id: 1,
  name: 1,
  surname: 1,
  email: 1,
  tel: 1,
  notifications: 1,
  lastVisited: 1,
  lastVisitedCenterIndex: 1,
  stats: 1,
} as const;

const PORTFOLIO_SUMMARY_GROUP_STAGE = {
  _id: null,
  totalClients: { $sum: 1 },
  withStatsCount: {
    $sum: {
      $cond: [{ $gt: ["$stats.updatedAt", 0] }, 1, 0],
    },
  },
  newsletterSubscribedCount: {
    $sum: {
      $cond: [{ $ne: ["$notifications.promotions", "none"] }, 1, 0],
    },
  },
  sumTotalSpent: { $sum: { $ifNull: ["$stats.totalSpent", 0] } },
  sumYearlySpent: { $sum: { $ifNull: ["$stats.totalSpentYear", 0] } },
  sumVisitsYear: { $sum: { $ifNull: ["$stats.visitsCountYear", 0] } },
  sumCadence: {
    $sum: {
      $cond: [{ $gt: ["$stats.avgDaysBetweenVisits", 0] }, "$stats.avgDaysBetweenVisits", 0],
    },
  },
  cadenceCount: {
    $sum: {
      $cond: [{ $gt: ["$stats.avgDaysBetweenVisits", 0] }, 1, 0],
    },
  },
} as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function round2(n: number): number {
  return roundCurrency(n);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function resolveSortSpec(sortBy: AdminClientPortfolioSort): Record<string, 1 | -1> {
  switch (sortBy) {
    case "totalSpent":
      return { "stats.totalSpent": -1, lastVisited: -1 };
    case "visitsCountYear":
      return { "stats.visitsCountYear": -1, "stats.totalSpentYear": -1 };
    case "visitsCount":
      return { "stats.visitsCount": -1, "stats.totalSpent": -1 };
    case "lastVisited":
      return { lastVisited: -1 };
    case "avgDaysBetweenVisits":
      return { "stats.avgDaysBetweenVisits": 1, "stats.visitsCount": -1 };
    case "totalSpentYear":
      return { "stats.totalSpentYear": -1, "stats.visitsCountYear": -1, lastVisited: -1 };
    default:
      return assertNever(sortBy, "resolveSortSpec");
  }
}

function buildPortfolioRowFilter(
  baseFilter: Record<string, unknown>,
  input: AdminClientPortfolioInput | undefined,
  sortBy: AdminClientPortfolioSort,
): Record<string, unknown> {
  const rowFilter: Record<string, unknown> = { ...baseFilter };

  if (input?.centerIndex !== undefined) {
    rowFilter.$or = [
      { "stats.favoriteCenterIndex": input.centerIndex },
      { lastVisitedCenterIndex: input.centerIndex },
    ];
  }

  const search = input?.search?.trim() ?? "";
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    const searchCond = {
      $or: [{ name: regex }, { surname: regex }, { email: regex }, { tel: regex }],
    };
    if (rowFilter.$or) {
      rowFilter.$and = [{ $or: rowFilter.$or }, searchCond];
      delete rowFilter.$or;
    } else {
      rowFilter.$or = searchCond.$or;
    }
  }

  if (sortBy === "avgDaysBetweenVisits") {
    rowFilter["stats.avgDaysBetweenVisits"] = { $exists: true, $gt: 0 };
  }

  return rowFilter;
}

function indexCentersByNumber(rawCenters: Document[]): Map<number, string> {
  const centerByIndex = new Map<number, string>();
  for (const center of rawCenters) {
    if (typeof center.index === "number" && typeof center.label === "string") {
      centerByIndex.set(center.index, center.label);
    }
  }
  return centerByIndex;
}

function indexWorkersById(rawWorkers: Document[]): Map<string, string> {
  const workerById = new Map<string, string>();
  for (const worker of rawWorkers) {
    if (typeof worker.id !== "string") continue;
    const label = typeof worker.label === "string" ? worker.label.trim() : "";
    const fullName = typeof worker.fullName === "string" ? worker.fullName.trim() : "";
    workerById.set(worker.id, label || fullName || worker.id);
  }
  return workerById;
}

function indexTreatmentsById(rawTreatments: Document[]): Map<string, string> {
  const treatmentById = new Map<string, string>();
  for (const treatment of rawTreatments) {
    if (typeof treatment.id === "string" && typeof treatment.title === "string") {
      treatmentById.set(treatment.id, treatment.title.trim());
    }
  }
  return treatmentById;
}

function buildPortfolioDisplayLookups(
  rawCenters: Document[],
  rawWorkers: Document[],
  rawTreatments: Document[],
): PortfolioDisplayLookups {
  return {
    centerByIndex: indexCentersByNumber(rawCenters),
    workerById: indexWorkersById(rawWorkers),
    treatmentById: indexTreatmentsById(rawTreatments),
  };
}

function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNullableNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function readNumberOrZero(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

function readCurrencyOrZero(value: unknown): number {
  return typeof value === "number" ? round2(value) : 0;
}

function resolveLabelFromMap(map: Map<string, string>, key: string | undefined): string | null {
  return key ? (map.get(key) ?? key) : null;
}

function extractClientStats(doc: Document): ClientStatsRecord | undefined {
  return doc.stats && typeof doc.stats === "object" ? (doc.stats as ClientStatsRecord) : undefined;
}

function wantsPromotionsNewsletter(doc: Document): boolean {
  const notifications =
    doc.notifications && typeof doc.notifications === "object"
      ? (doc.notifications as { promotions?: string })
      : undefined;
  return notifications?.promotions !== "none";
}

function resolveFavoriteCenterLabel(
  doc: Document,
  stats: ClientStatsRecord | undefined,
  centerByIndex: Map<number, string>,
): string | null {
  const favCenterIdx =
    typeof stats?.favoriteCenterIndex === "number"
      ? stats.favoriteCenterIndex
      : typeof doc.lastVisitedCenterIndex === "number"
        ? doc.lastVisitedCenterIndex
        : undefined;
  return favCenterIdx !== undefined ? (centerByIndex.get(favCenterIdx) ?? null) : null;
}

function mapPortfolioRow(doc: Document, lookups: PortfolioDisplayLookups): AdminClientPortfolioRow {
  const stats = extractClientStats(doc);

  return {
    id: String(doc._id),
    name: readTrimmedString(doc.name),
    surname: readTrimmedString(doc.surname),
    email: readTrimmedString(doc.email),
    tel: readTrimmedString(doc.tel),
    wantsNewsletter: wantsPromotionsNewsletter(doc),
    firstVisited: readNullableNumber(stats?.firstVisited),
    lastVisited: readNullableNumber(doc.lastVisited),
    visitsCount: readNumberOrZero(stats?.visitsCount),
    visitsCountYear: readNumberOrZero(stats?.visitsCountYear),
    avgDaysBetweenVisits: readNullableNumber(stats?.avgDaysBetweenVisits),
    totalSpent: readCurrencyOrZero(stats?.totalSpent),
    totalSpentYear: readCurrencyOrZero(stats?.totalSpentYear),
    favoriteCenterLabel: resolveFavoriteCenterLabel(doc, stats, lookups.centerByIndex),
    favoriteWorkerName: resolveLabelFromMap(lookups.workerById, stats?.favoriteWorkerId),
    lastWorkerName: resolveLabelFromMap(lookups.workerById, stats?.lastWorkerId),
    favoriteTreatmentTitle: resolveLabelFromMap(lookups.treatmentById, stats?.favoriteTreatmentId),
    statsUpdatedAt: readNullableNumber(stats?.updatedAt),
  };
}

function averageMetricOrZero(
  sum: number | undefined,
  count: number,
  round: (n: number) => number,
): number {
  if (count <= 0) return 0;
  return round((sum ?? 0) / count);
}

function buildPortfolioSummary(
  agg: PortfolioAggregationResult,
): AdminClientPortfolioOutput["summary"] {
  const withStatsCount = readNumberOrZero(agg.withStatsCount);
  const cadenceCount = readNumberOrZero(agg.cadenceCount);

  return {
    totalClients: readNumberOrZero(agg.totalClients),
    withStatsCount,
    newsletterSubscribedCount: readNumberOrZero(agg.newsletterSubscribedCount),
    avgTotalSpent: averageMetricOrZero(agg.sumTotalSpent, withStatsCount, round2),
    avgYearlySpent: averageMetricOrZero(agg.sumYearlySpent, withStatsCount, round2),
    avgDaysBetweenVisits:
      cadenceCount > 0 ? round1(readNumberOrZero(agg.sumCadence) / cadenceCount) : null,
    avgVisitsYear: averageMetricOrZero(agg.sumVisitsYear, withStatsCount, round1),
  };
}

/**
 * Reads persisted per-client statistics (`users.stats` + `lastVisited`) populated by the
 * nightly 22:00 `client-stats` cron and `db:backfill:client-stats` CLI, resolving center,
 * worker, and treatment references to display labels.
 */
export async function getAdminClientPortfolio(
  db: Db,
  input?: AdminClientPortfolioInput,
): Promise<AdminClientPortfolioOutput> {
  const sortBy: AdminClientPortfolioSort = input?.sortBy ?? "totalSpentYear";
  const limit = Math.max(10, Math.min(200, input?.limit ?? 80));
  const baseFilter: Record<string, unknown> = { deleted: { $ne: true } };
  const rowFilter = buildPortfolioRowFilter(baseFilter, input, sortBy);
  const usersCol = db.collection("users");

  const [aggResult, rawRows, rawCenters, rawWorkers, rawTreatments] = await Promise.all([
    usersCol
      .aggregate([{ $match: baseFilter }, { $group: PORTFOLIO_SUMMARY_GROUP_STAGE }])
      .toArray(),
    usersCol
      .find(rowFilter, { projection: USER_PORTFOLIO_PROJECTION })
      .sort(resolveSortSpec(sortBy))
      .limit(limit)
      .toArray(),
    db
      .collection("centers")
      .find({}, { projection: { index: 1, label: 1 } })
      .toArray(),
    db
      .collection("workers")
      .find({}, { projection: { id: 1, label: 1, fullName: 1 } })
      .toArray(),
    db
      .collection("treatments")
      .find({}, { projection: { id: 1, title: 1 } })
      .toArray(),
  ]);

  const lookups = buildPortfolioDisplayLookups(rawCenters, rawWorkers, rawTreatments);
  const agg = (aggResult[0] ?? {}) as PortfolioAggregationResult;

  return {
    summary: buildPortfolioSummary(agg),
    rows: rawRows.map((doc) => mapPortfolioRow(doc, lookups)),
  };
}
