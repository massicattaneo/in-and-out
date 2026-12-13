import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { madridLocalToUtcMs } from "../repositories/booking.js";
import { syncCompletedWorkerHours } from "./workerHours.js";

interface StoredWorktime {
  centerIndex: number;
  workerIndex: number;
  created: number;
  from: number;
  to: number;
  status: "pending" | "worked" | "not-worked";
}

function createMockDb(seed: {
  workers: Array<Record<string, unknown>>;
  calendars: Array<Record<string, unknown>>;
  closures?: Array<Record<string, unknown>>;
  worktime?: StoredWorktime[];
}) {
  const worktime: StoredWorktime[] = [...(seed.worktime ?? [])];

  const collections: Record<string, unknown> = {
    workers: {
      find(filter: { index?: number }) {
        const matched =
          filter.index !== undefined
            ? seed.workers.filter((w) => w.index === filter.index)
            : seed.workers;
        return { toArray: async () => matched };
      },
    },
    calendars: {
      find() {
        return { toArray: async () => seed.calendars };
      },
    },
    closures: {
      find() {
        return { toArray: async () => seed.closures ?? [] };
      },
    },
    worktime: {
      async updateOne(
        filter: { workerIndex: number; from: number; to: number },
        update: { $setOnInsert?: StoredWorktime },
      ) {
        const existing = worktime.find(
          (w) =>
            w.workerIndex === filter.workerIndex && w.from === filter.from && w.to === filter.to,
        );
        if (existing) {
          return { matchedCount: 1, modifiedCount: 0, upsertedCount: 0 };
        }
        if (update.$setOnInsert) {
          worktime.push({ ...update.$setOnInsert });
        }
        return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
      },
    },
  };

  return {
    db: {
      collection(name: string) {
        return collections[name];
      },
    } as unknown as Db,
    worktime,
  };
}

function buildCalendar(params: {
  fromDate: string;
  toDate: string;
  /** Day-of-week index (0=Sun..6=Sat) -> slots */
  daySlots: Record<
    number,
    Array<{ centerIndex: number; workerIndex: number; from: number; to: number }>
  >;
}) {
  const days = Array.from({ length: 7 }, (_, dayIdx) =>
    (params.daySlots[dayIdx] ?? []).map((slot) => ({ ...slot, created: 1 })),
  );
  return {
    _id: "cal-1",
    from: madridLocalToUtcMs(params.fromDate, 0),
    to: madridLocalToUtcMs(params.toDate, 23.99),
    weeks: [{ created: 1, days }],
    exceptions: [],
  };
}

describe("syncCompletedWorkerHours", () => {
  // 2026-06-10 is Wednesday (dayOfWeek = 3), 2026-06-09 is Tuesday (dayOfWeek = 2)
  const nowMs = madridLocalToUtcMs("2026-06-10", 15); // 15:00 Madrid

  it("inserts only ended shifts, respects autoAcceptHours, catches up yesterday, and is idempotent", async () => {
    const calendar = buildCalendar({
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
      daySlots: {
        // Tuesday (yesterday): Laura worked 14:00-20:00 (should be caught up)
        2: [{ centerIndex: 0, workerIndex: 1, from: 14, to: 20 }],
        // Wednesday (today at 15:00):
        // - Laura: 09:30-14:30 (ended -> pending)
        // - Ana (autoAcceptHours): 10:00-14:00 (ended -> worked)
        // - Sofia: 14:00-20:00 (NOT ended yet -> skipped)
        // - Waiting list: 09:00-14:00 (excluded)
        3: [
          { centerIndex: 0, workerIndex: 1, from: 9.5, to: 14.5 },
          { centerIndex: 1, workerIndex: 2, from: 10, to: 14 },
          { centerIndex: 0, workerIndex: 3, from: 14, to: 20 },
          { centerIndex: 0, workerIndex: 99, from: 9, to: 14 },
        ],
      },
    });

    const { db, worktime } = createMockDb({
      workers: [
        { index: 1, isWaitingList: false, autoAcceptHours: false },
        { index: 2, isWaitingList: false, autoAcceptHours: true },
        { index: 3, isWaitingList: false, autoAcceptHours: false },
        { index: 99, isWaitingList: true, autoAcceptHours: false },
      ],
      calendars: [calendar],
    });

    const first = await syncCompletedWorkerHours({ db, nowMs });
    expect(first.dates).toEqual(["2026-06-09", "2026-06-10"]);
    expect(first.inserted).toBe(3);
    expect(first.skippedNotEnded).toBe(1);
    expect(first.skippedClosed).toBe(0);
    expect(worktime).toHaveLength(3);

    const lauraToday = worktime.find(
      (w) => w.workerIndex === 1 && w.from === madridLocalToUtcMs("2026-06-10", 9.5),
    );
    expect(lauraToday?.status).toBe("pending");
    expect(lauraToday?.centerIndex).toBe(0);

    const anaToday = worktime.find(
      (w) => w.workerIndex === 2 && w.from === madridLocalToUtcMs("2026-06-10", 10),
    );
    expect(anaToday?.status).toBe("worked");
    expect(anaToday?.centerIndex).toBe(1);

    // Running again at the same timestamp must be 100% idempotent
    const second = await syncCompletedWorkerHours({ db, nowMs });
    expect(second.inserted).toBe(0);
    expect(second.alreadyExisted).toBe(3);
    expect(worktime).toHaveLength(3);
  });

  it("skips shifts when worker has an accepted holiday/exception or center is closed", async () => {
    const calendar = buildCalendar({
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
      daySlots: {
        3: [
          { centerIndex: 0, workerIndex: 1, from: 9.5, to: 14.5 }, // worker on accepted holiday
          { centerIndex: 1, workerIndex: 2, from: 10, to: 14 }, // center 1 bankHoliday
          { centerIndex: 0, workerIndex: 3, from: 10, to: 14 }, // worker has pending holiday -> STILL inserted
        ],
      },
    });

    const dayMid = madridLocalToUtcMs("2026-06-10", 12);
    const { db, worktime } = createMockDb({
      workers: [
        { index: 1, isWaitingList: false, autoAcceptHours: false },
        { index: 2, isWaitingList: false, autoAcceptHours: false },
        { index: 3, isWaitingList: false, autoAcceptHours: false },
      ],
      calendars: [calendar],
      closures: [
        {
          _id: "cl-1",
          type: "holiday",
          status: "accepted",
          workerIndex: 1,
          from: dayMid,
          to: dayMid,
          description: "Vacaciones",
          created: 1,
        },
        {
          _id: "cl-2",
          type: "bankHoliday",
          centerIndex: 1,
          from: dayMid,
          to: dayMid,
          description: "Festivo",
          created: 1,
        },
        {
          _id: "cl-3",
          type: "holiday",
          status: "pending",
          workerIndex: 3,
          from: dayMid,
          to: dayMid,
          description: "Pendiente",
          created: 1,
        },
      ],
    });

    const result = await syncCompletedWorkerHours({
      db,
      nowMs,
      includeYesterdayCatchUp: false,
    });

    expect(result.inserted).toBe(1);
    expect(result.skippedClosed).toBe(2);
    expect(worktime).toHaveLength(1);
    expect(worktime[0]?.workerIndex).toBe(3);
  });

  it("supports single-worker instant sync via workerIndex option", async () => {
    const calendar = buildCalendar({
      fromDate: "2026-06-01",
      toDate: "2026-06-30",
      daySlots: {
        3: [
          { centerIndex: 0, workerIndex: 1, from: 9.5, to: 14.5 },
          { centerIndex: 0, workerIndex: 2, from: 9.5, to: 14.5 },
        ],
      },
    });

    const { db, worktime } = createMockDb({
      workers: [
        { index: 1, isWaitingList: false, autoAcceptHours: false },
        { index: 2, isWaitingList: false, autoAcceptHours: false },
      ],
      calendars: [calendar],
    });

    const result = await syncCompletedWorkerHours({
      db,
      nowMs,
      workerIndex: 1,
      includeYesterdayCatchUp: false,
    });

    expect(result.inserted).toBe(1);
    expect(worktime).toHaveLength(1);
    expect(worktime[0]?.workerIndex).toBe(1);
  });
});
