import { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { getMadridDateParts, madridLocalToUtcMs } from "../repositories/booking.js";
import { resolveDesktopAllowedCenters } from "../repositories/desktopAuth.js";
import { fetchDesktopTodayBookings } from "../repositories/desktopClients.js";
import { desktopRouter } from "./desktopRouter.js";
import type { TrpcContext } from "./trpc.js";

function createDesktopCaller(
  db: Db | null = null,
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
  return desktopRouter.createCaller({
    headers: new Headers(),
    session: null,
    desktopSession: overrides.desktopSession ?? null,
    desktopSessionTokens: overrides.desktopSessionTokens,
    mailer: overrides.mailer,
    webmasterEmail: overrides.webmasterEmail,
    isProduction: overrides.isProduction ?? false,
    authSecret: overrides.authSecret ?? "test-desktop-secret",
    db,
    requestId: "desktop-test-request",
    logger: getPinoLogger({ prettier: false }),
  });
}

function createDesktopFakeDb(): Db {
  const otpChallenges = new Map<string, Record<string, unknown>>();
  const desktopSessions = new Map<string, Record<string, unknown>>();
  const activeClients: Array<Record<string, unknown> & { _id: string; name: string }> = [
    {
      _id: "cli-2",
      name: "Lucía",
      surname: "gómez",
      tel: "600111222",
      email: "lucia@example.com",
      user: "salitre",
      notes: "Prefiere cita por la tarde",
      notifications: { bookReminder: "email", promotions: "email" },
      created: Date.UTC(2025, 4, 10),
      lastVisited: Date.UTC(2026, 2, 1),
      lastVisitedCenterIndex: 0,
      lastActionOnline: Date.UTC(2026, 3, 2),
    },
    {
      _id: "cli-1",
      name: "Aaron",
      surname: "",
      tel: "625380633",
      email: "aaron@example.com",
      user: "online",
      notifications: { bookReminder: "email", promotions: "none" },
      created: Date.UTC(2025, 1, 5),
    },
  ];
  return {
    collection(name: string) {
      if (name === "centers") {
        const centerDocs = [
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
            rooms: ["Cera", "Cabina 1"],
            google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
          },
          {
            _id: "640f8baea6ec0f3ec1f7132e",
            id: "buenaventura",
            index: 1,
            label: "Buenaventura",
            color: "#ffe1f0",
            address: "C. Buenaventura, 5",
            phone: "951 000 001",
            mobile: "633 000 001",
            closed: false,
            physical: true,
            billRef: "15",
            bbvaRef: null,
            rooms: ["Manicura"],
            google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
          },
        ];
        return {
          find: () => ({
            toArray: async () => centerDocs,
            sort: () => ({
              toArray: async () => centerDocs,
            }),
          }),
        };
      }
      if (name === "calendars") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "cal-1",
                  from: Date.UTC(2026, 0, 1),
                  to: Date.UTC(2027, 0, 1),
                  weeks: [
                    {
                      created: Date.UTC(2026, 0, 1),
                      days: [0, 1, 2, 3, 4, 5, 6].map(() => [
                        { centerIndex: 0, workerIndex: 0, from: 9, to: 20, created: 1 },
                        { centerIndex: 1, workerIndex: 1, from: 9, to: 20, created: 1 },
                      ]),
                    },
                  ],
                  exceptions: [],
                },
              ],
              limit: () => ({ next: async () => null }),
            }),
          }),
        };
      }
      if (name === "treatments") {
        return {
          find: () => ({
            toArray: async () => [{ id: "TRT-101", title: "Lpg Corporal", equipments: ["EQUI-2"] }],
          }),
        };
      }
      if (name === "processes") {
        return {
          find: () => ({
            toArray: async () => [{ processId: 3, treatments: ["TRT-101"] }],
          }),
        };
      }
      if (name === "users") {
        const matchesFilter = (
          doc: Record<string, unknown>,
          filter: Record<string, unknown>,
        ): boolean => {
          const andClauses = filter.$and;
          if (!Array.isArray(andClauses)) return true;
          return andClauses.every((clause) => {
            const orList = (clause as { $or?: Array<Record<string, RegExp>> }).$or ?? [];
            return orList.some((cond) => {
              const entry = Object.entries(cond)[0];
              if (!entry) return false;
              const [field, rx] = entry;
              const val = doc[field];
              return typeof val === "string" && rx.test(val);
            });
          });
        };
        return {
          findOne: async (filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown }) => {
            const ids = filter.$or
              ? filter.$or.map((entry) => String(entry._id))
              : filter._id
                ? [String(filter._id)]
                : [];
            return activeClients.find((c) => ids.includes(c._id)) ?? null;
          },
          updateOne: async (
            filter: { $or?: Array<{ _id?: unknown }>; _id?: unknown },
            update: { $set?: Record<string, unknown> },
          ) => {
            const ids = filter.$or
              ? filter.$or.map((entry) => String(entry._id))
              : filter._id
                ? [String(filter._id)]
                : [];
            const index = activeClients.findIndex((c) => ids.includes(c._id));
            if (index === -1) return { matchedCount: 0, modifiedCount: 0 };
            activeClients[index] = {
              ...activeClients[index]!,
              ...(update.$set ?? {}),
            };
            return { matchedCount: 1, modifiedCount: 1 };
          },
          countDocuments: async (filter: Record<string, unknown>) =>
            activeClients.filter((c) => matchesFilter(c, filter)).length,
          find: (filter: Record<string, unknown>) => {
            if ("$or" in filter) {
              return { toArray: async () => activeClients };
            }
            const matched = activeClients.filter((c) => matchesFilter(c, filter));
            const makeCursor = (list: typeof activeClients, skipN = 0, limitN = list.length) => ({
              sort: () =>
                makeCursor(
                  [...list].sort((a, b) => a.name.localeCompare(b.name, "es")),
                  skipN,
                  limitN,
                ),
              skip: (n: number) => makeCursor(list, n, limitN),
              limit: (n: number) => makeCursor(list, skipN, n),
              toArray: async () => list.slice(skipN, skipN + limitN),
            });
            return makeCursor(matched);
          },
        };
      }
      if (name === "bookings") {
        const todayStr = getMadridDateParts(Date.now()).dateStr;
        const futureStart = madridLocalToUtcMs(todayStr, 22);
        const futureEnd = madridLocalToUtcMs(todayStr, 23);
        return {
          find: () => ({
            toArray: async () => [
              {
                _id: "book-1",
                workerId: "w-1",
                summary: "",
                start: futureStart,
                end: futureEnd,
                label: "",
                processId: 98,
                clientId: "cli-2",
                treatments: ["TRT-101"],
                email: "lucia@example.com",
                blockedWith: "",
              },
              {
                _id: "book-2",
                workerId: "w-2",
                summary: "",
                start: futureStart,
                end: futureEnd,
                label: "",
                processId: 98,
                clientId: "cli-1",
                treatments: ["TRT-101"],
                email: "aaron@example.com",
                blockedWith: "",
              },
              {
                _id: "book-ignored",
                workerId: "w-1",
                summary: "Bloqueo",
                start: futureStart,
                end: futureEnd,
                label: "Bloqueo",
                processId: 99,
                clientId: "",
                treatments: [],
                email: "",
                blockedWith: "",
              },
            ],
          }),
        };
      }
      if (name === "closures") {
        return {
          find: () => ({
            toArray: async () => [],
          }),
        };
      }
      if (name === "workers") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "641f447ae6e56816dae57001",
                  id: "w-1",
                  index: 0,
                  label: "Elena",
                  fullName: "Elena Ruiz",
                  email: "elena@inandoutbelleza.es",
                  photo: "",
                  breakTimeDuration: 30,
                  isWaitingList: false,
                  autoAcceptHours: true,
                  totalHolidays: 22,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
                {
                  _id: "641f447ae6e56816dae57002",
                  id: "w-2",
                  index: 1,
                  label: "Sofia",
                  fullName: "Sofia Perez",
                  email: "sofia@inandoutbelleza.es",
                  photo: "",
                  breakTimeDuration: 30,
                  isWaitingList: false,
                  autoAcceptHours: true,
                  totalHolidays: 22,
                  treatments: [{ id: "TRT-101", duration: 60 }],
                },
              ],
            }),
          }),
        };
      }
      if (name === "desktop_sessions") {
        return {
          findOne: async (filter: { sid?: string }) =>
            filter.sid ? (desktopSessions.get(filter.sid) ?? null) : null,
          insertOne: async (doc: Record<string, unknown>) => {
            const sid = typeof doc.sid === "string" ? doc.sid : "";
            if (sid) desktopSessions.set(sid, doc);
            return { insertedId: sid };
          },
          updateOne: async (
            filter: { sid?: string },
            update: { $set?: Record<string, unknown> },
          ) => {
            const sid = filter.sid;
            const existing = sid ? desktopSessions.get(sid) : undefined;
            if (!sid || !existing) return { matchedCount: 0, modifiedCount: 0 };
            desktopSessions.set(sid, { ...existing, ...(update.$set ?? {}) });
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      }
      if (name === "desktop_otp_challenges") {
        return {
          findOne: async (filter: { userId?: string }) =>
            filter.userId ? (otpChallenges.get(filter.userId) ?? null) : null,
          updateOne: async (
            filter: { userId: string },
            update: { $set?: Record<string, unknown> },
            opts?: { upsert?: boolean },
          ) => {
            const existing = otpChallenges.get(filter.userId);
            if (!existing && !opts?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            otpChallenges.set(filter.userId, {
              ...(existing ?? {}),
              ...(update.$set ?? {}),
            });
            return { matchedCount: existing ? 1 : 0, modifiedCount: existing ? 1 : 0 };
          },
          deleteOne: async (filter: { userId: string }) => {
            const deleted = otpChallenges.delete(filter.userId);
            return { deletedCount: deleted ? 1 : 0 };
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("desktopRouter", () => {
  it("reports health when database is connected and fails when unavailable", async () => {
    const noDbCaller = createDesktopCaller();
    await expect(noDbCaller.health()).rejects.toThrow("Database connection unavailable");

    const caller = createDesktopCaller(createDesktopFakeDb());
    await expect(caller.health()).resolves.toEqual({
      ok: true,
      service: "in-and-out-desktop",
    });
  });

  it("lists legacy serverInfo admin accounts plus active workers with empty permissions", async () => {
    const caller = createDesktopCaller(createDesktopFakeDb());
    const accounts = await caller.auth.accounts();

    expect(accounts.map((a) => a.id)).toEqual([
      "salitre",
      "buenaventura",
      "portanueva",
      "maxi",
      "carmen",
      "641f447ae6e56816dae57001",
      "641f447ae6e56816dae57002",
    ]);
    for (const account of accounts) {
      expect(account.permissions).toEqual({ pages: [], centers: [] });
    }
    expect(accounts[0]).toMatchObject({
      id: "salitre",
      name: "Salitre",
      kind: "center",
      subject: "center:salitre",
      adminLevel: 0,
      otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[3]).toMatchObject({
      id: "maxi",
      name: "Maxi",
      kind: "admin",
      subject: "admin:maxi",
      adminLevel: 2,
      otp: ["massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[5]).toMatchObject({
      id: "641f447ae6e56816dae57001",
      name: "Elena Ruiz",
      kind: "worker",
      subject: "worker:641f447ae6e56816dae57001",
      adminLevel: 1,
      otp: ["elena@inandoutbelleza.es"],
    });
  });

  it("blocks unauthenticated desktop routes and authenticates via single-use OTP flow", async () => {
    const db = createDesktopFakeDb();
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };
    const tokenService = createDesktopSessionTokenService("desktop-test-secret");

    const anonCaller = createDesktopCaller(db, {
      mailer,
      desktopSessionTokens: tokenService,
      authSecret: "desktop-test-secret",
      isProduction: false,
    });

    await expect(anonCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });
    await expect(anonCaller.centers.list()).rejects.toThrow("Desktop authentication required");
    await expect(anonCaller.workers.list()).rejects.toThrow("Desktop authentication required");
    await expect(
      anonCaller.clients.update({
        id: "cli-2",
        name: "Lucía",
        surname: "Gómez",
        tel: "600111222",
        email: "lucia@example.com",
        notes: "",
        wantsNewsletter: false,
      }),
    ).rejects.toThrow("Desktop authentication required");

    // Request OTP in dev mode -> routes to webmasterEmail
    const requested = await anonCaller.auth.requestOtp({ userId: "salitre" });
    expect(requested).toEqual({ sent: true, userId: "salitre" });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("massi.cattaneo.it@gmail.com");

    const otpMatch = sentEmails[0]?.text.match(/\b(\d{6})\b/);
    expect(otpMatch?.[1]).toBeTruthy();
    const validOtp = otpMatch![1]!;

    // Wrong OTP fails
    await expect(anonCaller.auth.verifyOtp({ userId: "salitre", code: "000000" })).rejects.toThrow(
      "Invalid or expired OTP code",
    );

    // Valid OTP returns bearer token + user with unique actor subject & sid
    const verified = await anonCaller.auth.verifyOtp({ userId: "salitre", code: validOtp });
    expect(verified.user.id).toBe("salitre");
    expect(verified.user.kind).toBe("center");
    expect(verified.user.subject).toBe("center:salitre");
    expect(verified.user.permissions).toEqual({ pages: [], centers: [] });
    expect(verified.token).toBeTruthy();

    const verifiedPayload = tokenService.verifyToken(verified.token);
    expect(verifiedPayload).toMatchObject({
      userId: "salitre",
      kind: "center",
      adminLevel: 0,
      subject: "center:salitre",
    });
    expect(verifiedPayload?.sid).toBeTruthy();

    // OTP cannot be reused
    await expect(anonCaller.auth.verifyOtp({ userId: "salitre", code: validOtp })).rejects.toThrow(
      "Invalid or expired OTP code",
    );

    // Production mode routes OTP to adminUser.otp
    const prodCaller = createDesktopCaller(db, {
      mailer,
      desktopSessionTokens: tokenService,
      authSecret: "desktop-test-secret",
      isProduction: true,
    });
    await prodCaller.auth.requestOtp({ userId: "641f447ae6e56816dae57001" });
    expect(sentEmails[1]?.to).toBe("elena@inandoutbelleza.es");

    // Authenticated desktop caller can access centers, workers, clients, and revoke on logout
    const staffCaller = createDesktopCaller(db, {
      desktopSession: verifiedPayload,
      desktopSessionTokens: tokenService,
    });

    const me = await staffCaller.auth.me();
    expect(me.authenticated).toBe(true);
    expect(me.user?.id).toBe("salitre");
    expect(me.user?.subject).toBe("center:salitre");

    const centers = await staffCaller.centers.list();
    expect(centers).toHaveLength(2);
    expect(centers[0]).toMatchObject({
      id: "salitre",
      label: "Salitre",
      billRef: "14",
      bbvaRef: "14",
      rooms: ["Cera", "Cabina 1"],
    });

    const workers = await staffCaller.workers.list();
    expect(workers).toHaveLength(2);
    expect(workers[0]?.fullName).toBe("Elena Ruiz");

    const page1 = await staffCaller.clients.list({ offset: 0, limit: 1 });
    expect(page1).toEqual({
      items: [expect.objectContaining({ id: "cli-1", name: "Aaron" })],
      total: 2,
      nextOffset: 1,
    });

    const page2 = await staffCaller.clients.list({ offset: 1, limit: 1 });
    expect(page2).toEqual({
      items: [expect.objectContaining({ id: "cli-2", name: "Lucía" })],
      total: 2,
      nextOffset: null,
    });

    const searched = await staffCaller.clients.list({ search: "lucia" });
    expect(searched.total).toBe(1);
    expect(searched.items[0]?.id).toBe("cli-2");
    expect(searched.nextOffset).toBeNull();

    const detail = await staffCaller.clients.byId({ id: "cli-2" });
    expect(detail).toMatchObject({
      id: "cli-2",
      name: "Lucía",
      surname: "gómez",
      tel: "600111222",
      email: "lucia@example.com",
      user: "salitre",
      notes: "Prefiere cita por la tarde",
      wantsNewsletter: true,
      inactive: false,
      lastVisitedCenterLabel: "Salitre",
    });
    await expect(staffCaller.clients.byId({ id: "nonexistent" })).rejects.toThrow(
      "Cliente no encontrado",
    );

    const updatedClient = await staffCaller.clients.update({
      id: "cli-2",
      name: "Lucía María",
      surname: "Gómez Pérez",
      tel: "600999888",
      email: "LUCIA.NUEVO@EXAMPLE.COM",
      notes: "Prefiere cita por la mañana",
      wantsNewsletter: false,
    });
    expect(updatedClient).toMatchObject({
      id: "cli-2",
      name: "Lucía María",
      surname: "Gómez Pérez",
      tel: "600999888",
      email: "lucia.nuevo@example.com",
      notes: "Prefiere cita por la mañana",
      wantsNewsletter: false,
      lastVisitedCenterLabel: "Salitre",
    });

    const reloadedClient = await staffCaller.clients.byId({ id: "cli-2" });
    expect(reloadedClient).toEqual(updatedClient);

    await expect(
      staffCaller.clients.update({
        id: "nonexistent",
        name: "Test",
        surname: "",
        tel: "",
        email: "",
        notes: "",
        wantsNewsletter: false,
      }),
    ).rejects.toThrow("Cliente no encontrado");

    await expect(
      staffCaller.clients.update({
        id: "cli-2",
        name: "   ",
        surname: "",
        tel: "",
        email: "",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow();

    await expect(
      staffCaller.clients.update({
        id: "cli-2",
        name: "Lucía",
        surname: "",
        tel: "",
        email: "not-an-email",
        notes: "",
        wantsNewsletter: true,
      }),
    ).rejects.toThrow();

    const todayStr = getMadridDateParts(Date.now()).dateStr;
    const salitreToday = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
      allowedCenters: resolveDesktopAllowedCenters(verified.user),
    });
    expect(salitreToday.centers.map((c) => c.id)).toEqual(["salitre"]);
    expect(salitreToday.bookings).toEqual([
      expect.objectContaining({
        id: "book-1",
        processId: 3,
        workerLabel: "Elena",
        centerId: "salitre",
        centerColor: "#cdfaff",
        clientId: "cli-2",
        clientName: "Lucía María",
        clientSurname: "Gómez Pérez",
        clientTel: "600999888",
        description: "Lpg Corporal",
        timeLabel: "22:00",
        endTimeLabel: "23:00",
      }),
    ]);

    const adminToday = await fetchDesktopTodayBookings(db, {
      nowMs: madridLocalToUtcMs(todayStr, 9),
    });
    expect(adminToday.centers.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
    expect(adminToday.bookings.map((b) => b.centerId)).toEqual(["salitre", "buenaventura"]);

    // Logout revokes the session token server-side
    await expect(staffCaller.auth.logout()).resolves.toEqual({ loggedOut: true });
    await expect(staffCaller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
    });
    await expect(staffCaller.centers.list()).rejects.toThrow("Desktop session expired or revoked");
  });

  it("mounts desktopRouter separately at /trpc-desktop and verifies stateful Bearer tokens", async () => {
    const db = createDesktopFakeDb();
    const tokenService = createDesktopSessionTokenService("http-desktop-secret");
    const app = createApp({
      db,
      authSecret: "http-desktop-secret",
      desktopSessionTokens: tokenService,
    });

    const desktopHealthRes = await app.request("/trpc-desktop/health");
    expect(desktopHealthRes.status).toBe(200);
    await expect(desktopHealthRes.json()).resolves.toEqual({
      result: {
        data: { ok: true, service: "in-and-out-desktop" },
      },
    });

    const customerHealthRes = await app.request("/trpc/health");
    expect(customerHealthRes.status).toBe(404);

    const desktopCentersAnonRes = await app.request("/trpc-desktop/centers.list");
    expect(desktopCentersAnonRes.status).toBe(401);

    // Forged/unpersisted token without desktop_sessions row is rejected
    const unpersistedBearer = tokenService.signToken({ userId: "maxi", adminLevel: 2 });
    const rejectedRes = await app.request("/trpc-desktop/centers.list", {
      headers: { Authorization: `Bearer ${unpersistedBearer}` },
    });
    expect(rejectedRes.status).toBe(401);

    // Persisted session token works
    const signed = tokenService.signSession({ userId: "maxi", adminLevel: 2 });
    await db.collection("desktop_sessions").insertOne({
      sid: signed.payload.sid,
      userId: signed.payload.userId,
      kind: signed.payload.kind,
      subject: signed.payload.subject,
      adminLevel: signed.payload.adminLevel,
      createdAtMs: signed.payload.iat,
      expiresAtMs: signed.payload.exp,
      revokedAtMs: null,
    });

    const desktopCentersAuthRes = await app.request("/trpc-desktop/centers.list", {
      headers: { Authorization: `Bearer ${signed.token}` },
    });
    expect(desktopCentersAuthRes.status).toBe(200);
    const body = (await desktopCentersAuthRes.json()) as {
      result: { data: Array<{ id: string }> };
    };
    expect(body.result.data.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
  });
});
