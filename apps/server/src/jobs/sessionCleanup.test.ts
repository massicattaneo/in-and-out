import { ObjectId, type Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { updateAdminWorker } from "../repositories/adminWorkers.js";
import {
  listDesktopAdminUsers,
  listDesktopSessions,
  revokeDesktopSessionsBulk,
  type DesktopSessionDoc,
} from "../repositories/desktopAuth.js";
import { cleanExpiredSessions } from "./sessionCleanup.js";

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub as Record<string, unknown>))) return false;
      continue;
    }
    const val = doc[key];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const ops = cond as { $lt?: number | Date; $gte?: number | Date; $ne?: unknown };
      if (ops.$ne !== undefined && val === ops.$ne) return false;
      if (ops.$lt !== undefined) {
        const v = val instanceof Date ? val.getTime() : typeof val === "number" ? val : NaN;
        const c = ops.$lt instanceof Date ? ops.$lt.getTime() : ops.$lt;
        if (!Number.isFinite(v) || !(v < c)) return false;
      }
      if (ops.$gte !== undefined) {
        const v = val instanceof Date ? val.getTime() : typeof val === "number" ? val : NaN;
        const c = ops.$gte instanceof Date ? ops.$gte.getTime() : ops.$gte;
        if (!Number.isFinite(v) || !(v >= c)) return false;
      }
    } else if (val !== cond) {
      return false;
    }
  }
  return true;
}

function createMockDb(seed: Record<string, Array<Record<string, unknown>>>) {
  const store: Record<string, Array<Record<string, unknown>>> = {};
  for (const [name, rows] of Object.entries(seed)) {
    store[name] = rows.map((r) => ({ ...r }));
  }

  const getRows = (name: string) => {
    if (!store[name]) store[name] = [];
    return store[name]!;
  };

  return {
    db: {
      collection(name: string) {
        return {
          async countDocuments(filter: Record<string, unknown> = {}) {
            return getRows(name).filter((r) => matchesFilter(r, filter)).length;
          },
          async deleteMany(filter: Record<string, unknown> = {}) {
            const rows = getRows(name);
            const before = rows.length;
            store[name] = rows.filter((r) => !matchesFilter(r, filter));
            return { deletedCount: before - store[name]!.length };
          },
          async findOne(filter: Record<string, unknown> = {}) {
            const found = getRows(name).find((r) => matchesFilter(r, filter));
            return found ? { ...found } : null;
          },
          async updateOne(
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) {
            const found = getRows(name).find((r) => matchesFilter(r, filter));
            if (!found) return { matchedCount: 0, modifiedCount: 0 };
            if (update.$set) Object.assign(found, update.$set);
            return { matchedCount: 1, modifiedCount: 1 };
          },
          async updateMany(
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) {
            let modifiedCount = 0;
            for (const row of getRows(name)) {
              if (matchesFilter(row, filter)) {
                if (update.$set) Object.assign(row, update.$set);
                modifiedCount += 1;
              }
            }
            return { modifiedCount };
          },
          find(filter: Record<string, unknown> = {}) {
            let matched = getRows(name).filter((r) => matchesFilter(r, filter));
            return {
              sort() {
                matched = [...matched].sort(
                  (a, b) => Number(b.createdAtMs ?? 0) - Number(a.createdAtMs ?? 0),
                );
                return this;
              },
              limit(n: number) {
                matched = matched.slice(0, n);
                return this;
              },
              toArray: async () => matched.map((r) => ({ ...r })),
            };
          },
        };
      },
    } as unknown as Db,
    store,
  };
}

describe("cleanExpiredSessions", () => {
  const NOW = Date.UTC(2026, 6, 15, 3, 0, 0);
  const DAY = 24 * 60 * 60 * 1000;

  it("purges expired/revoked sessions older than 1 year and expired OTPs > 24h while keeping recent/active ones", async () => {
    const oldMs = NOW - 400 * DAY;
    const recentMs = NOW - 10 * DAY;
    const futureMs = NOW + 30 * DAY;

    const { db, store } = createMockDb({
      desktop_sessions: [
        { sid: "old-exp", expiresAtMs: oldMs, revokedAtMs: null },
        { sid: "old-rev", expiresAtMs: futureMs, revokedAtMs: oldMs },
        { sid: "recent-exp", expiresAtMs: recentMs, revokedAtMs: null },
        { sid: "active", expiresAtMs: futureMs, revokedAtMs: null },
      ],
      desktop_otp_challenges: [
        { userId: "a", expiresAtMs: NOW - 2 * DAY },
        { userId: "b", expiresAtMs: NOW - 60_000 },
      ],
      session: [
        { token: "old", expiresAt: new Date(oldMs) },
        { token: "active", expiresAt: new Date(futureMs) },
      ],
      verification: [
        { id: "old", expiresAt: new Date(NOW - 3 * DAY) },
        { id: "fresh", expiresAt: new Date(NOW + 60_000) },
      ],
      sessions: [
        { _id: "legacy-old", expires: new Date(oldMs) },
        { _id: "legacy-recent", expires: new Date(recentMs) },
      ],
    });

    const dry = await cleanExpiredSessions({ db, nowMs: NOW, dryRun: true });
    expect(dry.totalDeleted).toBe(6);
    expect(store.desktop_sessions).toHaveLength(4);

    const res = await cleanExpiredSessions({ db, nowMs: NOW });
    expect(res.desktopSessionsDeleted).toBe(2);
    expect(res.desktopOtpDeleted).toBe(1);
    expect(res.authSessionsDeleted).toBe(1);
    expect(res.authVerificationsDeleted).toBe(1);
    expect(res.legacySessionsDeleted).toBe(1);
    expect(res.totalDeleted).toBe(6);

    expect(store.desktop_sessions?.map((s) => s.sid)).toEqual(["recent-exp", "active"]);
    expect(store.desktop_otp_challenges?.map((o) => o.userId)).toEqual(["b"]);
    expect(store.session?.map((s) => s.token)).toEqual(["active"]);
    expect(store.sessions?.map((s) => s._id)).toEqual(["legacy-recent"]);
  });
});

describe("listDesktopSessions & revokeDesktopSessionsBulk", () => {
  const NOW = Date.UTC(2026, 6, 15, 12, 0, 0);
  const HOUR = 60 * 60 * 1000;

  it("lists active/all sessions with counts, marks current session, and bulk-revokes excluding current", async () => {
    const sessions: DesktopSessionDoc[] = [
      {
        sid: "sid-admin-me",
        userId: "maxi",
        kind: "admin",
        subject: "admin:maxi",
        adminLevel: 2,
        createdAtMs: NOW - 2 * HOUR,
        expiresAtMs: NOW + 24 * HOUR,
        revokedAtMs: null,
        lastSeenAtMs: NOW - 60_000,
        ip: "83.10.20.30",
        userAgent: "Mozilla/5.0 Chrome/120.0",
      },
      {
        sid: "sid-center-1",
        userId: "salitre",
        kind: "center",
        subject: "center:salitre",
        adminLevel: 0,
        createdAtMs: NOW - 3 * HOUR,
        expiresAtMs: NOW + 24 * HOUR,
        revokedAtMs: null,
        lastSeenAtMs: NOW - 5 * 60_000,
      },
      {
        sid: "sid-worker-1",
        userId: "w-123",
        kind: "worker",
        subject: "worker:w-123",
        adminLevel: 1,
        createdAtMs: NOW - 4 * HOUR,
        expiresAtMs: NOW + 24 * HOUR,
        revokedAtMs: null,
      },
      {
        sid: "sid-revoked",
        userId: "carmen",
        kind: "admin",
        subject: "admin:carmen",
        adminLevel: 2,
        createdAtMs: NOW - 10 * HOUR,
        expiresAtMs: NOW + 24 * HOUR,
        revokedAtMs: NOW - HOUR,
      },
    ];

    const { db } = createMockDb({
      desktop_sessions: sessions as unknown as Array<Record<string, unknown>>,
      workers: [],
    });

    const activeList = await listDesktopSessions(db, {
      currentSid: "sid-admin-me",
      status: "active",
      nowMs: NOW,
    });

    expect(activeList.counts).toEqual({
      activeTotal: 3,
      activeAdmin: 1,
      activeCenter: 1,
      activeWorker: 1,
    });
    expect(activeList.sessions).toHaveLength(3);
    expect(activeList.sessions[0]?.sid).toBe("sid-admin-me");
    expect(activeList.sessions[0]?.isCurrent).toBe(true);
    expect(activeList.sessions[0]?.userName).toBe("Maxi");
    expect(activeList.sessions[1]?.userName).toBe("Salitre");

    const revokedCount = await revokeDesktopSessionsBulk(db, {
      exceptSid: "sid-admin-me",
      nowMs: NOW,
    });
    expect(revokedCount).toBe(2);

    const afterBulk = await listDesktopSessions(db, {
      currentSid: "sid-admin-me",
      status: "active",
      nowMs: NOW,
    });
    expect(afterBulk.counts.activeTotal).toBe(1);
    expect(afterBulk.sessions.map((s) => s.sid)).toEqual(["sid-admin-me"]);
  });

  it("blocks worker login and revokes all active sessions when accessBlocked is enabled", async () => {
    const workerOid = new ObjectId().toHexString();
    const { db, store } = createMockDb({
      workers: [
        {
          _id: workerOid,
          id: "7",
          index: 7,
          label: "Lucía",
          fullName: "Lucía Pérez",
          email: "lucia@inandoutbelleza.es",
          photo: "",
          breakTimeDuration: 0.5,
          isWaitingList: false,
          autoAcceptHours: false,
          accessBlocked: false,
          deleted: false,
          treatments: [],
        },
      ],
      desktop_sessions: [
        {
          sid: "sid-lucia-1",
          userId: workerOid,
          kind: "worker",
          subject: `worker:${workerOid}`,
          adminLevel: 1,
          createdAtMs: Date.now() - HOUR,
          expiresAtMs: Date.now() + 24 * HOUR,
          revokedAtMs: null,
        },
      ],
    });

    // Before blocking: Lucía is selectable in login accounts
    const beforeAccounts = await listDesktopAdminUsers(db);
    expect(beforeAccounts.some((a) => a.id === workerOid)).toBe(true);

    // Block access via updateAdminWorker
    const updated = await updateAdminWorker(db, {
      id: "7",
      fullName: "Lucía Pérez",
      label: "Lucía",
      email: "lucia@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0.5,
      autoAcceptHours: false,
      accessBlocked: true,
      isWaitingList: false,
      treatments: [],
    });
    expect(updated.isOk()).toBe(true);
    if (updated.isOk()) {
      expect(updated.value.accessBlocked).toBe(true);
    }

    // Active session was revoked immediately
    expect(store.desktop_sessions?.[0]?.revokedAtMs).not.toBeNull();

    // After blocking: Lucía is excluded from login accounts (cannot request/verify OTP or keep session)
    const afterAccounts = await listDesktopAdminUsers(db);
    expect(afterAccounts.some((a) => a.id === workerOid)).toBe(false);
  });
});
