import { getAdminMadridParts, getMadridDateStartEndMs, getPinoLogger } from "@in-and-out/domain";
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
      if (expected && typeof expected === "object" && ("$gte" in expected || "$lte" in expected)) {
        const num = Number(doc[key]);
        if ("$gte" in expected && num < Number((expected as { $gte: unknown }).$gte)) return false;
        if ("$lte" in expected && num > Number((expected as { $lte: unknown }).$lte)) return false;
        return true;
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
        async updateMany(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> },
        ) {
          let modifiedCount = 0;
          for (const doc of getDocs(name)) {
            if (!matchesFilter(doc, filter)) continue;
            if (update.$set) Object.assign(doc, update.$set);
            modifiedCount += 1;
          }
          return { matchedCount: modifiedCount, modifiedCount };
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

    await expect(anonCaller.closures.list({ year: 2026, scope: "centers" })).rejects.toThrow();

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
    const sentEmails: Array<{ to: string; text: string; html: string }> = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        sentEmails.push({ to: payload.to, text: payload.text, html: payload.html });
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
      mailer,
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

  it("manages workers (list, create, update, soft-delete blocking access while keeping email) for authenticated admins", async () => {
    const { db } = createInMemoryAdminDb();
    const secret = "test-admin-secret-32-characters!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const sentEmails: Array<{ to: string; text: string; html: string }> = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        sentEmails.push({ to: payload.to, text: payload.text, html: payload.html });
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
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
      desktopSession: sessionPayload,
    });

    const initial = await authedCaller.workers.list({});
    expect(initial.workers).toHaveLength(1);
    expect(initial.workers[0]?.label).toBe("Elena");

    await db.collection("calendars").insertOne({
      _id: "cal-old-overridden",
      from: Date.UTC(2025, 0, 1),
      to: Date.UTC(2028, 11, 31),
      weeks: [
        {
          created: 1,
          days: [
            [
              { centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 },
              { centerIndex: 0, workerIndex: 2, from: 10, to: 18, created: 1 },
            ],
            [],
            [],
            [],
            [],
            [],
            [],
          ],
        },
      ],
      exceptions: [],
    } as never);
    await db.collection("calendars").insertOne({
      _id: "cal-active",
      from: Date.UTC(2026, 0, 1),
      to: Date.UTC(2027, 11, 31),
      weeks: [
        {
          created: 1,
          days: [
            [{ centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 }],
            [],
            [],
            [],
            [],
            [],
            [],
          ],
        },
      ],
      exceptions: [{ centerIndex: 0, workerIndex: 2, timestamp: Date.now(), from: 9.5, to: 17.5 }],
    } as never);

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
    const afterCreate = await authedCaller.workers.list({});
    expect(afterCreate.workers.find((w) => w.index === 1)?.hasCalendarShifts).toBe(true);
    expect(afterCreate.workers.find((w) => w.id === created.id)?.hasCalendarShifts).toBe(false);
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

    const guideRes = await authedCaller.workers.sendAppGuide({
      workerIds: [created.id],
      appUrl: "https://www.inandoutbelleza.es/worker/",
      subject: "Guía de uso · App de Empleadas",
      bodyText: "Hola {nombre},\n\n1. Cómo entrar\n2. Cómo marcar tus horas trabajadas",
    });
    expect(guideRes.sentCount).toBe(1);
    expect(guideRes.failedCount).toBe(0);
    expect(sentEmails.at(-1)?.to).toBe("laura@inandoutbelleza.es");
    expect(sentEmails.at(-1)?.text).toContain("Hola Laura G.");
    expect(sentEmails.at(-1)?.html).toContain("https://www.inandoutbelleza.es/worker/");

    await db.collection("worktime").insertOne({
      _id: "wt-del-1",
      workerIndex: created.index,
      centerIndex: 0,
      from: Date.UTC(2026, 4, 10, 8, 0),
      to: Date.UTC(2026, 4, 10, 16, 0),
      status: "pending",
    } as never);
    await db.collection("worktime").insertOne({
      _id: "wt-del-2",
      workerIndex: created.index,
      centerIndex: 0,
      from: Date.UTC(2026, 4, 11, 8, 0),
      to: Date.UTC(2026, 4, 11, 16, 0),
      status: "pending",
    } as never);
    await db.collection("worktime").insertOne({
      _id: "wt-keep-1",
      workerIndex: 1,
      centerIndex: 0,
      from: Date.UTC(2026, 4, 11, 8, 0),
      to: Date.UTC(2026, 4, 11, 16, 0),
      status: "pending",
    } as never);

    const todayStr = getAdminMadridParts(Date.now()).dateStr;
    const { startMs: todayStartMs, endMs: todayEndMs } = getMadridDateStartEndMs(todayStr);
    const dayMs = 24 * 60 * 60 * 1000;
    await db.collection("closures").insertOne({
      _id: "baja-open-worker-2",
      type: "exception",
      description: "BAJA Laura",
      status: "accepted",
      workerIndex: created.index,
      from: todayStartMs - 10 * dayMs,
      to: todayEndMs + 300 * dayMs,
      created: 1700000000000,
    } as never);
    await db.collection("closures").insertOne({
      _id: "baja-future-worker-2",
      type: "exception",
      description: "BAJA Laura futura",
      status: "accepted",
      workerIndex: created.index,
      from: todayEndMs + dayMs,
      to: todayEndMs + 100 * dayMs,
      created: 1700000000001,
    } as never);
    await db.collection("closures").insertOne({
      _id: "baja-past-worker-2",
      type: "exception",
      description: "BAJA Laura pasada",
      status: "accepted",
      workerIndex: created.index,
      from: todayStartMs - 60 * dayMs,
      to: todayStartMs - 50 * dayMs,
      created: 1700000000002,
    } as never);
    await db.collection("closures").insertOne({
      _id: "baja-open-worker-1",
      type: "exception",
      description: "BAJA Elena",
      status: "accepted",
      workerIndex: 1,
      from: todayStartMs - 5 * dayMs,
      to: todayEndMs + 30 * dayMs,
      created: 1700000000003,
    } as never);

    const deleted = await authedCaller.workers.delete({ id: created.id });
    expect(deleted).toEqual({
      id: created.id,
      deleted: true,
      confirmedPendingWorktimes: 2,
      closedOpenBajas: 2,
    });

    const openBajaAfter = await db.collection("closures").findOne({ _id: "baja-open-worker-2" } as never);
    expect(openBajaAfter?.to).toBe(todayEndMs);
    const futureBajaAfter = await db.collection("closures").findOne({ _id: "baja-future-worker-2" } as never);
    expect(futureBajaAfter).toBeNull();
    const pastBajaAfter = await db.collection("closures").findOne({ _id: "baja-past-worker-2" } as never);
    expect(pastBajaAfter?.to).toBe(todayStartMs - 50 * dayMs);
    const otherBajaAfter = await db.collection("closures").findOne({ _id: "baja-open-worker-1" } as never);
    expect(otherBajaAfter?.to).toBe(todayEndMs + 30 * dayMs);

    const deletedWorkerWorktimes = await db
      .collection("worktime")
      .find({ workerIndex: created.index })
      .toArray();
    expect(deletedWorkerWorktimes.every((wt) => wt.status === "worked")).toBe(true);
    const otherWorkerWorktimes = await db.collection("worktime").find({ workerIndex: 1 }).toArray();
    expect(otherWorkerWorktimes[0]?.status).toBe("pending");

    const activeOnly = await authedCaller.workers.list({});
    expect(activeOnly.workers).toHaveLength(1);

    const withDeleted = await authedCaller.workers.list({ includeDeleted: true });
    expect(withDeleted.workers).toHaveLength(2);
    const deletedDoc = withDeleted.workers.find((w) => w.id === created.id);
    expect(deletedDoc?.deleted).toBe(true);
    expect(deletedDoc?.accessBlocked).toBe(true);
    expect(deletedDoc?.email).toBe("laura@inandoutbelleza.es");
  });

  it("manages workerHolidays ledger, legacy import, year init with carryover, absences, and approval email", async () => {
    const { db } = createInMemoryAdminDb();
    // Add legacy totalHolidays on worker 1 to verify idempotent import
    await db
      .collection<{ _id: string; totalHolidays?: number }>("workers")
      .updateOne({ _id: "worker-1" }, { $set: { totalHolidays: 22 } });

    const secret = "test-admin-secret-32-characters!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const sentEmails: Array<{ to: string; subject: string; text: string }> = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        sentEmails.push({ to: payload.to, subject: payload.subject, text: payload.text });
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
      mailer,
      authSecret: secret,
      desktopSessionTokens: tokenService,
      desktopSession: sessionPayload,
    });

    // 1. Summary before import detects legacy candidate
    const beforeImport = await authedCaller.hr.holidaySummary({
      year: 2026,
      asOfDate: "2026-02-01",
    });
    expect(beforeImport.hasLegacyImportCandidates).toBe(true);
    expect(beforeImport.workers[0]?.allocatedDays).toBe(0);

    // 2. Import legacy is idempotent
    const firstImport = await authedCaller.workerHolidays.importLegacy({ year: 2026 });
    expect(firstImport).toEqual({ year: 2026, insertedCount: 1, skippedCount: 0 });
    const secondImport = await authedCaller.workerHolidays.importLegacy({ year: 2026 });
    expect(secondImport).toEqual({ year: 2026, insertedCount: 0, skippedCount: 1 });

    // 3. Create extra entry, update it, list it, and delete a temporary entry
    const createdExtras = await authedCaller.workerHolidays.create({
      workerIndexes: [1],
      year: 2026,
      days: 3,
      category: "carryover",
      description: "Remanente 2025",
      expiresAt: "2026-03-31",
    });
    expect(createdExtras).toHaveLength(1);
    const updatedExtra = await authedCaller.workerHolidays.update({
      id: createdExtras[0]!.id,
      days: 4,
      category: "carryover",
      description: "Remanente 2025 ajustado",
      expiresAt: "2026-03-31",
    });
    expect(updatedExtra.days).toBe(4);

    const tempEntry = await authedCaller.workerHolidays.create({
      workerIndexes: [1],
      year: 2026,
      days: -1,
      category: "adjustment",
      description: "Temp",
      expiresAt: null,
    });
    await authedCaller.workerHolidays.delete({ id: tempEntry[0]!.id });

    const listedEntries = await authedCaller.workerHolidays.list({ year: 2026, workerIndex: 1 });
    expect(listedEntries).toHaveLength(2);

    // 4. Create worker holiday & pending request, approve pending request (triggers email)
    const absence = await authedCaller.closures.createWorkerAbsence({
      type: "holiday",
      workerIndex: 1,
      fromDate: "2026-02-02",
      toDate: "2026-02-03",
      description: "Vacaciones febrero",
    });
    expect(absence.type).toBe("holiday");
    expect(absence.status).toBe("accepted");

    await db.collection<Record<string, unknown> & { _id: string }>("closures").insertOne({
      _id: "pending-holiday-1",
      type: "holiday",
      description: "Elena",
      status: "pending",
      workerIndex: 1,
      from: Date.UTC(2026, 2, 2, 0, 0, 0),
      to: Date.UTC(2026, 2, 3, 21, 59, 59),
      created: 1700000001000,
    });

    const summaryBeforeApprove = await authedCaller.hr.holidaySummary({
      year: 2026,
      asOfDate: "2026-03-10",
    });
    const elenaBefore = summaryBeforeApprove.workers[0]!;
    expect(elenaBefore.allocatedDays).toBe(26);
    expect(elenaBefore.usedDays).toBe(2);
    expect(elenaBefore.pendingDays).toBe(2);
    expect(elenaBefore.availableDays).toBe(22);

    const approved = await authedCaller.closures.updateStatus({
      id: "pending-holiday-1",
      status: "accepted",
    });
    expect(approved.status).toBe("accepted");
    expect(approved.emailSent).toBe(true);
    expect(
      sentEmails.some(
        (m) => m.to === "elena@inandoutbelleza.es" && /Vacaciones aprobadas/i.test(m.subject),
      ),
    ).toBe(true);

    // 5. Initialize next year (2027) copying annual + carryover
    const initRes = await authedCaller.workerHolidays.initializeYear({
      fromYear: 2026,
      toYear: 2027,
      includeCarryover: true,
      carryoverExpiresAt: "2027-03-31",
    });
    expect(initRes.annualInsertedCount).toBe(1);
    expect(initRes.carryoverInsertedCount).toBe(1);

    const summary2027 = await authedCaller.hr.holidaySummary({
      year: 2027,
      asOfDate: "2027-01-10",
    });
    expect(summary2027.workers[0]?.allocatedDays).toBe(44); // 22 annual + 22 remaining from 2026
  });

  it("computes worktimeSummary KPIs, hourBook entries, and generates Libro Firmas PDF over HTTP", async () => {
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

    // Seed worktime: 9h worked on 2026-05-04 (overtime > 8h) and 1 pending on 2026-05-05
    await db.collection<Record<string, unknown> & { _id: string }>("worktime").insertOne({
      _id: "wt-1",
      status: "worked",
      created: Date.UTC(2026, 4, 4, 8, 0, 0),
      from: Date.UTC(2026, 4, 4, 8, 0, 0), // 10:00 Madrid
      to: Date.UTC(2026, 4, 4, 17, 0, 0), // 19:00 Madrid (9h)
      workerIndex: 1,
      centerIndex: 0,
    });
    await db.collection<Record<string, unknown> & { _id: string }>("worktime").insertOne({
      _id: "wt-2",
      status: "pending",
      created: Date.UTC(2026, 4, 5, 8, 0, 0),
      from: Date.UTC(2026, 4, 5, 8, 0, 0),
      to: Date.UTC(2026, 4, 5, 14, 0, 0),
      workerIndex: 1,
      centerIndex: 0,
    });

    // Seed 2 bookings totaling 4.5h -> 50% occupancy over 9h worked
    await db.collection<Record<string, unknown> & { _id: string }>("bookings").insertOne({
      _id: "bk-1",
      workerId: "WRK-1",
      summary: "Facial",
      start: Date.UTC(2026, 4, 4, 9, 0, 0),
      end: Date.UTC(2026, 4, 4, 11, 30, 0), // 2.5h
      duration: 150,
      label: "Ana",
      processId: 1,
      clientId: "cli-1",
      treatments: ["TRT-1"],
      email: "ana@example.com",
      blockedWith: 0,
      reminderSent: "",
      created: Date.UTC(2026, 4, 1),
    });
    await db.collection<Record<string, unknown> & { _id: string }>("bookings").insertOne({
      _id: "bk-2",
      workerId: "WRK-1",
      summary: "Manicura",
      start: Date.UTC(2026, 4, 4, 12, 0, 0),
      end: Date.UTC(2026, 4, 4, 14, 0, 0), // 2.0h
      duration: 120,
      label: "Lucía",
      processId: 1,
      clientId: "cli-2",
      treatments: ["TRT-2"],
      email: "lucia@example.com",
      blockedWith: 0,
      reminderSent: "",
      created: Date.UTC(2026, 4, 1),
    });

    // Seed cash revenue: 450€ at salitre -> 50€/h worked
    await db.collection<Record<string, unknown> & { _id: string }>("cash").insertOne({
      _id: "cash-1",
      amount: 450,
      clientId: "cli-1",
      date: Date.UTC(2026, 4, 4, 11, 30, 0),
      description: "Facial",
      type: "tarjeta",
      user: "salitre",
      cart: ["TRT-1"],
    });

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

    const summary = await authedCaller.hr.worktimeSummary({
      fromDate: "2026-05-01",
      toDate: "2026-05-31",
    });

    expect(summary.kpis.totalWorkedHours).toBe(9);
    // 4.5h booked / (9h worked + 6h pending) = 30%
    expect(summary.kpis.occupancyRate).toBe(30);
    expect(summary.kpis.revenueEur).toBe(450);
    // 450€ / (9h worked + 6h pending) = 30€/h
    expect(summary.kpis.eurPerWorkerHour).toBe(30);
    expect(summary.kpis.overtimeDays).toBe(1);
    expect(summary.kpis.pendingDays).toBe(1);
    expect(summary.kpis.totalAppointments).toBe(2);
    expect(summary.kpis.uniqueClients).toBe(2);

    const elena = summary.workers.find((w) => w.workerIndex === 1)!;
    expect(elena.hours).toBe(9);
    expect(elena.bookedHours).toBe(4.5);
    expect(elena.occupancyRate).toBe(30);
    expect(elena.overtimeDays).toBe(1);
    expect(elena.overtimeHours).toBe(1);
    expect(elena.pendingDays).toBe(1);

    const salitre = summary.centers.find((c) => c.centerIndex === 0)!;
    expect(salitre.revenueEur).toBe(450);
    expect(salitre.eurPerWorkerHour).toBe(30);
    expect(salitre.eurPerOpenHour).toBe(30);

    const hourBook = await authedCaller.hr.hourBook({
      fromDate: "2026-05-01",
      toDate: "2026-05-31",
    });
    expect(hourBook.workers).toHaveLength(1);
    expect(hourBook.workers[0]?.totalHours).toBe(9);
    expect(hourBook.workers[0]?.pendingDays).toBe(1);
    expect(hourBook.workers[0]?.entries).toHaveLength(2);
    expect(hourBook.workers[0]?.entries[0]?.overtime).toBe(true);

    // HTTP PDF route checks
    const app = createApp({ db, authSecret: secret, desktopSessionTokens: tokenService });
    const unauthPdf = await app.request(
      "http://localhost:4000/api/admin/worker-hour-book?from=2026-05-01&to=2026-05-31",
    );
    expect(unauthPdf.status).toBe(401);

    const pdfRes = await app.request(
      "http://localhost:4000/api/admin/worker-hour-book?from=2026-05-01&to=2026-05-31",
      { headers: { Authorization: `Bearer ${verifyRes.token}` } },
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });
});
