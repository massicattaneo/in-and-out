import { ObjectId, type Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { madridLocalToUtcMs } from "../repositories/booking.js";
import {
  backfillAllClientStats,
  computeClientSnapshot,
  updateDailyClientStats,
} from "./clientStats.js";

function createMockDb(seed: {
  users: Array<Record<string, unknown>>;
  bookings?: Array<Record<string, unknown>>;
  cash?: Array<Record<string, unknown>>;
  bonus?: Array<Record<string, unknown>>;
  centers?: Array<Record<string, unknown>>;
  workers?: Array<Record<string, unknown>>;
  calendars?: Array<Record<string, unknown>>;
}) {
  const users = seed.users.map((u) => ({ ...u }));
  const bookings = seed.bookings ?? [];
  const cash = seed.cash ?? [];
  const bonus = seed.bonus ?? [];
  const centers = seed.centers ?? [];
  const workers = seed.workers ?? [];
  const calendars = seed.calendars ?? [];

  function matchesIn(value: unknown, list: unknown[]): boolean {
    const strVal = String(value);
    return list.some((item) => String(item) === strVal);
  }

  function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
    for (const [key, cond] of Object.entries(filter)) {
      if (key === "$or" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesFilter(doc, sub as Record<string, unknown>))) {
          return false;
        }
        continue;
      }
      if (key === "transactions.created" && cond && typeof cond === "object") {
        const range = cond as { $gte?: number; $lte?: number };
        const trs = Array.isArray(doc.transactions) ? doc.transactions : [];
        const anyMatch = trs.some((t) => {
          const created = (t as { created?: number }).created ?? 0;
          if (range.$gte !== undefined && created < range.$gte) return false;
          if (range.$lte !== undefined && created > range.$lte) return false;
          return true;
        });
        if (!anyMatch) return false;
        continue;
      }
      const val = doc[key];
      if (cond && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof ObjectId)) {
        const ops = cond as { $in?: unknown[]; $gte?: number; $lte?: number; $ne?: unknown };
        if (ops.$in && !matchesIn(val, ops.$in)) return false;
        if (ops.$ne !== undefined && val === ops.$ne) return false;
        if (ops.$gte !== undefined && (typeof val !== "number" || val < ops.$gte)) return false;
        if (ops.$lte !== undefined && (typeof val !== "number" || val > ops.$lte)) return false;
      } else if (String(val) !== String(cond)) {
        return false;
      }
    }
    return true;
  }

  const makeCollection = (rows: Array<Record<string, unknown>>) => ({
    find(filter: Record<string, unknown> = {}) {
      const matched = rows.filter((r) => matchesFilter(r, filter));
      return {
        toArray: async () => matched.map((r) => ({ ...r })),
      };
    },
    async distinct(field: string, filter: Record<string, unknown> = {}) {
      const matched = rows.filter((r) => matchesFilter(r, filter));
      const set = new Set<unknown>();
      for (const r of matched) {
        if (r[field] !== undefined && r[field] !== null) set.add(r[field]);
      }
      return Array.from(set);
    },
    async bulkWrite(
      ops: Array<{
        updateOne: { filter: { _id: unknown }; update: { $set: Record<string, unknown> } };
      }>,
    ) {
      let modifiedCount = 0;
      for (const op of ops) {
        const found = rows.find((r) => String(r._id) === String(op.updateOne.filter._id));
        if (found) {
          Object.assign(found, op.updateOne.update.$set);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    },
  });

  const map: Record<string, unknown> = {
    users: makeCollection(users),
    bookings: makeCollection(bookings),
    cash: makeCollection(cash),
    bonus: makeCollection(bonus),
    centers: makeCollection(centers),
    workers: makeCollection(workers),
    calendars: makeCollection(calendars),
  };

  return {
    db: {
      collection(name: string) {
        return map[name] ?? makeCollection([]);
      },
    } as unknown as Db,
    users,
  };
}

describe("computeClientSnapshot", () => {
  const NOW = madridLocalToUtcMs("2026-06-15", 22);
  const DAY = 24 * 60 * 60 * 1000;

  it("computes distinct visit days, cadence, spend, and favorite center/worker/treatment", () => {
    const d1 = madridLocalToUtcMs("2025-01-10", 10); // > 1 year ago
    const d2a = madridLocalToUtcMs("2026-05-16", 11); // within 1 year
    const d2b = madridLocalToUtcMs("2026-05-16", 12); // same day -> still 1 visit
    const d3 = madridLocalToUtcMs("2026-06-15", 18); // today (30 days after May 16)

    const snapshot = computeClientSnapshot({
      nowMs: NOW,
      visits: [
        { timestamp: d1, dateStr: "2025-01-10", centerIndex: 0 },
        { timestamp: d2a, dateStr: "2026-05-16", centerIndex: 1 },
        { timestamp: d2b, dateStr: "2026-05-16", centerIndex: 1 },
        { timestamp: d3, dateStr: "2026-06-15", centerIndex: 1 },
      ],
      bookings: [
        { timestamp: d1, workerId: "w-ana", treatments: ["TRT-1"] },
        { timestamp: d2a, workerId: "w-luz", treatments: ["TRT-2", "TRT-1"] },
        { timestamp: d3, workerId: "w-luz", treatments: ["TRT-2"] },
      ],
      cash: [
        { timestamp: d1, amount: 50.5 },
        { timestamp: d2a, amount: 100 },
        { timestamp: d3, amount: 45.25 },
      ],
    });

    expect(snapshot.lastVisited).toBe(d3);
    expect(snapshot.lastVisitedCenterIndex).toBe(1);
    expect(snapshot.stats.firstVisited).toBe(d1);
    expect(snapshot.stats.visitsCount).toBe(3);
    expect(snapshot.stats.visitsCountYear).toBe(2);
    expect(snapshot.stats.avgDaysBetweenVisits).toBeGreaterThan(200);
    expect(snapshot.stats.totalSpent).toBe(195.75);
    expect(snapshot.stats.totalSpentYear).toBe(145.25);
    expect(snapshot.stats.favoriteCenterIndex).toBe(1);
    expect(snapshot.stats.lastWorkerId).toBe("w-luz");
    expect(snapshot.stats.favoriteWorkerId).toBe("w-luz");
    // TRT-1 (2) vs TRT-2 (2) -> tie broken by most recent (TRT-2 on d3)
    expect(snapshot.stats.favoriteTreatmentId).toBe("TRT-2");
    expect(snapshot.stats.updatedAt).toBe(NOW);
  });

  it("preserves a more recent legacy existingLastVisited monotonically", () => {
    const oldVisit = NOW - 10 * DAY;
    const newerLegacy = NOW - 2 * DAY;

    const snapshot = computeClientSnapshot({
      nowMs: NOW,
      visits: [{ timestamp: oldVisit, dateStr: "2026-06-05", centerIndex: 0 }],
      bookings: [],
      cash: [],
      existingLastVisited: newerLegacy,
      existingLastVisitedCenterIndex: 2,
    });

    expect(snapshot.lastVisited).toBe(newerLegacy);
    expect(snapshot.lastVisitedCenterIndex).toBe(2);
  });

  it("weights recent visits higher when computing favoriteCenterIndex", () => {
    // 5 old visits (> 1 year ago) at center 0 = 5 points
    // 2 recent visits (within 90 days) at center 3 = 8 points -> center 3 wins
    const snapshot = computeClientSnapshot({
      nowMs: NOW,
      visits: [
        { timestamp: NOW - 500 * DAY, dateStr: "2025-01-30", centerIndex: 0 },
        { timestamp: NOW - 480 * DAY, dateStr: "2025-02-19", centerIndex: 0 },
        { timestamp: NOW - 460 * DAY, dateStr: "2025-03-11", centerIndex: 0 },
        { timestamp: NOW - 440 * DAY, dateStr: "2025-03-31", centerIndex: 0 },
        { timestamp: NOW - 420 * DAY, dateStr: "2025-04-20", centerIndex: 0 },
        { timestamp: NOW - 30 * DAY, dateStr: "2026-05-16", centerIndex: 3 },
        { timestamp: NOW - 10 * DAY, dateStr: "2026-06-05", centerIndex: 3 },
      ],
      bookings: [],
      cash: [],
    });

    expect(snapshot.stats.favoriteCenterIndex).toBe(3);
  });
});

describe("updateDailyClientStats & backfillAllClientStats", () => {
  const NOW = madridLocalToUtcMs("2026-06-15", 22);
  const TODAY_11 = madridLocalToUtcMs("2026-06-15", 11);
  const TODAY_18 = madridLocalToUtcMs("2026-06-15", 18);
  const PREV_DAY = madridLocalToUtcMs("2026-06-01", 10);

  const centers = [
    { id: "salitre", index: 0, physical: true, label: "Salitre" },
    { id: "buenaventura", index: 1, physical: true, label: "Buenaventura" },
    { id: "online", index: 4, physical: false, label: "Online" },
  ];

  const workers = [
    { id: "w-1", index: 1, isWaitingList: false },
    { id: "w-wait", index: 99, isWaitingList: true },
  ];

  // Monday = dayOfWeek 1 (2026-06-15 is Monday, 2026-06-01 is Monday)
  const emptyDays = Array.from({ length: 7 }, (_, i) =>
    i === 1 ? [{ centerIndex: 0, workerIndex: 1, from: 9, to: 21, created: 1 }] : [],
  );
  const calendars = [
    {
      _id: "cal-1",
      from: madridLocalToUtcMs("2026-01-01", 0),
      to: madridLocalToUtcMs("2026-12-31", 23.99),
      weeks: [{ created: 1, days: emptyDays }],
      exceptions: [],
    },
  ];

  it("updates only clients active today, keeps max timestamp, excludes notes/waiting-list, counts online cash in spend only", async () => {
    const activeClientId = new ObjectId();
    const idleClientId = new ObjectId();
    const activeHex = activeClientId.toHexString();
    const idleHex = idleClientId.toHexString();

    const { db, users } = createMockDb({
      centers,
      workers,
      calendars,
      users: [
        { _id: activeClientId, name: "Active" },
        { _id: idleClientId, name: "Idle" },
      ],
      bookings: [
        // Active client: booking today at 18:00 (center 0 from calendar)
        {
          clientId: activeHex,
          workerId: "w-1",
          start: TODAY_18,
          processId: 1,
          treatments: ["TRT-A"],
          label: "Salitre",
        },
        // Day note (processId 96) -> must be ignored
        {
          clientId: idleHex,
          workerId: "w-1",
          start: TODAY_18,
          processId: 96,
          treatments: [],
          label: "Note",
        },
        // Waiting-list booking -> must not count as visit
        {
          clientId: activeHex,
          workerId: "w-wait",
          start: TODAY_18 + 60_000,
          processId: 1,
          treatments: ["TRT-WAIT"],
          label: "",
        },
        // Idle client: historical booking only
        {
          clientId: idleHex,
          workerId: "w-1",
          start: PREV_DAY,
          processId: 1,
          treatments: ["TRT-B"],
          label: "Salitre",
        },
      ],
      cash: [
        // Cash at 11:00 today (earlier than 18:00 booking -> must NOT overwrite 18:00!)
        { clientId: activeHex, date: TODAY_11, amount: 30, user: "salitre" },
        // Online purchase on previous day -> counts in totalSpent, NOT as physical visit
        { clientId: activeHex, date: PREV_DAY, amount: 70, user: "online" },
      ],
      bonus: [],
    });

    const result = await updateDailyClientStats({ db, nowMs: NOW });

    expect(result.dateStr).toBe("2026-06-15");
    expect(result.clientsTouched).toBe(1);
    expect(result.clientsUpdated).toBe(1);

    const activeUser = users.find((u) => String(u._id) === activeHex);
    const idleUser = users.find((u) => String(u._id) === idleHex);

    expect(activeUser?.lastVisited).toBe(TODAY_18);
    expect(activeUser?.lastVisitedCenterIndex).toBe(0);
    expect(activeUser?.stats).toMatchObject({
      visitsCount: 1,
      visitsCountYear: 1,
      totalSpent: 100,
      totalSpentYear: 100,
      favoriteCenterIndex: 0,
      lastWorkerId: "w-1",
      favoriteWorkerId: "w-1",
      favoriteTreatmentId: "TRT-A",
    });

    // Idle client was NOT touched by daily job
    expect(idleUser?.stats).toBeUndefined();
  });

  it("backfills all historical clients in batches and supports dryRun", async () => {
    const c1 = new ObjectId();
    const c2 = new ObjectId();
    const { db, users } = createMockDb({
      centers,
      workers,
      calendars,
      users: [
        { _id: c1, name: "C1" },
        { _id: c2, name: "C2" },
      ],
      bookings: [
        {
          clientId: c1.toHexString(),
          workerId: "w-1",
          start: PREV_DAY,
          processId: 1,
          treatments: ["TRT-1"],
          label: "Salitre",
        },
      ],
      cash: [],
      bonus: [
        {
          clientId: c2.toHexString(),
          transactions: [{ created: PREV_DAY, centerId: "buenaventura" }],
        },
      ],
    });

    const dryResult = await backfillAllClientStats({
      db,
      nowMs: NOW,
      batchSize: 1,
      dryRun: true,
    });
    expect(dryResult.totalCandidates).toBe(2);
    expect(dryResult.clientsUpdated).toBe(2);
    expect(users[0]?.stats).toBeUndefined();

    const progressCalls: number[] = [];
    const writeResult = await backfillAllClientStats({
      db,
      nowMs: NOW,
      batchSize: 1,
      onProgress: (p) => progressCalls.push(p.batchIndex),
    });
    expect(writeResult.clientsProcessed).toBe(2);
    expect(writeResult.clientsUpdated).toBe(2);
    expect(progressCalls).toEqual([1, 2]);
    expect(users[0]?.lastVisited).toBe(PREV_DAY);
    expect(users[0]?.lastVisitedCenterIndex).toBe(0);
    expect(users[1]?.lastVisited).toBe(PREV_DAY);
    expect(users[1]?.lastVisitedCenterIndex).toBe(1);
  });
});
