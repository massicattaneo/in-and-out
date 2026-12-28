import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { madridLocalToUtcMs } from "./booking.js";
import { formatDecimalHour, listPublicCenters } from "./centers.js";

function createFakeDb(collections: {
  centers: unknown[];
  calendars: unknown[];
  closures?: unknown[];
}): Db {
  return {
    collection(name: string) {
      if (name === "centers") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.centers.filter((doc) => {
              const record = doc as Record<string, unknown>;
              return Object.entries(filter).every(([key, value]) => record[key] === value);
            });
            return {
              sort(sortSpec: Record<string, 1 | -1>) {
                const entry = Object.entries(sortSpec)[0];
                const field = entry?.[0] ?? "index";
                const dir = entry?.[1] ?? 1;
                const sorted = [...matched].sort((a, b) => {
                  const aVal = (a as Record<string, number>)[field] ?? 0;
                  const bVal = (b as Record<string, number>)[field] ?? 0;
                  return (aVal - bVal) * dir;
                });
                return {
                  toArray: async () => sorted,
                };
              },
            };
          },
        };
      }

      if (name === "calendars") {
        return {
          find() {
            return {
              sort() {
                return {
                  limit() {
                    return {
                      next: async () => collections.calendars[0] ?? null,
                    };
                  },
                };
              },
            };
          },
        };
      }

      if (name === "closures") {
        return {
          find() {
            return {
              toArray: async () => collections.closures ?? [],
            };
          },
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("centers repository", () => {
  it("formats decimal hours into HH:MM", () => {
    expect(formatDecimalHour(9.5)).toBe("09:30");
    expect(formatDecimalHour(10)).toBe("10:00");
    expect(formatDecimalHour(20.25)).toBe("20:15");
  });

  it("filters closed/non-physical centers, strips internal fields, and derives weekly hours", async () => {
    const now = Date.UTC(2026, 11, 5);
    const db = createFakeDb({
      centers: [
        {
          _id: "640f8baea6ec0f3ec1f71330",
          id: "portanueva",
          index: 3,
          label: "Puertanueva",
          color: "#b8f4c2",
          address: "C. Muro de Prta Nueva, 1, 29005 Málaga",
          phone: "951 394 352",
          mobile: "640 976 658",
          closed: false,
          physical: true,
          billRef: "18",
          bbvaRef: "18",
          rooms: ["Kobido", "Corporales"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p3", embedSrc: "e3" },
        },
        {
          _id: "640f8baea6ec0f3ec1f7132e",
          id: "compania",
          index: 1,
          label: "Compañia",
          color: "#000000",
          address: "Calle Compañía, 42",
          phone: "951 387 919",
          mobile: "695 685 291",
          closed: true,
          physical: true,
          billRef: "15",
          bbvaRef: null,
          rooms: [],
          google: { latitude: "", longitude: "", placeId: "", embedSrc: "" },
        },
        {
          _id: "640f8baea6ec0f3ec1f71331",
          id: "online",
          index: 4,
          label: "Online",
          color: "#f4ee8f",
          address: "https://www.inandoutbelleza.es",
          phone: "",
          mobile: "",
          closed: false,
          physical: false,
          billRef: "17",
          bbvaRef: null,
          rooms: [],
          google: { latitude: "", longitude: "", placeId: "", embedSrc: "" },
        },
        {
          _id: "640f8baea6ec0f3ec1f7132d",
          id: "salitre",
          index: 0,
          label: "Salitre",
          color: "#cdfaff",
          address: "C. Salitre, 11, 29002 Málaga",
          phone: "951 131 460",
          mobile: "633 909 103",
          closed: false,
          physical: true,
          billRef: "14",
          bbvaRef: "14",
          rooms: ["Cera", "Faciales"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
        },
      ],
      calendars: [
        {
          _id: "6a40e3172f7cdb0027c89bf5",
          from: now - 86_400_000,
          to: now + 86_400_000,
          exceptions: [],
          weeks: [
            {
              created: now,
              days: [
                [],
                [
                  { centerIndex: 0, workerIndex: 1, from: 9.5, to: 18, created: now },
                  { centerIndex: 0, workerIndex: 2, from: 12, to: 20, created: now },
                  { centerIndex: 3, workerIndex: 3, from: 10, to: 20, created: now },
                ],
                [],
                [],
                [],
                [],
                [],
              ],
            },
          ],
        },
      ],
    });

    const result = await listPublicCenters(db, now);

    expect(result).toHaveLength(2);
    expect(result.map((c) => c.id)).toEqual(["salitre", "portanueva"]);
    expect(result[0]).toEqual({
      id: "salitre",
      index: 0,
      label: "Salitre",
      color: "#cdfaff",
      address: "C. Salitre, 11, 29002 Málaga",
      phone: "951 131 460",
      mobile: "633 909 103",
      rooms: ["Cera", "Faciales"],
      google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
      weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
    });
    expect(result[1]?.weeklyHours).toEqual([{ dayOfWeek: 1, open: "10:00", close: "20:00" }]);
  });

  it("attaches studio bankHoliday and closure spans per center while ignoring worker holidays", async () => {
    const dateStr = "2026-12-07";
    const now = madridLocalToUtcMs(dateStr, 9);
    const db = createFakeDb({
      centers: [
        {
          _id: "640f8baea6ec0f3ec1f7132d",
          id: "salitre",
          index: 0,
          label: "Salitre",
          color: "#cdfaff",
          address: "C. Salitre, 11",
          phone: "951 131 460",
          mobile: "633 909 103",
          closed: false,
          physical: true,
          billRef: "14",
          bbvaRef: "14",
          rooms: ["Cera"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
        },
        {
          _id: "640f8baea6ec0f3ec1f71330",
          id: "buenaventura",
          index: 2,
          label: "Buenaventura",
          color: "#ffcdcd",
          address: "C. Prta Buenaventura, 4",
          phone: "951 387 919",
          mobile: "695 685 291",
          closed: false,
          physical: true,
          billRef: "18",
          bbvaRef: "18",
          rooms: ["Faciales"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p2", embedSrc: "e2" },
        },
      ],
      calendars: [],
      closures: [
        {
          _id: "641f447ae6e56816dae57601",
          type: "bankHoliday",
          description: "Puente de la Constitución",
          centerIndex: 0,
          from: madridLocalToUtcMs(dateStr, 0),
          to: madridLocalToUtcMs(dateStr, 23),
          created: now,
        },
        {
          _id: "641f447ae6e56816dae57602",
          type: "holiday",
          description: "Vacaciones Marta",
          status: "accepted",
          workerIndex: 1,
          from: madridLocalToUtcMs(dateStr, 0),
          to: madridLocalToUtcMs(dateStr, 23),
          created: now,
        },
      ],
    });

    const result = await listPublicCenters(db, now);

    expect(result[0]?.closures).toEqual([
      {
        from: "2026-12-07",
        to: "2026-12-07",
        type: "bankHoliday",
        description: "Puente de la Constitución",
      },
    ]);
    expect(result[1]?.closures).toBeUndefined();
  });

  it("computes the widest boundaries across all weeks of the active calendar while ignoring exceptions and worker closures", async () => {
    const now = madridLocalToUtcMs("2026-12-30", 12);
    const db = createFakeDb({
      centers: [
        {
          _id: "640f8baea6ec0f3ec1f71330",
          id: "buenaventura",
          index: 2,
          label: "Buenaventura",
          color: "#ffcdcd",
          address: "C. Prta Buenaventura, 4",
          phone: "951 387 919",
          mobile: "695 685 291",
          closed: false,
          physical: true,
          billRef: "18",
          bbvaRef: "18",
          rooms: ["Faciales"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p2", embedSrc: "e2" },
        },
      ],
      calendars: [
        {
          _id: "6b1cbc7388795eb48dd86757",
          from: madridLocalToUtcMs("2026-12-21", 0),
          to: madridLocalToUtcMs("2027-01-10", 23.99),
          exceptions: [
            // Widening exception (must be ignored)
            {
              timestamp: madridLocalToUtcMs("2026-12-23", 12),
              workerIndex: 18,
              centerIndex: 2,
              from: 8,
              to: 22,
            },
            // Narrowing exception on current week Thursday (must be ignored)
            {
              timestamp: madridLocalToUtcMs("2026-12-31", 12),
              workerIndex: 18,
              centerIndex: 2,
              from: 10,
              to: 17.5,
            },
          ],
          weeks: [
            // Week 0: closes at 20:00 on Mon/Tue/Wed/Thu
            {
              created: now,
              days: [
                [],
                [{ centerIndex: 2, workerIndex: 18, from: 10, to: 20, created: now }],
                [{ centerIndex: 2, workerIndex: 18, from: 10, to: 20, created: now }],
                [{ centerIndex: 2, workerIndex: 18, from: 10, to: 20, created: now }],
                [{ centerIndex: 2, workerIndex: 18, from: 10, to: 20, created: now }],
                [],
                [],
              ],
            },
            // Week 1: opens earlier at 09:30 on Wed, closes at 18:30 on Mon/Thu
            {
              created: now,
              days: [
                [],
                [
                  { centerIndex: 2, workerIndex: 5, from: 10, to: 16, created: now },
                  { centerIndex: 2, workerIndex: 18, from: 11, to: 18.5, created: now },
                ],
                [],
                [
                  { centerIndex: 2, workerIndex: 5, from: 9.5, to: 16, created: now },
                  { centerIndex: 2, workerIndex: 18, from: 11, to: 19, created: now },
                ],
                [
                  { centerIndex: 2, workerIndex: 5, from: 10, to: 16, created: now },
                  { centerIndex: 2, workerIndex: 18, from: 11, to: 18.5, created: now },
                ],
                [],
                [],
              ],
            },
          ],
        },
      ],
      closures: [
        // Worker holiday on Monday 2026-12-28 (must be ignored for center opening hours)
        {
          _id: "641f447ae6e56816dae57609",
          type: "holiday",
          description: "Vacaciones Patricia",
          status: "accepted",
          workerIndex: 18,
          from: madridLocalToUtcMs("2026-12-28", 0),
          to: madridLocalToUtcMs("2026-12-28", 23.99),
          created: now,
        },
      ],
    });

    const result = await listPublicCenters(db, now);

    expect(result[0]?.weeklyHours).toEqual([
      { dayOfWeek: 1, open: "10:00", close: "20:00" },
      { dayOfWeek: 2, open: "10:00", close: "20:00" },
      { dayOfWeek: 3, open: "09:30", close: "20:00" },
      { dayOfWeek: 4, open: "10:00", close: "20:00" },
    ]);
  });

  it("does not fall back to expired previous calendars when none covers the current week", async () => {
    const now = madridLocalToUtcMs("2026-12-30", 12);
    const db = createFakeDb({
      centers: [
        {
          _id: "640f8baea6ec0f3ec1f71330",
          id: "buenaventura",
          index: 2,
          label: "Buenaventura",
          color: "#ffcdcd",
          address: "C. Prta Buenaventura, 4",
          phone: "951 387 919",
          mobile: "695 685 291",
          closed: false,
          physical: true,
          billRef: "18",
          bbvaRef: "18",
          rooms: ["Faciales"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p2", embedSrc: "e2" },
        },
      ],
      calendars: [
        {
          _id: "6a40e3172f7cdb0027c89bf5",
          from: madridLocalToUtcMs("2026-06-27", 0),
          to: madridLocalToUtcMs("2026-12-20", 23.99),
          exceptions: [],
          weeks: [
            {
              created: now,
              days: [
                [],
                [{ centerIndex: 2, workerIndex: 18, from: 10, to: 20, created: now }],
                [],
                [],
                [],
                [],
                [],
              ],
            },
          ],
        },
      ],
    });

    const result = await listPublicCenters(db, now);

    expect(result[0]?.weeklyHours).toEqual([]);
  });
});
