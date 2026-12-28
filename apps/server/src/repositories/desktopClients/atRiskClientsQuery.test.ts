import type { DesktopUser } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { fetchDesktopAtRiskClients } from "./atRiskClientsQuery.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

const CENTERS = [
  {
    _id: "c0",
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre 11",
    phone: "951131460",
    mobile: "633909103",
    closed: false,
    physical: true,
    billRef: "14",
    bbvaRef: "14",
    rooms: [],
    google: { latitude: "", longitude: "", placeId: "", embedSrc: "" },
  },
  {
    _id: "c2",
    id: "buenaventura",
    index: 2,
    label: "Buenaventura",
    color: "#ffcdcd",
    address: "C. Prta Buenaventura 4",
    phone: "951387919",
    mobile: "695685291",
    closed: false,
    physical: true,
    billRef: "18",
    bbvaRef: "18",
    rooms: [],
    google: { latitude: "", longitude: "", placeId: "", embedSrc: "" },
  },
];

function matchesSimpleFilter(
  doc: Record<string, unknown>,
  filter: Record<string, unknown>,
): boolean {
  const stats = (doc.stats ?? {}) as Record<string, unknown>;
  if (doc.deleted === true || doc.isSmartInactive === true) return false;
  const visitsFilter = filter["stats.visitsCountYear"] as { $gte?: number } | undefined;
  if (visitsFilter?.$gte !== undefined && Number(stats.visitsCountYear ?? 0) < visitsFilter.$gte) {
    return false;
  }
  const lvFilter = filter.lastVisited as { $gte?: number; $lte?: number } | undefined;
  const lv = Number(doc.lastVisited ?? 0);
  if (lvFilter?.$gte !== undefined && lv < lvFilter.$gte) return false;
  if (lvFilter?.$lte !== undefined && lv > lvFilter.$lte) return false;

  if (Array.isArray(filter.$or)) {
    return filter.$or.some((clause: Record<string, unknown>) => {
      const favIn = (clause["stats.favoriteCenterIndex"] as { $in?: number[] } | undefined)?.$in;
      if (favIn && favIn.includes(Number(stats.favoriteCenterIndex))) return true;
      const lastIn = (clause.lastVisitedCenterIndex as { $in?: number[] } | undefined)?.$in;
      if (lastIn && lastIn.includes(Number(doc.lastVisitedCenterIndex))) return true;
      const userIn = (clause.user as { $in?: string[] } | undefined)?.$in;
      if (
        userIn &&
        stats.favoriteCenterIndex === undefined &&
        doc.lastVisitedCenterIndex === undefined
      ) {
        return userIn.includes(String(doc.user ?? ""));
      }
      return false;
    });
  }
  return true;
}

function createFakeDb(
  users: Record<string, unknown>[],
  options: {
    bookings?: Record<string, unknown>[];
    workers?: Record<string, unknown>[];
  } = {},
): Db {
  return {
    collection(name: string) {
      if (name === "centers") {
        return {
          find: () => ({
            sort: () => ({ toArray: async () => CENTERS }),
          }),
        };
      }
      if (name === "bookings") {
        return {
          find: () => ({ toArray: async () => options.bookings ?? [] }),
        };
      }
      if (name === "workers") {
        return {
          find: () => ({ toArray: async () => options.workers ?? [] }),
        };
      }
      if (name === "users") {
        return {
          countDocuments: async (filter: Record<string, unknown>) =>
            users.filter((u) => matchesSimpleFilter(u, filter)).length,
          find: (filter: Record<string, unknown>) => ({
            sort: (sortSpec: Record<string, 1 | -1>) => ({
              limit: (n: number) => ({
                toArray: async () => {
                  const keys = Object.keys(sortSpec);
                  return users
                    .filter((u) => matchesSimpleFilter(u, filter))
                    .sort((a, b) => {
                      for (const key of keys) {
                        const dir = sortSpec[key] ?? 1;
                        const aVal =
                          key === "lastVisited"
                            ? Number(a.lastVisited ?? 0)
                            : Number(
                                ((a.stats ?? {}) as Record<string, unknown>).visitsCountYear ?? 0,
                              );
                        const bVal =
                          key === "lastVisited"
                            ? Number(b.lastVisited ?? 0)
                            : Number(
                                ((b.stats ?? {}) as Record<string, unknown>).visitsCountYear ?? 0,
                              );
                        if (aVal !== bVal) return (aVal - bVal) * dir;
                      }
                      return 0;
                    })
                    .slice(0, n);
                },
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

const SALITRE_USER: DesktopUser = {
  id: "salitre",
  name: "Salitre",
  kind: "center",
  subject: "center:salitre",
  adminLevel: 0,
  permissions: { pages: [], centers: [] },
  otp: ["admin@example.com"],
};

const ADMIN_USER: DesktopUser = {
  id: "maxi",
  name: "Maxi",
  kind: "admin",
  subject: "admin:maxi",
  adminLevel: 2,
  permissions: { pages: [], centers: [] },
  otp: ["admin@example.com"],
};

describe("fetchDesktopAtRiskClients", () => {
  const sampleUsers: Record<string, unknown>[] = [
    {
      _id: "cli-salitre-1",
      name: "Elena",
      surname: "Torres",
      tel: "600111222",
      email: "elena@example.com",
      user: "salitre",
      lastVisited: NOW - 95 * DAY_MS,
      lastVisitedCenterIndex: 0,
      stats: { visitsCountYear: 8, favoriteCenterIndex: 0 },
    },
    {
      _id: "cli-buena-1",
      name: "Carmen",
      surname: "Ruiz",
      tel: "600333444",
      email: "carmen@example.com",
      user: "buenaventura",
      notifications: { promotions: "none" },
      lastVisited: NOW - 75 * DAY_MS,
      lastVisitedCenterIndex: 2,
      stats: { visitsCountYear: 2, favoriteCenterIndex: 2 },
    },
    {
      _id: "cli-recent",
      name: "Ana",
      surname: "Reciente",
      tel: "600555666",
      email: "ana@example.com",
      user: "salitre",
      lastVisited: NOW - 20 * DAY_MS,
      lastVisitedCenterIndex: 0,
      stats: { visitsCountYear: 5, favoriteCenterIndex: 0 },
    },
    {
      _id: "cli-one-visit",
      name: "Sola",
      surname: "Visita",
      tel: "",
      email: "",
      user: "salitre",
      lastVisited: NOW - 90 * DAY_MS,
      lastVisitedCenterIndex: 0,
      stats: { visitsCountYear: 1, favoriteCenterIndex: 0 },
    },
  ];

  it("scopes at-risk clients to the logged-in center account", async () => {
    const db = createFakeDb(sampleUsers);
    const res = await fetchDesktopAtRiskClients(db, SALITRE_USER, { nowMs: NOW });

    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]).toMatchObject({
      id: "cli-salitre-1",
      name: "Elena",
      surname: "Torres",
      visitsCountYear: 8,
      daysSinceLastVisit: 95,
      centerLabel: "Salitre",
      wantsNewsletter: true,
    });
  });

  it("returns at-risk clients across all centers for admin accounts ordered by days since last visit", async () => {
    const db = createFakeDb(sampleUsers);
    const res = await fetchDesktopAtRiskClients(db, ADMIN_USER, { nowMs: NOW });

    expect(res.total).toBe(2);
    expect(res.counts).toEqual({
      all: 2,
      "60-90": 1,
      "90-120": 1,
      "120-150": 0,
      "150-180": 0,
    });
    expect(res.items.map((item) => item.id)).toEqual(["cli-buena-1", "cli-salitre-1"]);
    expect(res.items.map((item) => item.daysSinceLastVisit)).toEqual([75, 95]);
    expect(res.items[0]?.centerLabel).toBe("Buenaventura");
    expect(res.items[0]?.wantsNewsletter).toBe(false);
    expect(res.items[1]?.wantsNewsletter).toBe(true);

    const range90To120 = await fetchDesktopAtRiskClients(db, ADMIN_USER, {
      nowMs: NOW,
      range: "90-120",
    });
    expect(range90To120.total).toBe(1);
    expect(range90To120.counts.all).toBe(2);
    expect(range90To120.items.map((item) => item.id)).toEqual(["cli-salitre-1"]);
  });

  it("excludes clients with a confirmed future booking while ignoring waiting-list and day-note bookings", async () => {
    const db = createFakeDb(sampleUsers, {
      workers: [{ id: "waiting-col", index: 99, isWaitingList: true }],
      bookings: [
        // Confirmed future booking for cli-buena-1 -> must be excluded from at-risk
        { _id: "b-future", clientId: "cli-buena-1", start: NOW + 5 * DAY_MS, workerId: "laura" },
        // Waiting-list future booking for cli-salitre-1 -> must still count as at-risk
        {
          _id: "b-wait",
          clientId: "cli-salitre-1",
          start: NOW + 3 * DAY_MS,
          workerId: "waiting-col",
        },
        // Day note for cli-salitre-1 -> must still count as at-risk
        {
          _id: "b-note",
          clientId: "cli-salitre-1",
          start: NOW + 2 * DAY_MS,
          processId: 96,
          workerId: "laura",
        },
      ],
    });

    const res = await fetchDesktopAtRiskClients(db, ADMIN_USER, { nowMs: NOW });
    expect(res.total).toBe(1);
    expect(res.counts.all).toBe(1);
    expect(res.items.map((item) => item.id)).toEqual(["cli-salitre-1"]);
  });
});
