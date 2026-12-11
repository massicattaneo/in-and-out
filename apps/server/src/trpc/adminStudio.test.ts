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
    authProviders: { google: false, apple: false },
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
    expect(initial.physicalCenters.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
    expect(initial.cashAdjustments).toEqual({ salitre: 120.5, buenaventura: 0 });
    expect(initial.minDaysHolidayRequest).toBe(15);

    const updated = await caller.settings.update({
      bookingOnlineEnabled: false,
      cashAdjustments: { salitre: 200, buenaventura: 75.25 },
      minDaysHolidayRequest: 21,
      sendingCharge: 6.5,
      freeChargeLimit: 80,
    });

    expect(updated.bookingOnlineEnabled).toBe(false);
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
});
