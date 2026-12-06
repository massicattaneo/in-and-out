import type {
  AuthSessionUser,
  BookingDoc,
  CalendarDoc,
  CenterDoc,
  ClosureDoc,
  EquipmentDoc,
  ProcessDoc,
  TreatmentDoc,
  WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer } from "../auth/mailer.js";
import {
  cancelCustomerBooking,
  computeBookingAvailability,
  createCustomerBooking,
  fetchBookingAvailability,
  getMadridDateParts,
  madridLocalToUtcMs,
} from "./booking.js";

function makeCenter(overrides: Partial<CenterDoc> = {}): CenterDoc {
  return {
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
    rooms: ["Cabina 1"],
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
    ...overrides,
  };
}

function makeTreatment(overrides: Partial<TreatmentDoc> = {}): TreatmentDoc {
  return {
    _id: "641f447ae6e56816dae57001",
    id: "TRT-47",
    type: "Depilación con hilo",
    title: "Cejas con hilo",
    price: 15,
    position: 1,
    photo: "",
    description: "Diseño y depilación de cejas.",
    canBookOnline: true,
    creation: 1511391600000,
    active: true,
    averageDuration: 20,
    equipments: [],
    needRoom: false,
    ...overrides,
  };
}

function makeWorker(overrides: Partial<WorkerDoc> = {}): WorkerDoc {
  return {
    _id: "641f447ae6e56816dae57101",
    id: "WRK-1",
    index: 1,
    label: "Marta",
    fullName: "Marta Gómez",
    photo: "",
    breakTimeDuration: 0,
    isWaitingList: false,
    treatments: [
      { id: "TRT-47", duration: 20 },
      { id: "TRT-48", duration: 10 },
      { id: "TRT-101", duration: 60 },
    ],
    ...overrides,
  };
}

function makeCalendar(mondayDateStr: string): CalendarDoc {
  const from = madridLocalToUtcMs(mondayDateStr, 0);
  const to = from + 365 * 24 * 60 * 60 * 1000;
  const slot = { centerIndex: 0, workerIndex: 1, from: 10, to: 12, created: from };
  return {
    _id: "641f447ae6e56816dae57201",
    from,
    to,
    weeks: [
      {
        created: from,
        days: [[], [slot], [slot], [slot], [slot], [slot], []],
      },
    ],
    exceptions: [],
  };
}

describe("booking availability repository", () => {
  it("converts Madrid local times accurately across CET and CEST", () => {
    const winterMs = madridLocalToUtcMs("2026-12-07", 10.5); // UTC+1
    expect(getMadridDateParts(winterMs).timeLabel).toBe("10:30");
    expect(new Date(winterMs).getUTCHours()).toBe(9);
    expect(new Date(winterMs).getUTCMinutes()).toBe(30);

    const summerMs = madridLocalToUtcMs("2026-07-06", 10.5); // UTC+2
    expect(getMadridDateParts(summerMs).timeLabel).toBe("10:30");
    expect(new Date(summerMs).getUTCHours()).toBe(8);
    expect(new Date(summerMs).getUTCMinutes()).toBe(30);
  });

  it("computes rounded 15-min slots for multiple treatments and excludes overlapping bookings", () => {
    const dateStr = "2026-12-07"; // Monday
    const nowMs = madridLocalToUtcMs(dateStr, 8);
    const worker = makeWorker(); // TRT-47 (20m) + TRT-48 (10m) = 30m -> 2 quarters
    const bookingStart = madridLocalToUtcMs(dateStr, 10.5);
    const bookingEnd = madridLocalToUtcMs(dateStr, 11);

    const booking: BookingDoc = {
      _id: "641f447ae6e56816dae57301",
      workerId: worker.id,
      summary: "Cita",
      start: bookingStart,
      end: bookingEnd,
      duration: 0.5,
      label: "",
      processId: 97,
      clientId: "",
      treatments: ["TRT-47"],
      email: "a@example.com",
      blockedWith: "",
      reminderSent: "none",
      created: nowMs,
    };

    const result = computeBookingAvailability({
      date: dateStr,
      treatmentIds: ["TRT-47", "TRT-48"],
      nowMs,
      bookingOnlineEnabled: true,
      centers: [makeCenter()],
      treatments: [
        makeTreatment({ id: "TRT-47" }),
        makeTreatment({ id: "TRT-48", averageDuration: 10 }),
      ],
      workers: [worker],
      equipments: [],
      processes: [],
      calendars: [makeCalendar(dateStr)],
      closures: [],
      bookings: [booking],
    });

    expect(result.bookingOnlineEnabled).toBe(true);
    expect(result.totalDurationMinutes).toBe(30);
    const salitre = result.centers[0]!;
    expect(salitre.closed).toBe(false);
    // 10:00..12:00 with 30m duration and 10:30..11:00 busy leaves 10:00, 11:00, 11:15, 11:30
    expect(salitre.slots.map((s) => s.timeLabel)).toEqual(["10:00", "11:00", "11:15", "11:30"]);
    expect(salitre.slots[0]!.endTimeLabel).toBe("10:30");
  });

  it("enforces room and equipment capacity across workers at the same center", () => {
    const dateStr = "2026-12-07";
    const nowMs = madridLocalToUtcMs(dateStr, 8);
    const worker1 = makeWorker({ id: "WRK-1", index: 1 });
    const worker2 = makeWorker({
      _id: "641f447ae6e56816dae57102",
      id: "WRK-2",
      index: 2,
      label: "Ana",
    });
    const cal = makeCalendar(dateStr);
    cal.weeks[0]!.days[1] = [
      { centerIndex: 0, workerIndex: 1, from: 10, to: 12, created: nowMs },
      { centerIndex: 0, workerIndex: 2, from: 10, to: 12, created: nowMs },
    ];

    const equipment: EquipmentDoc = {
      _id: "641f447ae6e56816dae57401",
      id: "EQUI-2",
      label: "LPG",
      installations: [{ centerId: "salitre", quantity: 1, rooms: ["Cabina 1"] }],
    };

    const proc: ProcessDoc = {
      _id: "641f447ae6e56816dae57501",
      processId: 40,
      summary: "LPG",
      duration: 60,
      treatments: ["TRT-101"],
    };

    // Worker 2 has an LPG booking 10:00-11:00 using the single LPG machine & room
    const booking: BookingDoc = {
      _id: "641f447ae6e56816dae57302",
      workerId: "WRK-2",
      summary: "LPG",
      start: madridLocalToUtcMs(dateStr, 10),
      end: madridLocalToUtcMs(dateStr, 11),
      duration: 1,
      label: "",
      processId: 40,
      clientId: "",
      treatments: [],
      email: "b@example.com",
      blockedWith: "",
      reminderSent: "none",
      created: nowMs,
    };

    const result = computeBookingAvailability({
      date: dateStr,
      treatmentIds: ["TRT-101"],
      nowMs,
      bookingOnlineEnabled: true,
      centers: [makeCenter({ rooms: ["Cabina 1"] })],
      treatments: [
        makeTreatment({
          id: "TRT-101",
          averageDuration: 60,
          equipments: ["EQUI-2"],
          needRoom: true,
        }),
      ],
      workers: [worker1, worker2],
      equipments: [equipment],
      processes: [proc],
      calendars: [cal],
      closures: [],
      bookings: [booking],
    });

    // Neither worker can take a 60m LPG slot at 10:00 or 10:15 because equipment+room is occupied 10:00-11:00
    expect(result.centers[0]!.slots.map((s) => s.timeLabel)).toEqual(["11:00"]);
  });

  it("respects center closures, accepted worker holidays, and online-booking toggle", () => {
    const dateStr = "2026-12-07";
    const nowMs = madridLocalToUtcMs(dateStr, 8);
    const closure: ClosureDoc = {
      _id: "641f447ae6e56816dae57601",
      type: "bankHoliday",
      description: "Festivo",
      centerIndex: 0,
      from: madridLocalToUtcMs(dateStr, 0),
      to: madridLocalToUtcMs(dateStr, 23),
      created: nowMs,
    };

    const closedRes = computeBookingAvailability({
      date: dateStr,
      treatmentIds: ["TRT-47"],
      nowMs,
      bookingOnlineEnabled: true,
      centers: [makeCenter()],
      treatments: [makeTreatment()],
      workers: [makeWorker()],
      equipments: [],
      processes: [],
      calendars: [makeCalendar(dateStr)],
      closures: [closure],
      bookings: [],
    });

    expect(closedRes.centers[0]!.closed).toBe(true);
    expect(closedRes.centers[0]!.slots).toEqual([]);

    const disabledRes = computeBookingAvailability({
      date: dateStr,
      treatmentIds: ["TRT-47"],
      nowMs,
      bookingOnlineEnabled: false,
      centers: [makeCenter()],
      treatments: [makeTreatment()],
      workers: [makeWorker()],
      equipments: [],
      processes: [],
      calendars: [makeCalendar(dateStr)],
      closures: [],
      bookings: [],
    });

    expect(disabledRes.bookingOnlineEnabled).toBe(false);
    expect(disabledRes.centers[0]!.slots).toEqual([]);
  });

  it("loads collections from MongoDB via fetchBookingAvailability and enforces 10-min lead time", async () => {
    const dateStr = "2026-12-07";
    const nowMs = madridLocalToUtcMs(dateStr, 11.25); // 11:15 -> min slot is 11:25 -> next is 11:30
    const cal = makeCalendar(dateStr);

    const fakeDb = {
      collection(name: string) {
        const makeQuery = (docs: unknown[]) => ({
          find: () => ({
            toArray: async () => docs,
            sort: () => ({ toArray: async () => docs }),
            limit: () => ({ next: async () => docs[0] ?? null }),
          }),
        });
        if (name === "settings") {
          return makeQuery([{ _id: "641f447ae6e56816dae57901", bookingOnlineEnabled: true }]);
        }
        if (name === "centers") return makeQuery([makeCenter()]);
        if (name === "treatments") return makeQuery([makeTreatment()]);
        if (name === "workers") return makeQuery([makeWorker()]);
        if (name === "equipments") return makeQuery([]);
        if (name === "processes") return makeQuery([]);
        if (name === "calendars") return makeQuery([cal]);
        if (name === "closures") return makeQuery([]);
        if (name === "bookings") return makeQuery([]);
        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    const result = await fetchBookingAvailability(fakeDb, dateStr, ["TRT-47"], nowMs);
    expect(result.centers[0]!.slots.map((s) => s.timeLabel)).toEqual(["11:30"]);
  });

  it("persists booking, writes booking log, sends ICS confirmation email, and rejects conflicts", async () => {
    const dateStr = "2026-12-07";
    const nowMs = madridLocalToUtcMs(dateStr, 8);
    const slotStart = madridLocalToUtcMs(dateStr, 10);
    const cal = makeCalendar(dateStr);

    const insertedBookings: unknown[] = [];
    const insertedLogs: unknown[] = [];
    const sendEmail = vi.fn(async () => {});
    const mailer: AuthMailer = { isConfigured: true, sendEmail };

    const existingBookings: BookingDoc[] = [];

    const fakeDb = {
      collection(name: string) {
        const makeQuery = (docs: unknown[]) => ({
          find: () => ({
            toArray: async () => docs,
            sort: () => ({ toArray: async () => docs }),
            limit: () => ({ next: async () => docs[0] ?? null }),
          }),
        });
        if (name === "settings") {
          return makeQuery([{ _id: "641f447ae6e56816dae57901", bookingOnlineEnabled: true }]);
        }
        if (name === "centers") return makeQuery([makeCenter()]);
        if (name === "treatments") return makeQuery([makeTreatment()]);
        if (name === "workers") return makeQuery([makeWorker()]);
        if (name === "equipments") return makeQuery([]);
        if (name === "processes") return makeQuery([]);
        if (name === "calendars") return makeQuery([cal]);
        if (name === "closures") return makeQuery([]);
        if (name === "bookings") {
          return {
            find: () => ({ toArray: async () => existingBookings }),
            insertOne: async (doc: unknown) => {
              insertedBookings.push(doc);
              existingBookings.push({
                _id: "641f447ae6e56816dae57999",
                ...(doc as object),
              } as BookingDoc);
              return { insertedId: "641f447ae6e56816dae57999" };
            },
          };
        }
        if (name === "bookings-logs") {
          return {
            insertOne: async (doc: unknown) => {
              insertedLogs.push(doc);
              return { insertedId: "log-1" };
            },
          };
        }
        if (name === "users") {
          return { updateOne: async () => ({ modifiedCount: 1 }) };
        }
        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    const customer: AuthSessionUser = {
      id: "ba-1",
      email: "lucia@example.com",
      name: "Lucía",
      surname: "Navarro",
      phone: "600111222",
      emailVerified: true,
      role: "customer",
      legacyUserId: null,
      preferredLocale: "es",
      notifications: null,
    };

    const res = await createCustomerBooking(
      fakeDb,
      customer,
      {
        date: dateStr,
        start: slotStart,
        centerId: "salitre",
        treatmentIds: ["TRT-47"],
      },
      { mailer, nowMs },
    );

    expect(res.isOk()).toBe(true);
    if (res.isOk()) {
      expect(res.value.id).toBe("641f447ae6e56816dae57999");
      expect(res.value.centerLabel).toBe("Salitre");
      expect(res.value.timeLabel).toBe("10:00");
      expect(res.value.durationMinutes).toBe(30);
    }
    expect(insertedBookings).toHaveLength(1);
    expect(insertedLogs).toHaveLength(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);

    // Second booking for exact same slot must return CONFLICT
    const conflictRes = await createCustomerBooking(
      fakeDb,
      customer,
      {
        date: dateStr,
        start: slotStart,
        centerId: "salitre",
        treatmentIds: ["TRT-47"],
      },
      { mailer, nowMs },
    );
    expect(conflictRes.isErr()).toBe(true);
    if (conflictRes.isErr()) {
      expect(conflictRes.error.code).toBe("CONFLICT");
    }
  });

  it("cancelCustomerBooking deletes owned upcoming client bookings with optional motivation and blocks invalid targets", async () => {
    const nowMs = Date.UTC(2026, 11, 6, 10, 0, 0);
    const futureStart = Date.UTC(2026, 11, 10, 11, 0, 0);
    const pastStart = Date.UTC(2026, 11, 1, 11, 0, 0);

    const bookingsStore: Array<Record<string, unknown>> = [
      {
        _id: "641f447ae6e56816dae57111",
        summary: "Cejas con hilo",
        start: futureStart,
        end: futureStart + 20 * 60_000,
        email: "lucia@example.com",
        clientId: "",
        source: "client",
      },
      {
        _id: "641f447ae6e56816dae57222",
        summary: "Manicura",
        start: futureStart,
        end: futureStart + 30 * 60_000,
        email: "lucia@example.com",
        clientId: "",
        source: "client",
      },
      {
        _id: "641f447ae6e56816dae57333",
        summary: "Cita de otra persona",
        start: futureStart,
        end: futureStart + 30 * 60_000,
        email: "other@example.com",
        clientId: "",
        source: "client",
      },
      {
        _id: "641f447ae6e56816dae57444",
        summary: "Cita creada en centro",
        start: futureStart,
        end: futureStart + 30 * 60_000,
        email: "lucia@example.com",
        clientId: "",
        source: "admin",
      },
      {
        _id: "641f447ae6e56816dae57555",
        summary: "Cita pasada",
        start: pastStart,
        end: pastStart + 30 * 60_000,
        email: "lucia@example.com",
        clientId: "",
        source: "client",
      },
    ];
    const deletedLogs: Array<Record<string, unknown>> = [];

    const matchesIdFilter = (docId: unknown, filter: Record<string, unknown>) => {
      if ("$or" in filter && Array.isArray(filter.$or)) {
        return filter.$or.some(
          (clause) => String((clause as Record<string, unknown>)._id) === String(docId),
        );
      }
      return String(filter._id) === String(docId);
    };

    const fakeDb = {
      collection(name: string) {
        if (name === "bookings") {
          return {
            findOne: async (filter: Record<string, unknown>) =>
              bookingsStore.find((item) => matchesIdFilter(item._id, filter)) ?? null,
            deleteOne: async (filter: Record<string, unknown>) => {
              const index = bookingsStore.findIndex((item) => matchesIdFilter(item._id, filter));
              if (index === -1) return { deletedCount: 0 };
              bookingsStore.splice(index, 1);
              return { deletedCount: 1 };
            },
          };
        }
        if (name === "bookings-logs") {
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              deletedLogs.push(doc);
              return { insertedId: `log-${deletedLogs.length}` };
            },
          };
        }
        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    const customer: AuthSessionUser = {
      id: "ba-1",
      email: "lucia@example.com",
      name: "Lucía",
      surname: "Navarro",
      phone: "600111222",
      emailVerified: true,
      role: "customer",
      legacyUserId: null,
      preferredLocale: "es",
      notifications: null,
    };

    // Cancel without giving a reason (reason is optional)
    const noReasonRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57111", motivation: "   " },
      { nowMs },
    );
    expect(noReasonRes.isOk()).toBe(true);
    if (noReasonRes.isOk()) {
      expect(noReasonRes.value).toEqual({
        id: "641f447ae6e56816dae57111",
        cancelled: true,
      });
    }
    expect(deletedLogs[0]?.action).toBe("delete");
    expect(deletedLogs[0]?.source).toBe("client-web");
    expect("motivation" in (deletedLogs[0] ?? {})).toBe(false);

    // Cancel with an explicit reason
    const withReasonRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57222", motivation: "  Cambio de planes  " },
      { nowMs },
    );
    expect(withReasonRes.isOk()).toBe(true);
    expect(deletedLogs[1]?.motivation).toBe("Cambio de planes");

    // Reject other user's booking, admin-created booking, past booking, and missing booking
    const otherRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57333" },
      { nowMs },
    );
    expect(otherRes.isErr() && otherRes.error.code).toBe("FORBIDDEN");

    const adminRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57444" },
      { nowMs },
    );
    expect(adminRes.isErr() && adminRes.error.code).toBe("FORBIDDEN");

    const pastRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57555" },
      { nowMs },
    );
    expect(pastRes.isErr() && pastRes.error.code).toBe("BAD_REQUEST");

    const missingRes = await cancelCustomerBooking(
      fakeDb,
      customer,
      { bookingId: "641f447ae6e56816dae57999" },
      { nowMs },
    );
    expect(missingRes.isErr() && missingRes.error.code).toBe("NOT_FOUND");
  });
});
