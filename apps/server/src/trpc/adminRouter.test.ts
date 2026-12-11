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
      return doc[key] === expected;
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
});
