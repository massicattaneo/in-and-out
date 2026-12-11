import { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer } from "../auth/mailer.js";
import { adminRouter } from "./adminRouter.js";
import type { TrpcContext } from "./trpc.js";

function createInMemoryAdminDb() {
  const collections = new Map<string, Record<string, unknown>[]>();
  collections.set("centers", [
    {
      _id: "61546afe46050e003668c1b1",
      id: "salitre",
      index: 0,
      label: "SALITRE",
      color: "#d3edc4",
      address: "Calle Salitre, Málaga",
      phone: "952000000",
      mobile: "600000000",
      closed: false,
      physical: true,
      billRef: "SAL",
      bbvaRef: null,
      rooms: ["1"],
      google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
    },
    {
      _id: "61546afe46050e003668c1b2",
      id: "buenaventura",
      index: 1,
      label: "BUENAVENTURA",
      color: "#fde68a",
      address: "Calle Buenaventura, Málaga",
      phone: "952000001",
      mobile: "600000001",
      closed: false,
      physical: true,
      billRef: "BUE",
      bbvaRef: null,
      rooms: ["1"],
      google: { latitude: "36.7", longitude: "-4.4", placeId: "p2", embedSrc: "e2" },
    },
  ]);
  collections.set("workers", [
    {
      _id: "worker-1",
      id: "WRK-1",
      index: 1,
      label: "Elena",
      fullName: "Elena Ruiz",
      email: "elena@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0,
      isWaitingList: false,
      treatments: [],
      deleted: false,
    },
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
      if (expected && typeof expected === "object" && "$ne" in expected) {
        return doc[key] !== (expected as { $ne: unknown }).$ne;
      }
      if (expected && typeof expected === "object" && "$gt" in expected) {
        return Number(doc[key]) > Number((expected as { $gt: unknown }).$gt);
      }
      if (expected && typeof expected === "object" && "$in" in expected) {
        const list = (expected as { $in: unknown[] }).$in;
        return list.some((candidate) => String(candidate) === String(doc[key]));
      }
      return String(doc[key]) === String(expected);
    });

  const db = {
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
          return { acknowledged: true, insertedId: doc._id ?? "mock-id" };
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
          options?: { upsert?: boolean },
        ) {
          let doc = getDocs(name).find((item) => matchesFilter(item, filter));
          if (!doc) {
            if (!options?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            doc = { ...filter };
            getDocs(name).push(doc);
          }
          if (update.$set) Object.assign(doc, update.$set);
          if (update.$inc) {
            for (const [k, delta] of Object.entries(update.$inc)) {
              doc[k] = Number(doc[k] ?? 0) + delta;
            }
          }
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async deleteOne(filter: Record<string, unknown> = {}) {
          const docs = getDocs(name);
          const idx = docs.findIndex((doc) => matchesFilter(doc, filter));
          if (idx === -1) return { deletedCount: 0 };
          docs.splice(idx, 1);
          return { deletedCount: 1 };
        },
        async deleteMany(filter: Record<string, unknown> = {}) {
          const docs = getDocs(name);
          const remaining = docs.filter((doc) => !matchesFilter(doc, filter));
          const deletedCount = docs.length - remaining.length;
          collections.set(name, remaining);
          return { deletedCount };
        },
      };
    },
  } as unknown as Db;

  return { db };
}

function createAdminCaller(
  db: Db,
  overrides: Partial<
    Pick<
      TrpcContext,
      | "desktopSession"
      | "desktopSessionTokens"
      | "mailer"
      | "webmasterEmail"
      | "isProduction"
      | "authSecret"
    >
  > = {},
) {
  return adminRouter.createCaller({
    headers: new Headers(),
    session: null,
    desktopSession: overrides.desktopSession ?? null,
    desktopSessionTokens: overrides.desktopSessionTokens,
    mailer: overrides.mailer,
    webmasterEmail: overrides.webmasterEmail,
    isProduction: overrides.isProduction ?? false,
    authSecret: overrides.authSecret ?? "test-admin-secret-32-characters!!",
    db,
    requestId: "admin-test-request",
    logger: getPinoLogger({ prettier: false }),
  });
}

describe("adminRouter (/trpc-admin)", () => {
  it("exposes health over HTTP and lists only admin accounts", async () => {
    const { db } = createInMemoryAdminDb();
    const app = createApp({ db, authSecret: "test-admin-secret-32-characters!!" });
    const httpRes = await app.request("http://localhost:4000/trpc-admin/health");
    expect(httpRes.status).toBe(200);
    await expect(httpRes.json()).resolves.toEqual({
      result: { data: { ok: true, service: "in-and-out-admin" } },
    });

    const caller = createAdminCaller(db);
    const accounts = await caller.auth.accounts();
    expect(accounts.length).toBeGreaterThan(0);
    expect(accounts.every((account) => account.kind === "admin")).toBe(true);
    expect(accounts.some((account) => account.id === "maxi")).toBe(true);
    expect(accounts.some((account) => account.id === "salitre")).toBe(false);
    expect(accounts.some((account) => account.id === "worker-1")).toBe(false);
  });

  it("rejects non-admin accounts on requestOtp and verifyOtp", async () => {
    const { db } = createInMemoryAdminDb();
    const caller = createAdminCaller(db);

    await expect(caller.auth.requestOtp({ userId: "salitre" })).rejects.toThrow(
      /Admin account required/,
    );
    await expect(caller.auth.requestOtp({ userId: "worker-1" })).rejects.toThrow(
      /Admin account required/,
    );
    await expect(caller.auth.verifyOtp({ userId: "salitre", code: "123456" })).rejects.toThrow(
      /Admin account required/,
    );
  });

  it("completes OTP login, resolves auth.me, and revokes session on logout", async () => {
    const { db } = createInMemoryAdminDb();
    const secret = "test-admin-secret-32-characters!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };

    const anonCaller = createAdminCaller(db, {
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
    });

    await expect(anonCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });

    const reqRes = await anonCaller.auth.requestOtp({ userId: "maxi" });
    expect(reqRes).toEqual({ sent: true, userId: "maxi" });
    expect(sentCode).toMatch(/^\d{6}$/);

    const verifyRes = await anonCaller.auth.verifyOtp({ userId: "maxi", code: sentCode });
    expect(verifyRes.user.id).toBe("maxi");
    expect(verifyRes.user.kind).toBe("admin");

    const sessionPayload = tokenService.verifyToken(verifyRes.token);
    expect(sessionPayload).not.toBeNull();

    const authedCaller = createAdminCaller(db, {
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
      desktopSession: sessionPayload,
    });

    const me = await authedCaller.auth.me();
    expect(me.authenticated).toBe(true);
    expect(me.user?.id).toBe("maxi");

    await expect(authedCaller.auth.logout()).resolves.toEqual({ loggedOut: true });
    await expect(authedCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });
  });

  it("manages center closures (list, multi-center create, delete) for authenticated admins", async () => {
    const { db } = createInMemoryAdminDb();
    const secret = "test-admin-secret-32-characters!!";
    const tokenService = createDesktopSessionTokenService(secret);
    const anonCaller = createAdminCaller(db, { authSecret: secret });

    await expect(
      anonCaller.closures.list({ year: 2026, scope: "centers" }),
    ).rejects.toThrow();

    // Seed a worker holiday that must be excluded when scope="centers"
    await db.collection<Record<string, unknown> & { _id: string }>("closures").insertOne({
      _id: "worker-holiday-1",
      type: "holiday",
      description: "Elena",
      status: "accepted",
      workerIndex: 1,
      from: Date.UTC(2026, 4, 4, 0, 0, 0),
      to: Date.UTC(2026, 4, 8, 21, 59, 59),
      created: 1700000000000,
    });

    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };
    const loginCaller = createAdminCaller(db, {
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
    });
    await loginCaller.auth.requestOtp({ userId: "maxi" });
    const verifyRes = await loginCaller.auth.verifyOtp({ userId: "maxi", code: sentCode });
    const sessionPayload = tokenService.verifyToken(verifyRes.token);

    const authedCaller = createAdminCaller(db, {
      authSecret: secret,
      desktopSessionTokens: tokenService,
      desktopSession: sessionPayload,
    });

    const created = await authedCaller.closures.createCenter({
      type: "bankHoliday",
      description: "Día de Andalucía",
      centerIndexes: [0, 1],
      fromDate: "2026-02-28",
      toDate: "2026-02-28",
    });

    expect(created).toHaveLength(2);
    expect(created.map((item) => item.centerLabel)).toEqual(["SALITRE", "BUENAVENTURA"]);
    expect(created[0]?.fromDate).toBe("2026-02-28");
    expect(created[0]?.toDate).toBe("2026-02-28");
    expect(created[0]?.daysCount).toBe(1);

    const listed = await authedCaller.closures.list({ year: 2026, scope: "centers" });
    expect(listed.centers).toHaveLength(2);
    expect(listed.items).toHaveLength(2);
    expect(listed.items.every((item) => item.type === "bankHoliday")).toBe(true);

    const filtered = await authedCaller.closures.list({
      year: 2026,
      scope: "centers",
      centerIndex: 1,
    });
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]?.centerLabel).toBe("BUENAVENTURA");

    const deleted = await authedCaller.closures.delete({ id: created[0]!.id });
    expect(deleted).toEqual({ id: created[0]!.id, deleted: true });

    const afterDelete = await authedCaller.closures.list({ year: 2026, scope: "centers" });
    expect(afterDelete.items).toHaveLength(1);

    await expect(authedCaller.closures.delete({ id: "non-existent" })).rejects.toThrow(
      /no encontrado/i,
    );
  });

  it("manages workers (list, create, update, soft-delete clearing email) for authenticated admins", async () => {
    const { db } = createInMemoryAdminDb();
    const secret = "test-admin-secret-32-characters!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };
    const loginCaller = createAdminCaller(db, {
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
    });
    await loginCaller.auth.requestOtp({ userId: "maxi" });
    const verifyRes = await loginCaller.auth.verifyOtp({ userId: "maxi", code: sentCode });
    const sessionPayload = tokenService.verifyToken(verifyRes.token);

    const authedCaller = createAdminCaller(db, {
      authSecret: secret,
      desktopSessionTokens: tokenService,
      desktopSession: sessionPayload,
    });

    const initial = await authedCaller.workers.list({});
    expect(initial.workers).toHaveLength(1);
    expect(initial.workers[0]?.label).toBe("Elena");

    const created = await authedCaller.workers.create({
      fullName: "Laura Gómez",
      label: "Laura",
      email: "laura@inandoutbelleza.es",
      photo: "/uploads/workers/laura.png",
      breakTimeDuration: 0.5,
      autoAcceptHours: true,
      isWaitingList: false,
      treatments: [{ id: "TRT-1", duration: 45 }],
    });
    expect(created.index).toBe(2);
    expect(created.id).toBe("2");
    expect(created.treatments).toEqual([{ id: "TRT-1", duration: 45 }]);

    const updated = await authedCaller.workers.update({
      id: created.id,
      fullName: "Laura Gómez Ruiz",
      label: "Laura G.",
      email: "laura@inandoutbelleza.es",
      photo: "/uploads/workers/laura.png",
      breakTimeDuration: 0.75,
      autoAcceptHours: false,
      isWaitingList: false,
      treatments: [{ id: "TRT-1", duration: 60 }],
    });
    expect(updated.fullName).toBe("Laura Gómez Ruiz");
    expect(updated.breakTimeDuration).toBe(0.75);
    expect(updated.treatments[0]?.duration).toBe(60);

    const deleted = await authedCaller.workers.delete({ id: created.id });
    expect(deleted).toEqual({ id: created.id, deleted: true });

    const activeOnly = await authedCaller.workers.list({});
    expect(activeOnly.workers).toHaveLength(1);

    const withDeleted = await authedCaller.workers.list({ includeDeleted: true });
    expect(withDeleted.workers).toHaveLength(2);
    const deletedDoc = withDeleted.workers.find((w) => w.id === created.id);
    expect(deletedDoc?.deleted).toBe(true);
    expect(deletedDoc?.email).toBe("");
  });
});
