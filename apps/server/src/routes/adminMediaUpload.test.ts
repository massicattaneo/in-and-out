import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer } from "../auth/mailer.js";
import { requestDesktopOtp, verifyDesktopOtp } from "../repositories/desktopAuth.js";

function createInMemoryMediaDb() {
  const collections = new Map<string, Record<string, unknown>[]>();
  const getDocs = (name: string) => {
    const existing = collections.get(name);
    if (existing) return existing;
    const created: Record<string, unknown>[] = [];
    collections.set(name, created);
    return created;
  };

  const matchesFilter = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean =>
    Object.entries(filter).every(([key, expected]) => {
      if (expected && typeof expected === "object" && "$gt" in expected) {
        return Number(doc[key]) > Number((expected as { $gt: unknown }).$gt);
      }
      return String(doc[key]) === String(expected);
    });

  return {
    collection(name: string) {
      return {
        async createIndex() {
          return "mock_index";
        },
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

describe("POST /api/admin/media/upload", () => {
  it("enforces admin auth, validates folder & MIME type, persists asset, and serves via mediaProxy", async () => {
    const db = createInMemoryMediaDb();
    const secret = "test-admin-media-secret-32-chars!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };

    const reqOtp = await requestDesktopOtp(db, "maxi", {
      mailer,
      isProduction: false,
      otpSecret: secret,
    });
    expect(reqOtp.isOk()).toBe(true);

    const verified = await verifyDesktopOtp(
      db,
      { userId: "maxi", code: sentCode },
      { tokenService, otpSecret: secret },
    );
    expect(verified.isOk()).toBe(true);
    const adminToken = verified.isOk() ? verified.value.token : "";

    const app = createApp({ db, authSecret: secret, desktopSessionTokens: tokenService });

    // 1. Unauthenticated -> 401
    const unauthRes = await app.request("http://localhost:4000/api/admin/media/upload", {
      method: "POST",
    });
    expect(unauthRes.status).toBe(401);

    // 2. Invalid folder -> 400
    const badFolderForm = new FormData();
    badFolderForm.append("folder", "../secrets");
    badFolderForm.append(
      "file",
      new File([new Uint8Array([137, 80, 78, 71])], "test.png", { type: "image/png" }),
    );
    const badFolderRes = await app.request("http://localhost:4000/api/admin/media/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: badFolderForm,
    });
    expect(badFolderRes.status).toBe(400);

    // 3. Invalid MIME -> 400
    const badMimeForm = new FormData();
    badMimeForm.append("folder", "treatments");
    badMimeForm.append(
      "file",
      new File([new Uint8Array([1, 2, 3])], "doc.pdf", { type: "application/pdf" }),
    );
    const badMimeRes = await app.request("http://localhost:4000/api/admin/media/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: badMimeForm,
    });
    expect(badMimeRes.status).toBe(400);

    // 4. Valid WebP upload -> 201 and served by mediaProxy
    const bytes = new Uint8Array([82, 73, 70, 70, 12, 0, 0, 0]);
    const okForm = new FormData();
    okForm.append("folder", "treatments");
    okForm.append("file", new File([bytes], "facial.webp", { type: "image/webp" }));
    const okRes = await app.request("http://localhost:4000/api/admin/media/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: okForm,
    });
    expect(okRes.status).toBe(201);
    const body = (await okRes.json()) as { path: string; folder: string; contentType: string };
    expect(body.folder).toBe("treatments");
    expect(body.contentType).toBe("image/webp");
    expect(body.path).toMatch(/^\/uploads\/treatments\/.+\.webp$/);

    const served = await app.request(`http://localhost:4000${body.path}`);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/webp");
    const servedBytes = new Uint8Array(await served.arrayBuffer());
    expect(Array.from(servedBytes)).toEqual(Array.from(bytes));
  });
});
