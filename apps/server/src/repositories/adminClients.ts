import type {
  AdminClientPortfolioInput,
  AdminClientPortfolioOutput,
  AdminClientPortfolioRow,
  AdminClientPortfolioSort,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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
    default:
      return { "stats.totalSpentYear": -1, "stats.visitsCountYear": -1, lastVisited: -1 };
  }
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
  const search = input?.search?.trim() ?? "";

  const baseFilter: Record<string, unknown> = { deleted: { $ne: true } };
  const rowFilter: Record<string, unknown> = { ...baseFilter };

  if (input?.centerIndex !== undefined) {
    rowFilter.$or = [
      { "stats.favoriteCenterIndex": input.centerIndex },
      { lastVisitedCenterIndex: input.centerIndex },
    ];
  }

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

  const usersCol = db.collection("users");

  const [aggResult, rawRows, rawCenters, rawWorkers, rawTreatments] = await Promise.all([
    usersCol
      .aggregate([
        { $match: baseFilter },
        {
          $group: {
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
                $cond: [
                  { $gt: ["$stats.avgDaysBetweenVisits", 0] },
                  "$stats.avgDaysBetweenVisits",
                  0,
                ],
              },
            },
            cadenceCount: {
              $sum: {
                $cond: [{ $gt: ["$stats.avgDaysBetweenVisits", 0] }, 1, 0],
              },
            },
          },
        },
      ])
      .toArray(),
    usersCol
      .find(rowFilter, {
        projection: {
          _id: 1,
          name: 1,
          surname: 1,
          email: 1,
          tel: 1,
          notifications: 1,
          lastVisited: 1,
          lastVisitedCenterIndex: 1,
          stats: 1,
        },
      })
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

  const centerByIndex = new Map<number, string>();
  for (const c of rawCenters) {
    if (typeof c.index === "number" && typeof c.label === "string") {
      centerByIndex.set(c.index, c.label);
    }
  }

  const workerById = new Map<string, string>();
  for (const w of rawWorkers) {
    if (typeof w.id === "string") {
      const display =
        typeof w.label === "string" && w.label.trim()
          ? w.label.trim()
          : typeof w.fullName === "string"
            ? w.fullName.trim()
            : w.id;
      workerById.set(w.id, display);
    }
  }

  const treatmentById = new Map<string, string>();
  for (const t of rawTreatments) {
    if (typeof t.id === "string" && typeof t.title === "string") {
      treatmentById.set(t.id, t.title.trim());
    }
  }

  const agg = (aggResult[0] ?? {}) as {
    totalClients?: number;
    withStatsCount?: number;
    newsletterSubscribedCount?: number;
    sumTotalSpent?: number;
    sumYearlySpent?: number;
    sumVisitsYear?: number;
    sumCadence?: number;
    cadenceCount?: number;
  };

  const withStatsCount = agg.withStatsCount ?? 0;
  const denom = Math.max(1, withStatsCount);

  const rows: AdminClientPortfolioRow[] = rawRows.map((u) => {
    const stats =
      u.stats && typeof u.stats === "object"
        ? (u.stats as {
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
          })
        : undefined;

    const notifications =
      u.notifications && typeof u.notifications === "object"
        ? (u.notifications as { promotions?: string })
        : undefined;

    const favCenterIdx =
      typeof stats?.favoriteCenterIndex === "number"
        ? stats.favoriteCenterIndex
        : typeof u.lastVisitedCenterIndex === "number"
          ? u.lastVisitedCenterIndex
          : undefined;

    return {
      id: String(u._id),
      name: typeof u.name === "string" ? u.name.trim() : "",
      surname: typeof u.surname === "string" ? u.surname.trim() : "",
      email: typeof u.email === "string" ? u.email.trim() : "",
      tel: typeof u.tel === "string" ? u.tel.trim() : "",
      wantsNewsletter: notifications?.promotions !== "none",
      firstVisited: typeof stats?.firstVisited === "number" ? stats.firstVisited : null,
      lastVisited: typeof u.lastVisited === "number" ? u.lastVisited : null,
      visitsCount: typeof stats?.visitsCount === "number" ? stats.visitsCount : 0,
      visitsCountYear: typeof stats?.visitsCountYear === "number" ? stats.visitsCountYear : 0,
      avgDaysBetweenVisits:
        typeof stats?.avgDaysBetweenVisits === "number" ? stats.avgDaysBetweenVisits : null,
      totalSpent: typeof stats?.totalSpent === "number" ? round2(stats.totalSpent) : 0,
      totalSpentYear: typeof stats?.totalSpentYear === "number" ? round2(stats.totalSpentYear) : 0,
      favoriteCenterLabel:
        favCenterIdx !== undefined ? (centerByIndex.get(favCenterIdx) ?? null) : null,
      favoriteWorkerName: stats?.favoriteWorkerId
        ? (workerById.get(stats.favoriteWorkerId) ?? stats.favoriteWorkerId)
        : null,
      lastWorkerName: stats?.lastWorkerId
        ? (workerById.get(stats.lastWorkerId) ?? stats.lastWorkerId)
        : null,
      favoriteTreatmentTitle: stats?.favoriteTreatmentId
        ? (treatmentById.get(stats.favoriteTreatmentId) ?? stats.favoriteTreatmentId)
        : null,
      statsUpdatedAt: typeof stats?.updatedAt === "number" ? stats.updatedAt : null,
    };
  });

  return {
    summary: {
      totalClients: agg.totalClients ?? 0,
      withStatsCount,
      newsletterSubscribedCount: agg.newsletterSubscribedCount ?? 0,
      avgTotalSpent: withStatsCount > 0 ? round2((agg.sumTotalSpent ?? 0) / denom) : 0,
      avgYearlySpent: withStatsCount > 0 ? round2((agg.sumYearlySpent ?? 0) / denom) : 0,
      avgDaysBetweenVisits:
        (agg.cadenceCount ?? 0) > 0
          ? round1((agg.sumCadence ?? 0) / (agg.cadenceCount ?? 1))
          : null,
      avgVisitsYear: withStatsCount > 0 ? round1((agg.sumVisitsYear ?? 0) / denom) : 0,
    },
    rows,
  };
}
