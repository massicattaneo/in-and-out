import { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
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
  return {
    collection(name: string) {
      if (name === "centers") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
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
              ],
            }),
          }),
        };
      }
      if (name === "calendars") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [],
              limit: () => ({ next: async () => null }),
            }),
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
              ],
            }),
          }),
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
    ]);
    for (const account of accounts) {
      expect(account.permissions).toEqual({ pages: [], centers: [] });
    }
    expect(accounts[0]).toMatchObject({
      id: "salitre",
      name: "Salitre",
      adminLevel: 0,
      otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[3]).toMatchObject({
      id: "maxi",
      name: "Maxi",
      adminLevel: 2,
      otp: ["massi.cattaneo.it@gmail.com"],
    });
    expect(accounts[5]).toMatchObject({
      id: "641f447ae6e56816dae57001",
      name: "Elena Ruiz",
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

    // Valid OTP returns bearer token + user
    const verified = await anonCaller.auth.verifyOtp({ userId: "salitre", code: validOtp });
    expect(verified.user.id).toBe("salitre");
    expect(verified.user.permissions).toEqual({ pages: [], centers: [] });
    expect(verified.token).toBeTruthy();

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

    // Authenticated desktop caller can access centers and workers
    const verifiedPayload = tokenService.verifyToken(verified.token);
    expect(verifiedPayload).not.toBeNull();
    const staffCaller = createDesktopCaller(db, {
      desktopSession: verifiedPayload,
      desktopSessionTokens: tokenService,
    });

    const me = await staffCaller.auth.me();
    expect(me.authenticated).toBe(true);
    expect(me.user?.id).toBe("salitre");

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
    expect(workers).toHaveLength(1);
    expect(workers[0]?.fullName).toBe("Elena Ruiz");
  });

  it("mounts desktopRouter separately at /trpc-desktop and verifies Bearer tokens", async () => {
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

    const bearer = tokenService.signToken("maxi");
    const desktopCentersAuthRes = await app.request("/trpc-desktop/centers.list", {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    expect(desktopCentersAuthRes.status).toBe(200);
    const body = (await desktopCentersAuthRes.json()) as {
      result: { data: Array<{ id: string }> };
    };
    expect(body.result.data.map((c) => c.id)).toEqual(["salitre", "buenaventura"]);
  });
});
