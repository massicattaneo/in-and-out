import { getPinoLogger } from "@in-and-out/domain";
import { TRPCError } from "@trpc/server";
import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer } from "../auth/mailer.js";
import { requestDesktopOtp, verifyDesktopOtp } from "../repositories/desktopAuth.js";
import { adminRouter } from "./adminRouter.js";

function createInMemoryStudioDb() {
  const collections = new Map<string, Record<string, unknown>[]>([
    [
      "settings",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c001"),
          bookingOnlineEnabled: true,
          cashAdjustments: { salitre: 120.5 },
          minDaysHolidayRequest: 15,
          sendingCharge: 4.95,
          freeChargeLimit: 50,
        },
      ],
    ],
    [
      "centers",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c010"),
          id: "salitre",
          index: 0,
          label: "SALITRE",
          color: "#56ab29",
          address: "C/ Salitre 12",
          phone: "952000001",
          mobile: "600000001",
          closed: false,
          physical: true,
          billRef: "SAL",
          bbvaRef: "BBVA-SAL",
          rooms: ["Cabina 1", "Cabina 2"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "https://e" },
        },
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c011"),
          id: "buenaventura",
          index: 1,
          label: "BUENAVENTURA",
          color: "#f59e0b",
          address: "C/ Buenaventura 8",
          phone: "952000002",
          mobile: "600000002",
          closed: false,
          physical: true,
          billRef: "TEA",
          bbvaRef: null,
          rooms: ["Cabina A"],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p2", embedSrc: "https://e2" },
        },
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c012"),
          id: "online",
          index: 2,
          label: "ONLINE",
          color: "#111111",
          address: "",
          phone: "",
          mobile: "",
          closed: false,
          physical: false,
          billRef: "ONL",
          bbvaRef: null,
          rooms: [],
          google: { latitude: "", longitude: "", placeId: "", embedSrc: "" },
        },
      ],
    ],
    [
      "equipments",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c020"),
          id: "EQUI-1",
          label: "Indiba",
          installations: [{ centerId: "salitre", quantity: 1, rooms: ["Cabina 1"] }],
        },
      ],
    ],
    [
      "treatments",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c030"),
          id: "TRT-1",
          type: "Facial",
          title: "Indiba Facial",
          price: 65,
          position: 1,
          photo: "",
          description: "",
          canBookOnline: true,
          creation: 1700000000000,
          active: true,
          averageDuration: 60,
          equipments: ["EQUI-1"],
          needRoom: true,
        },
      ],
    ],
    [
      "processes",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c040"),
          processId: 1,
          summary: "Limpieza cabina",
          duration: 0.25,
          treatments: [],
        },
      ],
    ],
    [
      "workers",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c050"),
          id: "1",
          index: 1,
          label: "Elena",
          fullName: "Elena Ruiz",
          email: "elena@inandoutbelleza.es",
          photo: "",
          breakTimeDuration: 0.5,
          isWaitingList: false,
          treatments: [],
        },
      ],
    ],
    [
      "calendars",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9c060"),
          from: Date.UTC(2026, 0, 5, 0, 0, 0),
          to: Date.UTC(2026, 11, 31, 22, 59, 59),
          weeks: [
            {
              created: 1001,
              days: [
                [],
                [{ centerIndex: 0, workerIndex: 1, from: 9.5, to: 18, created: 101 }],
                [],
                [],
                [],
                [],
                [],
              ],
            },
            {
              created: 1002,
              days: [
                [],
                [],
                [{ centerIndex: 0, workerIndex: 1, from: 10, to: 19, created: 102 }],
                [],
                [],
                [],
                [],
              ],
            },
          ],
          exceptions: [
            {
              timestamp: Date.UTC(2026, 0, 10, 10, 0, 0),
              workerIndex: 1,
              centerIndex: 0,
              from: 10,
              to: 14,
            },
            {
              timestamp: Date.UTC(2026, 5, 10, 10, 0, 0),
              workerIndex: 1,
              centerIndex: 0,
              from: 10,
              to: 14,
            },
          ],
        },
      ],
    ],
  ]);

  const getDocs = (name: string) => {
    const existing = collections.get(name);
    if (existing) return existing;
    const created: Record<string, unknown>[] = [];
    collections.set(name, created);
    return created;
  };

  const matchesFilter = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean =>
    Object.entries(filter).every(([key, expected]) => {
      if (expected && typeof expected === "object") {
        if ("$ne" in expected) return doc[key] !== (expected as { $ne: unknown }).$ne;
        if ("$gt" in expected) return Number(doc[key]) > Number((expected as { $gt: unknown }).$gt);
        if ("$in" in expected) {
          const vals = (expected as { $in: unknown[] }).$in;
          return vals.some((v) => String(v) === String(doc[key]));
        }
      }
      if (doc[key] instanceof ObjectId || expected instanceof ObjectId) {
        return String(doc[key]) === String(expected);
      }
      return doc[key] === expected;
    });

  return {
    collection(name: string) {
      return {
        find(filter: Record<string, unknown> = {}) {
          const matched = getDocs(name).filter((doc) => matchesFilter(doc, filter));
          return {
            sort() {
              return this;
            },
            toArray: async () => matched,
          };
        },
        async findOne(filter: Record<string, unknown> = {}) {
          return getDocs(name).find((doc) => matchesFilter(doc, filter)) ?? null;
        },
        async insertOne(doc: Record<string, unknown>) {
          getDocs(name).push({ ...doc });
          return { acknowledged: true, insertedId: doc._id ?? new ObjectId() };
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> },
          options?: { upsert?: boolean },
        ) {
          let doc = getDocs(name).find((item) => matchesFilter(item, filter));
          if (!doc) {
            if (!options?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            doc = { ...filter };
            getDocs(name).push(doc);
          }
          if (update.$set) Object.assign(doc, update.$set);
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async deleteOne(filter: Record<string, unknown> = {}) {
          const docs = getDocs(name);
          const idx = docs.findIndex((doc) => matchesFilter(doc, filter));
          if (idx === -1) return { deletedCount: 0 };
          docs.splice(idx, 1);
          return { deletedCount: 1 };
        },
      };
    },
  } as unknown as Db;
}

async function createAdminCaller(db: Db, authenticated = true) {
  const secret = "test-admin-studio-secret-32-chars!";
  const tokenService = createDesktopSessionTokenService(secret);
  let desktopSession = null;

  if (authenticated) {
    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };
    await requestDesktopOtp(db, "maxi", { mailer, isProduction: false, otpSecret: secret });
    const verified = await verifyDesktopOtp(
      db,
      { userId: "maxi", code: sentCode },
      { tokenService, otpSecret: secret },
    );
    if (verified.isOk()) {
      desktopSession = tokenService.verifyToken(verified.value.token);
    }
  }

  return adminRouter.createCaller({
    headers: new Headers(),
    session: null,
    desktopSession,
    authProviders: { google: false, apple: false, facebook: false },
    db,
    desktopSessionTokens: tokenService,
    authSecret: secret,
    isProduction: false,
    webOrigin: "http://localhost:3000",
    logger: getPinoLogger({ prettier: false }),
    requestId: "test-req-studio",
  });
}

describe("adminRouter settings & centers procedures", () => {
  it("rejects unauthenticated access to settings and centers", async () => {
    const db = createInMemoryStudioDb();
    const anonCaller = await createAdminCaller(db, false);

    await expect(anonCaller.settings.get()).rejects.toBeInstanceOf(TRPCError);
    await expect(anonCaller.centers.list()).rejects.toBeInstanceOf(TRPCError);
  });

  it("reads and updates global studio settings with active physical centers", async () => {
    const db = createInMemoryStudioDb();
    const caller = await createAdminCaller(db, true);

    const initial = await caller.settings.get();
    expect(initial.bookingOnlineEnabled).toBe(true);
    expect(initial.aiModeEnabled).toBe(true);
    expect(initial.physicalCenters.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
    expect(initial.cashAdjustments).toEqual({ salitre: 120.5, buenaventura: 0 });
    expect(initial.minDaysHolidayRequest).toBe(15);

    const updated = await caller.settings.update({
      bookingOnlineEnabled: false,
      aiModeEnabled: false,
      cashAdjustments: { salitre: 200, buenaventura: 75.25 },
      minDaysHolidayRequest: 21,
      sendingCharge: 6.5,
      freeChargeLimit: 80,
    });

    expect(updated.bookingOnlineEnabled).toBe(false);
    expect(updated.aiModeEnabled).toBe(false);
    expect(updated.cashAdjustments).toEqual({ salitre: 200, buenaventura: 75.25 });
    expect(updated.minDaysHolidayRequest).toBe(21);
    expect(updated.sendingCharge).toBe(6.5);
    expect(updated.freeChargeLimit).toBe(80);
  });

  it("lists centers with room equipment usage and updates center details with deduplicated rooms", async () => {
    const db = createInMemoryStudioDb();
    const caller = await createAdminCaller(db, true);

    const list = await caller.centers.list();
    expect(list.centers).toHaveLength(3);
    const salitre = list.centers.find((c) => c.id === "salitre");
    expect(salitre?.roomEquipmentUsage).toEqual({ "Cabina 1": ["Indiba"] });

    const updated = await caller.centers.update({
      id: "salitre",
      label: "SALITRE CENTRO",
      address: "C/ Salitre 14",
      phone: "952111222",
      mobile: "600111222",
      color: "#228833",
      rooms: ["Cabina 1", "Cabina 2", "cabina 1", "Cabina VIP"],
    });

    expect(updated.label).toBe("SALITRE CENTRO");
    expect(updated.rooms).toEqual(["Cabina 1", "Cabina 2", "Cabina VIP"]);
    expect(updated.roomEquipmentUsage).toEqual({ "Cabina 1": ["Indiba"] });
  });

  it("supports full CRUD on equipments with linked treatments and auto-generated EQUI codes", async () => {
    const db = createInMemoryStudioDb();
    const caller = await createAdminCaller(db, true);

    const list = await caller.equipments.list();
    expect(list.equipments).toHaveLength(1);
    expect(list.equipments[0]?.linkedTreatments).toEqual(["Facial: Indiba Facial"]);

    const created = await caller.equipments.create({
      label: "Láser Diodo",
      installations: [{ centerId: "salitre", quantity: 2, rooms: ["Cabina 2"] }],
    });
    expect(created.id).toBe("EQUI-2");
    expect(created.installations[0]?.quantity).toBe(2);

    const updated = await caller.equipments.update({
      id: "EQUI-2",
      label: "Láser Diodo Pro",
      installations: [{ centerId: "salitre", quantity: 3, rooms: ["Cabina 1", "Cabina 2"] }],
    });
    expect(updated.label).toBe("Láser Diodo Pro");
    expect(updated.installations[0]?.quantity).toBe(3);

    const deleted = await caller.equipments.delete({ id: "EQUI-2" });
    expect(deleted.deleted).toBe(true);
    const afterDelete = await caller.equipments.list();
    expect(afterDelete.equipments).toHaveLength(1);
  });

  it("supports full CRUD on processes (Citas Rápidas) with auto-increment processId", async () => {
    const db = createInMemoryStudioDb();
    const caller = await createAdminCaller(db, true);

    const list = await caller.processes.list();
    expect(list.processes).toHaveLength(1);
    expect(list.treatments).toHaveLength(1);

    const created = await caller.processes.create({
      summary: "Retoque exprés",
      duration: 0.5,
      treatments: ["TRT-1"],
    });
    expect(created.processId).toBe(2);
    expect(created.treatments).toEqual(["TRT-1"]);

    const updated = await caller.processes.update({
      processId: 2,
      summary: "Retoque exprés 45m",
      duration: 0.75,
      treatments: ["TRT-1"],
    });
    expect(updated.duration).toBe(0.75);

    await caller.processes.delete({ processId: 2 });
    const afterDelete = await caller.processes.list();
    expect(afterDelete.processes).toHaveLength(1);
  });

  it("supports calendar CRUD, preserves exceptions on date update, and rotates weeks on clone", async () => {
    const db = createInMemoryStudioDb();
    const caller = await createAdminCaller(db, true);

    const initial = await caller.calendars.list();
    expect(initial.calendars).toHaveLength(1);
    const sourceId = initial.calendars[0]!.id;

    // Updating dates must preserve existing exceptions
    const updatedDates = await caller.calendars.update({
      id: sourceId,
      fromDate: "2026-01-05",
      toDate: "2026-12-30",
    });
    expect(updatedDates.exceptions).toHaveLength(2);

    // Clone 1 week after start (2026-01-12): 2-week rotation shifts week[1] -> week[0], splits exceptions
    const cloned = await caller.calendars.clone({
      id: sourceId,
      changeDate: "2026-01-12",
    });
    expect(cloned.closed.exceptions).toHaveLength(1);
    expect(cloned.created.exceptions).toHaveLength(1);
    expect(cloned.created.weeks[0]?.created).toBe(1002);
    expect(cloned.created.weeks[1]?.created).toBe(1001);

    // Create + Delete
    const extra = await caller.calendars.create({
      fromDate: "2027-01-01",
      toDate: "2027-06-30",
    });
    expect(extra.weeks).toEqual([]);
    await caller.calendars.delete({ id: extra.id });
    const final = await caller.calendars.list();
    expect(final.calendars).toHaveLength(2);
  });
});
