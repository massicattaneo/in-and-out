import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  executeClientMerge,
  findDuplicateClients,
  previewClientMerge,
  searchMergeClients,
} from "./adminClientMerge.js";
import {
  mergeClientDocuments,
  mergeMultipleClientDocuments,
  normalizeDuplicateEmailKey,
  normalizeFullNameKey,
  normalizePhoneKey,
} from "./adminClientMergeFields.js";

type Doc = Record<string, unknown>;

function valueEquals(a: unknown, b: unknown): boolean {
  if (a instanceof ObjectId && b instanceof ObjectId) return a.equals(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function matchesCondition(docValue: unknown, cond: unknown): boolean {
  if (cond instanceof RegExp) return typeof docValue === "string" && cond.test(docValue);
  if (cond && typeof cond === "object" && !(cond instanceof ObjectId) && !(cond instanceof Date) && !Array.isArray(cond)) {
    const obj = cond as Record<string, unknown>;
    if ("$ne" in obj) return !valueEquals(docValue, obj.$ne);
    if ("$nin" in obj && Array.isArray(obj.$nin)) {
      return !obj.$nin.some((candidate) => valueEquals(docValue, candidate));
    }
    if ("$gt" in obj) {
      const a = docValue instanceof Date ? docValue.getTime() : Number(docValue);
      const b = obj.$gt instanceof Date ? obj.$gt.getTime() : Number(obj.$gt);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    if ("$in" in obj && Array.isArray(obj.$in)) {
      return obj.$in.some((candidate) => valueEquals(docValue, candidate));
    }
  }
  return valueEquals(docValue, cond);
}

function matchesFilter(doc: Doc, filter: Doc): boolean {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub as Doc))) return false;
      continue;
    }
    if (key === "$and" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesFilter(doc, sub as Doc))) return false;
      continue;
    }
    if (!matchesCondition(doc[key], cond)) return false;
  }
  return true;
}

interface FakeMergeCollections {
  users: Doc[];
  bookings: Doc[];
  cash: Doc[];
  bonus: Doc[];
  orders: Doc[];
  communications: Doc[];
  reviews: Doc[];
  user: Doc[];
  session: Doc[];
  account: Doc[];
}

function createFakeMergeDb(initial: Partial<FakeMergeCollections>): {
  db: Db;
  data: FakeMergeCollections;
} {
  const data: FakeMergeCollections = {
    users: initial.users ? initial.users.map((d) => ({ ...d })) : [],
    bookings: initial.bookings ? initial.bookings.map((d) => ({ ...d })) : [],
    cash: initial.cash ? initial.cash.map((d) => ({ ...d })) : [],
    bonus: initial.bonus ? initial.bonus.map((d) => ({ ...d })) : [],
    orders: initial.orders ? initial.orders.map((d) => ({ ...d })) : [],
    communications: initial.communications ? initial.communications.map((d) => ({ ...d })) : [],
    reviews: initial.reviews ? initial.reviews.map((d) => ({ ...d })) : [],
    user: initial.user ? initial.user.map((d) => ({ ...d })) : [],
    session: initial.session ? initial.session.map((d) => ({ ...d })) : [],
    account: initial.account ? initial.account.map((d) => ({ ...d })) : [],
  };

  const db = {
    collection: (name: keyof FakeMergeCollections) => {
      const list = data[name] ?? [];
      return {
        findOne: async (filter: Doc) => list.find((doc) => matchesFilter(doc, filter)) ?? null,
        countDocuments: async (filter: Doc = {}) =>
          list.filter((doc) => matchesFilter(doc, filter)).length,
        find: (filter: Doc = {}) => {
          let rows = list.filter((doc) => matchesFilter(doc, filter));
          const cursor = {
            sort: () => cursor,
            limit: (n: number) => {
              rows = rows.slice(0, n);
              return cursor;
            },
            toArray: async () => rows.map((r) => ({ ...r })),
          };
          return cursor;
        },
        updateOne: async (filter: Doc, update: { $set?: Doc; $unset?: Doc }) => {
          const target = list.find((doc) => matchesFilter(doc, filter));
          if (!target) return { matchedCount: 0, modifiedCount: 0 };
          if (update.$set) Object.assign(target, update.$set);
          if (update.$unset) {
            for (const key of Object.keys(update.$unset)) delete target[key];
          }
          return { matchedCount: 1, modifiedCount: 1 };
        },
        updateMany: async (filter: Doc, update: { $set?: Doc; $unset?: Doc }) => {
          let modifiedCount = 0;
          for (const doc of list) {
            if (!matchesFilter(doc, filter)) continue;
            if (update.$set) Object.assign(doc, update.$set);
            if (update.$unset) {
              for (const key of Object.keys(update.$unset)) delete doc[key];
            }
            modifiedCount += 1;
          }
          return { matchedCount: modifiedCount, modifiedCount };
        },
        deleteOne: async (filter: Doc) => {
          const idx = list.findIndex((doc) => matchesFilter(doc, filter));
          if (idx < 0) return { deletedCount: 0 };
          list.splice(idx, 1);
          return { deletedCount: 1 };
        },
        deleteMany: async (filter: Doc) => {
          const before = list.length;
          const kept = list.filter((doc) => !matchesFilter(doc, filter));
          list.length = 0;
          list.push(...kept);
          return { deletedCount: before - list.length };
        },
      };
    },
  } as unknown as Db;

  return { db, data };
}

describe("adminClientMergeFields", () => {
  it("merges multiple duplicate documents keeping primary priority, ordering notes, and computing min/max timestamps", () => {
    const dupOldId = new ObjectId();
    const dupNewId = new ObjectId();
    const maintainId = new ObjectId();

    const merged = mergeMultipleClientDocuments(
      [
        {
          _id: dupOldId,
          name: "Laura",
          surname: "Antiguo",
          email: "old1@example.com",
          tel: "600000001",
          notes: "Nota muy antigua",
          notifications: { email: false, sms: true, whatsapp: undefined },
          created: 1_400_000_000_000,
          lastVisited: 1_650_000_000_000,
          active: false,
        },
        {
          _id: dupNewId,
          name: "Laura",
          surname: "García",
          email: "old2@example.com",
          tel: "600111222",
          notes: "Nota reciente",
          created: 1_500_000_000_000,
          lastVisited: 1_720_000_000_000,
          active: true,
          stats: { totalVisits: 99 },
        },
      ],
      {
        _id: maintainId,
        name: "Laura María",
        surname: "",
        email: "laura@example.com ",
        tel: "",
        notes: "Nota principal",
        notifications: { email: true, sms: undefined },
        created: 1_600_000_000_000,
        lastVisited: 1_700_000_000_000,
        active: false,
        privacy: false,
      },
    );

    expect(merged._id).toBeUndefined();
    expect(merged.deleted).toBeUndefined();
    expect(merged.stats).toBeUndefined();
    expect(merged.name).toBe("Laura María");
    expect(merged.surname).toBe("García");
    expect(merged.email).toBe("laura@example.com");
    expect(merged.tel).toBe("600111222");
    expect(merged.notes).toBe("Nota principal\nNota reciente\nNota muy antigua");
    expect(merged.notifications).toEqual({ email: true, sms: true });
    expect(merged.created).toBe(1_400_000_000_000);
    expect(merged.lastVisited).toBe(1_720_000_000_000);
    expect(merged.active).toBe(true);
    expect(merged.privacy).toBe(false);
    expect(merged.mergedFromIds).toEqual([dupOldId.toHexString(), dupNewId.toHexString()]);
  });

  it("deduplicates identical notes, ignores placeholder emails/phones/names, and prefers real email over '-'", () => {
    const merged = mergeClientDocuments(
      { _id: "dup-1", notes: "Alergia látex", _email: "Backup@Test.ES" },
      { _id: "main-1", notes: "  Alergia látex  ", email: "-" },
    );
    expect(merged.notes).toBe("Alergia látex");
    expect(merged.email).toBe("backup@test.es");

    expect(normalizeDuplicateEmailKey("-")).toBe("");
    expect(normalizeDuplicateEmailKey("....")).toBe("");
    expect(normalizeDuplicateEmailKey("no@no.com")).toBe("");
    expect(normalizeDuplicateEmailKey("Valid@Example.ES")).toBe("valid@example.es");

    expect(normalizePhoneKey("+34 612-345-678")).toBe("612345678");
    expect(normalizePhoneKey("000000000")).toBe("");
    expect(normalizePhoneKey("600000000")).toBe("");
    expect(normalizePhoneKey("666666666")).toBe("");
    expect(normalizePhoneKey("123456789")).toBe("");

    expect(normalizeFullNameKey("María", "Pérez")).toBe("maria perez");
    expect(normalizeFullNameKey("Manolo", "-")).toBe("");
  });
});

describe("adminClientMerge repository (N -> 1 & active online sessions)", () => {
  const nowMs = Date.UTC(2026, 11, 29, 10, 0, 0);
  const futureExp = new Date(nowMs + 7 * 24 * 60 * 60 * 1000);
  const pastExp = new Date(nowMs - 60 * 60 * 1000);

  it("merges 3 duplicate clients into 1, transfers all collections, and keeps ONLY the most recently used active online session", async () => {
    const mainId = new ObjectId();
    const dup1Id = new ObjectId();
    const dup2Id = new ObjectId();
    const otherId = new ObjectId();

    const authUserMain = new ObjectId();
    const authUserDup1 = new ObjectId();
    const sessionOlderMain = new ObjectId();
    const sessionNewestDup1 = new ObjectId();
    const sessionSecondDup1 = new ObjectId();
    const sessionExpired = new ObjectId();
    const otherUserSession = new ObjectId();

    const { db, data } = createFakeMergeDb({
      users: [
        { _id: mainId, name: "Sofía", surname: "Ruiz", email: "sofia.main@example.es", tel: "600100200", notes: "VIP", active: true },
        { _id: dup1Id, name: "Sofia", surname: "Ruiz", email: "sofia.dup1@example.es", tel: "", notes: "Nota 1", active: true },
        { _id: dup2Id, name: "Sofía", surname: "", email: "sofia.dup2@example.es", tel: "", notes: "Nota 2", active: false },
        { _id: otherId, name: "Tercera", surname: "Cliente", email: "third@example.es" },
      ],
      bookings: [
        { _id: new ObjectId(), clientId: dup1Id, email: "sofia.dup1@example.es" },
        { _id: new ObjectId(), clientId: dup2Id.toHexString(), email: "" },
        { _id: new ObjectId(), clientId: otherId, email: "third@example.es" },
      ],
      cash: [
        { _id: new ObjectId(), clientId: dup1Id },
        { _id: new ObjectId(), clientId: dup2Id },
        { _id: new ObjectId(), clientId: otherId },
      ],
      bonus: [{ _id: new ObjectId(), clientId: dup1Id }],
      orders: [{ _id: new ObjectId(), userId: dup2Id.toHexString() }],
      communications: [{ _id: new ObjectId(), clientId: dup1Id }],
      reviews: [{ _id: new ObjectId(), userId: dup2Id.toHexString() }],
      user: [
        { _id: authUserMain, legacyUserId: mainId.toHexString(), email: "sofia.main@example.es", updatedAt: new Date(nowMs - 5000) },
        { _id: authUserDup1, legacyUserId: dup1Id.toHexString(), email: "sofia.dup1@example.es", updatedAt: new Date(nowMs - 1000) },
      ],
      session: [
        // Main had an active session used 2 hours ago
        { _id: sessionOlderMain, userId: authUserMain, updatedAt: new Date(nowMs - 2 * 3600_000), expiresAt: futureExp },
        // Dup1 has the MOST RECENTLY USED active session (5 minutes ago) -> MUST BE KEPT!
        { _id: sessionNewestDup1, userId: authUserDup1, updatedAt: new Date(nowMs - 5 * 60_000), expiresAt: futureExp },
        // Dup1 also had a second older active session (1 hour ago) -> MUST BE REVOKED
        { _id: sessionSecondDup1, userId: authUserDup1, updatedAt: new Date(nowMs - 3600_000), expiresAt: futureExp },
        // Expired session -> ignored as active, cleaned up for absorbed user
        { _id: sessionExpired, userId: authUserMain, updatedAt: new Date(nowMs - 10 * 3600_000), expiresAt: pastExp },
        // Unrelated customer session -> MUST REMAIN UNTOUCHED
        { _id: otherUserSession, userId: otherId, updatedAt: new Date(nowMs - 1000), expiresAt: futureExp },
      ],
      account: [
        { _id: new ObjectId(), userId: authUserMain, providerId: "google" },
        { _id: new ObjectId(), userId: authUserMain, providerId: "credential" },
        { _id: new ObjectId(), userId: authUserDup1, providerId: "credential" },
      ],
    });

    // Preview detects 3 active sessions -> keeps 1, revokes 2, and emits clear warning
    const preview = await previewClientMerge(
      db,
      { maintainId: mainId.toHexString(), mergeIds: [dup1Id.toHexString(), dup2Id.toHexString()] },
      { nowMs },
    );
    expect(preview.merges).toHaveLength(2);
    expect(preview.impact).toEqual({
      bookings: 2,
      cash: 2,
      bonus: 1,
      orders: 1,
      communications: 1,
      reviews: 1,
      authUsers: 1,
      activeSessionsKept: 1,
      activeSessionsRevoked: 2,
      totalRecords: 9,
    });
    expect(preview.warnings.some((w) => w.includes("3 sesiones online activas"))).toBe(true);

    // Execute N -> 1 merge
    const recomputeStats = vi.fn(async () => {});
    const result = await executeClientMerge(
      db,
      { maintainId: mainId.toHexString(), mergeIds: [dup1Id.toHexString(), dup2Id.toHexString()] },
      { nowMs, recomputeStats },
    );

    expect(result.maintainedId).toBe(mainId.toHexString());
    expect(result.mergedIds).toEqual([dup1Id.toHexString(), dup2Id.toHexString()]);
    expect(result.transferred.activeSessionsKept).toBe(1);
    expect(result.transferred.activeSessionsRevoked).toBe(2);
    expect(result.statsRecomputed).toBe(true);
    expect(recomputeStats).toHaveBeenCalledWith(db, mainId.toHexString(), nowMs);

    // Only the MOST RECENTLY USED session (sessionNewestDup1) + unrelated customer session remain!
    const remainingSessionIds = data.session.map((s) => (s._id as ObjectId).toHexString());
    expect(remainingSessionIds).toEqual([
      sessionNewestDup1.toHexString(),
      otherUserSession.toHexString(),
    ]);

    // Winning Better Auth user (owner of newest session) is now linked to mainId, duplicate auth user removed
    expect(data.user).toHaveLength(1);
    expect((data.user[0]!._id as ObjectId).equals(authUserDup1)).toBe(true);
    expect(data.user[0]!.legacyUserId).toBe(mainId.toHexString());

    // Google OAuth account transferred from absorbed authUserMain to winning authUserDup1; duplicate credential deduped
    expect(data.account).toHaveLength(2);
    expect(data.account.every((a) => (a.userId as ObjectId).equals(authUserDup1))).toBe(true);
    expect(data.account.map((a) => a.providerId).sort()).toEqual(["credential", "google"]);

    // Both duplicates soft-deleted with mergedInto = mainId
    const dup1 = data.users.find((u) => (u._id as ObjectId).equals(dup1Id))!;
    const dup2 = data.users.find((u) => (u._id as ObjectId).equals(dup2Id))!;
    expect(dup1.deleted).toBe(true);
    expect(dup1.mergedInto).toBe(mainId.toHexString());
    expect(dup2.deleted).toBe(true);
    expect(dup2.mergedInto).toBe(mainId.toHexString());

    // Re-merging any absorbed duplicate fails cleanly
    await expect(
      executeClientMerge(db, { maintainId: mainId.toHexString(), mergeIds: [dup1Id.toHexString()] }, { nowMs }),
    ).rejects.toThrow(/eliminado o fusionado/);
  });

  it("prioritizes the client with the most recently used active online session first in duplicate groups", async () => {
    const olderVisitButOnlineId = new ObjectId();
    const newerVisitOfflineId = new ObjectId();
    const thirdDupId = new ObjectId();
    const authUserOnline = new ObjectId();

    const { db } = createFakeMergeDb({
      users: [
        { _id: newerVisitOfflineId, name: "Elena", surname: "Díaz", email: "elena@test.es", lastVisited: 500 },
        { _id: olderVisitButOnlineId, name: "Elena", surname: "Diaz", email: "ELENA@test.es", lastVisited: 100 },
        { _id: thirdDupId, name: "Elena", surname: "Díaz", email: "elena@test.es", lastVisited: 200 },
      ],
      user: [{ _id: authUserOnline, legacyUserId: olderVisitButOnlineId.toHexString(), email: "elena@test.es" }],
      session: [
        { _id: new ObjectId(), userId: authUserOnline, updatedAt: new Date(nowMs - 60_000), expiresAt: futureExp },
      ],
    });

    const dupes = await findDuplicateClients(db, { mode: "all", maxGroups: 40, nowMs });
    expect(dupes.mode).toBe("all");
    expect(dupes.totalGroups).toBe(1);
    // Client with active online session is promoted to index 0 (suggested Principal)!
    expect(dupes.groups[0]?.clients.map((c) => c.id)).toEqual([
      olderVisitButOnlineId.toHexString(),
      newerVisitOfflineId.toHexString(),
      thirdDupId.toHexString(),
    ]);
    expect(dupes.groups[0]?.clients[0]?.activeOnlineSessionsCount).toBe(1);

    const found = await searchMergeClients(db, "elena diaz", 20, nowMs);
    expect(found).toHaveLength(3);
  });

  it("never groups distinct clients that share placeholder emails ('-'), placeholder phones ('600000000'), or placeholder surnames", async () => {
    const { db } = createFakeMergeDb({
      users: [
        { _id: new ObjectId(), name: "Manolo", surname: "Sánchez", email: "-", tel: "-" },
        { _id: new ObjectId(), name: "Pepe", surname: "Muñoz", email: "-", tel: "-" },
        { _id: new ObjectId(), name: "Luis", surname: "Sánchez", email: "....", tel: "600000000" },
        { _id: new ObjectId(), name: "Josefa", surname: "Sánchez", email: "no@no.com", tel: "600000000" },
        { _id: new ObjectId(), name: "Ana", surname: "-", email: "", tel: "666666666" },
        { _id: new ObjectId(), name: "Ana", surname: "-", email: "", tel: "666666666" },
      ],
    });

    const dupes = await findDuplicateClients(db, { mode: "all", maxGroups: 40, nowMs });
    expect(dupes.totalGroups).toBe(0);
    expect(dupes.groups).toEqual([]);
  });

  it("supports email_only mode matching strictly active email => email and excluding deleted, _email, and isSmartInactive clients", async () => {
    const activeEmail1 = new ObjectId();
    const activeEmail2 = new ObjectId();
    const deletedWithUnderscore = new ObjectId();
    const stringDeleted = new ObjectId();
    const smartInactiveGhost = new ObjectId();
    const samePhoneOnly1 = new ObjectId();
    const samePhoneOnly2 = new ObjectId();

    const { db } = createFakeMergeDb({
      users: [
        { _id: activeEmail1, name: "Marta", surname: "Sol", email: "marta@test.es", tel: "611111111" },
        { _id: activeEmail2, name: "Marta S", surname: "Sol", email: "MARTA@test.es", tel: "622222222" },
        { _id: deletedWithUnderscore, name: "Marta Old", surname: "Sol", email: "marta@test.es", _email: "marta@test.es" },
        { _id: stringDeleted, name: "Marta Legacy", surname: "Sol", email: "marta@test.es", deleted: "true" },
        { _id: smartInactiveGhost, name: "", surname: "", email: "marta@test.es", isSmartInactive: true },
        { _id: samePhoneOnly1, name: "Lucía", surname: "Vega", email: "lucia1@test.es", tel: "655999888" },
        { _id: samePhoneOnly2, name: "Lucía", surname: "Vega", email: "lucia2@test.es", tel: "655999888" },
      ],
    });

    const emailOnly = await findDuplicateClients(db, { mode: "email_only", nowMs });
    expect(emailOnly.mode).toBe("email_only");
    expect(emailOnly.totalGroups).toBe(1);
    expect(emailOnly.groups[0]).toMatchObject({ reason: "email", matchKey: "marta@test.es" });
    // Excludes deletedWithUnderscore (_email), stringDeleted (deleted: "true"), and smartInactiveGhost (isSmartInactive: true)
    expect(emailOnly.groups[0]?.clients.map((c) => c.id).sort()).toEqual(
      [activeEmail1.toHexString(), activeEmail2.toHexString()].sort(),
    );

    // Search also excludes isSmartInactive ghosts
    const searched = await searchMergeClients(db, "marta@test.es", 20, nowMs);
    expect(searched.map((c) => c.id)).not.toContain(smartInactiveGhost.toHexString());

    // Meanwhile 'all' mode also detects the same-phone pair Lucía Vega
    const allMode = await findDuplicateClients(db, { mode: "all", nowMs });
    expect(allMode.totalGroups).toBe(2);
  });

  it("rejects self-merge, missing clients, and deleted clients", async () => {
    const id1 = new ObjectId();
    const deletedId = new ObjectId();
    const { db } = createFakeMergeDb({
      users: [
        { _id: id1, name: "Active" },
        { _id: deletedId, name: "Gone", deleted: true },
      ],
    });

    await expect(
      previewClientMerge(db, { maintainId: id1.toHexString(), mergeIds: [id1.toHexString()] }),
    ).rejects.toThrow(/duplicados/);

    await expect(
      previewClientMerge(db, { maintainId: deletedId.toHexString(), mergeIds: [id1.toHexString()] }),
    ).rejects.toThrow(/eliminado/);

    await expect(
      previewClientMerge(db, { maintainId: id1.toHexString(), mergeIds: [new ObjectId().toHexString()] }),
    ).rejects.toThrow(/no encontrado/);
  });
});
