import { describe, expect, it } from "vitest";
import { createCenterClosureInputSchema } from "../schemas/adminClosures.js";
import { createWorkerHolidayInputSchema } from "../schemas/adminWorkerHolidays.js";
import { workerHolidayDocSchema } from "../schemas/scheduling.js";
import {
  calculateHolidayDuration,
  computeWorkerHolidayBalance,
  getMadridDateStartEndMs,
  getTotalHolidays,
  toMadridClosureDateSpan,
} from "./holidays.js";

function span(fromDate: string, toDate: string) {
  return {
    from: getMadridDateStartEndMs(fromDate).startMs,
    to: getMadridDateStartEndMs(toDate).endMs,
  };
}

describe("holidays domain scheduling", () => {
  describe("toMadridClosureDateSpan", () => {
    it("normalizes exact next-day midnight end timestamps to the previous day", () => {
      const from = getMadridDateStartEndMs("2026-05-01").startMs;
      const nextMidnight = getMadridDateStartEndMs("2026-05-02").startMs;
      expect(toMadridClosureDateSpan(from, nextMidnight)).toEqual({
        fromDate: "2026-05-01",
        toDate: "2026-05-01",
      });
    });
  });

  describe("calculateHolidayDuration", () => {
    it("counts single weekdays as 1 day", () => {
      // 2026-05-04 is Monday, 2026-05-08 is Friday
      expect(calculateHolidayDuration({ ...span("2026-05-04", "2026-05-04"), workerIndex: 1 })).toBe(
        1,
      );
      expect(calculateHolidayDuration({ ...span("2026-05-08", "2026-05-08"), workerIndex: 1 })).toBe(
        1,
      );
    });

    it("adds +2 weekend days when a 2..4 day span ends on Friday", () => {
      // Thu 2026-05-07 to Fri 2026-05-08 -> 2 + 2 = 4
      expect(calculateHolidayDuration({ ...span("2026-05-07", "2026-05-08"), workerIndex: 1 })).toBe(
        4,
      );
      // Wed 2026-05-06 to Fri 2026-05-08 -> 3 + 2 = 5
      expect(calculateHolidayDuration({ ...span("2026-05-06", "2026-05-08"), workerIndex: 1 })).toBe(
        5,
      );
      // Tue 2026-05-05 to Fri 2026-05-08 -> 4 + 2 = 6
      expect(calculateHolidayDuration({ ...span("2026-05-05", "2026-05-08"), workerIndex: 1 })).toBe(
        6,
      );
    });

    it("counts Mon-Thu without adding weekend", () => {
      expect(calculateHolidayDuration({ ...span("2026-05-04", "2026-05-07"), workerIndex: 1 })).toBe(
        4,
      );
    });

    it("counts a full Mon-Fri week as 7 days and does not double-count Sat/Sun", () => {
      expect(calculateHolidayDuration({ ...span("2026-05-04", "2026-05-08"), workerIndex: 1 })).toBe(
        7,
      );
      expect(calculateHolidayDuration({ ...span("2026-05-04", "2026-05-10"), workerIndex: 1 })).toBe(
        7,
      );
      // Two full weeks Mon 4 May - Fri 15 May -> 14 days
      expect(calculateHolidayDuration({ ...span("2026-05-04", "2026-05-15"), workerIndex: 1 })).toBe(
        14,
      );
    });

    it("subtracts bank holidays on the worker's center for partial weeks only", () => {
      const bankHolidays = [
        {
          type: "bankHoliday",
          centerIndex: 0,
          ...span("2026-05-06", "2026-05-06"), // Wednesday
        },
      ];
      const resolveCenter = () => 0;

      // Mon-Thu with Wed bank holiday -> 4 - 1 = 3
      expect(
        calculateHolidayDuration({
          ...span("2026-05-04", "2026-05-07"),
          workerIndex: 1,
          bankHolidays,
          resolveWorkerCenterForDate: resolveCenter,
        }),
      ).toBe(3);

      // Different center -> not deducted
      expect(
        calculateHolidayDuration({
          ...span("2026-05-04", "2026-05-07"),
          workerIndex: 1,
          bankHolidays,
          resolveWorkerCenterForDate: () => 2,
        }),
      ).toBe(4);

      // Full Mon-Fri week with Wed bank holiday -> still 7 per Spanish studio rule
      expect(
        calculateHolidayDuration({
          ...span("2026-05-04", "2026-05-08"),
          workerIndex: 1,
          bankHolidays,
          resolveWorkerCenterForDate: resolveCenter,
        }),
      ).toBe(7);
    });
  });

  describe("getTotalHolidays", () => {
    it("sums only matching worker, year, and status", () => {
      const closures = [
        {
          workerIndex: 1,
          type: "holiday",
          status: "accepted" as const,
          ...span("2026-05-04", "2026-05-08"), // 7
        },
        {
          workerIndex: 1,
          type: "holiday",
          status: "pending" as const,
          ...span("2026-06-01", "2026-06-03"), // 3
        },
        {
          workerIndex: 1,
          type: "holiday",
          status: "rejected" as const,
          ...span("2026-07-01", "2026-07-02"), // 2
        },
        {
          workerIndex: 2,
          type: "holiday",
          status: "accepted" as const,
          ...span("2026-05-04", "2026-05-08"),
        },
        {
          workerIndex: 1,
          type: "holiday",
          status: "accepted" as const,
          ...span("2025-05-05", "2025-05-09"),
        },
      ];

      expect(getTotalHolidays({ closures, workerIndex: 1, year: 2026, status: "accepted" })).toBe(
        7,
      );
      expect(getTotalHolidays({ closures, workerIndex: 1, year: 2026, status: "pending" })).toBe(3);
    });
  });

  describe("computeWorkerHolidayBalance (FEFO + expiry)", () => {
    it("consumes expiring carryover before annual quota and marks unused expired remainder", () => {
      const entries = [
        {
          id: "e-carry",
          workerIndex: 1,
          year: 2026,
          days: 4,
          category: "carryover" as const,
          description: "Resto 2025",
          expiresAt: "2026-03-31",
          created: 1000,
        },
        {
          id: "e-annual",
          workerIndex: 1,
          year: 2026,
          days: 22,
          category: "annual" as const,
          description: "Cuota 2026",
          expiresAt: null,
          created: 2000,
        },
      ];

      const holidays = [
        // 2 days in Feb (Mon 2026-02-09 to Tue 2026-02-10) -> consumes 2 from carryover
        {
          workerIndex: 1,
          type: "holiday",
          status: "accepted" as const,
          ...span("2026-02-09", "2026-02-10"),
        },
        // 3 days in May (Mon 2026-05-04 to Wed 2026-05-06) -> after 2026-03-31, consumes from annual
        {
          workerIndex: 1,
          type: "holiday",
          status: "accepted" as const,
          ...span("2026-05-04", "2026-05-06"),
        },
      ];

      // Evaluated on 2026-04-15 (after carryover expired on 2026-03-31):
      // carryover: 2 consumed, 2 expired. annual: 3 consumed, 19 remaining.
      const balance = computeWorkerHolidayBalance({
        entries,
        holidays,
        workerIndex: 1,
        year: 2026,
        asOfDate: "2026-04-15",
      });

      expect(balance.allocatedDays).toBe(26);
      expect(balance.usedDays).toBe(5);
      expect(balance.pendingDays).toBe(0);
      expect(balance.expiredDays).toBe(2);
      expect(balance.availableDays).toBe(19);
      expect(balance.entries[0]).toMatchObject({
        id: "e-carry",
        consumedDays: 2,
        remainingDays: 0,
        expiredDays: 2,
        status: "expired",
      });
      expect(balance.entries[1]).toMatchObject({
        id: "e-annual",
        consumedDays: 3,
        remainingDays: 19,
        expiredDays: 0,
        status: "active",
      });
    });

    it("flags expiring_soon when within 30 days of expiresAt", () => {
      const balance = computeWorkerHolidayBalance({
        entries: [
          {
            id: "e-carry",
            workerIndex: 1,
            year: 2026,
            days: 3,
            category: "carryover",
            description: "Resto 2025",
            expiresAt: "2026-03-31",
            created: 1000,
          },
        ],
        holidays: [],
        workerIndex: 1,
        year: 2026,
        asOfDate: "2026-03-10",
      });

      expect(balance.expiringSoonDays).toBe(3);
      expect(balance.nextExpiryDate).toBe("2026-03-31");
      expect(balance.expiredDays).toBe(0);
      expect(balance.entries[0]?.status).toBe("expiring_soon");
    });

    it("splits consumption when a holiday spans across expiresAt", () => {
      // Holiday Mon 2026-03-30 to Thu 2026-04-02 (4 days): 2 days <= 2026-03-31, 2 days after
      const balance = computeWorkerHolidayBalance({
        entries: [
          {
            id: "e-carry",
            workerIndex: 1,
            year: 2026,
            days: 3,
            category: "carryover",
            description: "Resto 2025",
            expiresAt: "2026-03-31",
            created: 1000,
          },
          {
            id: "e-annual",
            workerIndex: 1,
            year: 2026,
            days: 20,
            category: "annual",
            description: "Cuota 2026",
            expiresAt: null,
            created: 2000,
          },
        ],
        holidays: [
          {
            workerIndex: 1,
            type: "holiday",
            status: "accepted",
            ...span("2026-03-30", "2026-04-02"),
          },
        ],
        workerIndex: 1,
        year: 2026,
        asOfDate: "2026-04-05",
      });

      expect(balance.usedDays).toBe(4);
      expect(balance.expiredDays).toBe(1);
      expect(balance.availableDays).toBe(18);
      expect(balance.entries[0]).toMatchObject({ consumedDays: 2, expiredDays: 1 });
      expect(balance.entries[1]).toMatchObject({ consumedDays: 2, remainingDays: 18 });
    });

    it("supports negative manual adjustments and pending holidays", () => {
      const balance = computeWorkerHolidayBalance({
        entries: [
          {
            id: "e-annual",
            workerIndex: 1,
            year: 2026,
            days: 22,
            category: "annual",
            description: "Cuota 2026",
            expiresAt: null,
            created: 1000,
          },
          {
            id: "e-adj",
            workerIndex: 1,
            year: 2026,
            days: -2.5,
            category: "adjustment",
            description: "Ajuste contrato",
            expiresAt: null,
            created: 2000,
          },
        ],
        holidays: [
          {
            workerIndex: 1,
            type: "holiday",
            status: "pending",
            ...span("2026-05-04", "2026-05-05"), // 2 days
          },
        ],
        workerIndex: 1,
        year: 2026,
        asOfDate: "2026-04-01",
      });

      expect(balance.allocatedDays).toBe(19.5);
      expect(balance.usedDays).toBe(0);
      expect(balance.pendingDays).toBe(2);
      expect(balance.availableDays).toBe(17.5);
    });
  });

  describe("admin domain schemas", () => {
    it("validates workerHolidayDocSchema and rejects zero days", () => {
      expect(
        workerHolidayDocSchema.safeParse({
          _id: "65f000000000000000000001",
          workerIndex: 1,
          year: 2026,
          days: 22,
          category: "annual",
          description: "Cuota 2026",
          expiresAt: null,
          created: 1700000000000,
        }).success,
      ).toBe(true);

      expect(
        createWorkerHolidayInputSchema.safeParse({
          workerIndexes: [1],
          year: 2026,
          days: 0,
          category: "adjustment",
          description: "Zero",
        }).success,
      ).toBe(false);
    });

    it("validates createCenterClosureInputSchema date ordering", () => {
      expect(
        createCenterClosureInputSchema.safeParse({
          type: "bankHoliday",
          description: "Día de Andalucía",
          centerIndexes: [0, 1],
          fromDate: "2026-02-28",
          toDate: "2026-02-28",
        }).success,
      ).toBe(true);

      expect(
        createCenterClosureInputSchema.safeParse({
          type: "closure",
          description: "Obras",
          centerIndexes: [0],
          fromDate: "2026-03-05",
          toDate: "2026-03-04",
        }).success,
      ).toBe(false);
    });
  });
});
