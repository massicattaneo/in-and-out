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

describe("POST /api/admin/workers/photo & mediaProxy DB serving", () => {
  it("rejects unauthenticated requests, validates MIME type, uploads PNG, and serves it from MongoDB", async () => {
    const db = createInMemoryMediaDb();
    const secret = "test-admin-photo-secret-32-chars!!";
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
    const unauthRes = await app.request("http://localhost:4000/api/admin/workers/photo", {
      method: "POST",
    });
    expect(unauthRes.status).toBe(401);

    // 2. Unsupported MIME -> 400
    const badForm = new FormData();
    badForm.append(
      "file",
      new File([new Uint8Array([1, 2, 3])], "doc.pdf", { type: "application/pdf" }),
    );
    const badRes = await app.request("http://localhost:4000/api/admin/workers/photo", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: badForm,
    });
    expect(badRes.status).toBe(400);

    // 3. Valid PNG upload -> 201 and served back via /uploads/workers/*
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const okForm = new FormData();
    okForm.append("file", new File([pngBytes], "avatar.png", { type: "image/png" }));
    const uploadRes = await app.request("http://localhost:4000/api/admin/workers/photo", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: okForm,
    });
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      path: string;
      contentType: string;
      size: number;
    };
    expect(uploadJson.path).toMatch(/^\/uploads\/workers\/[0-9a-f-]+\.png$/);
    expect(uploadJson.contentType).toBe("image/png");
    expect(uploadJson.size).toBe(pngBytes.byteLength);

    // 4. GET served directly from MongoDB media_assets
    const mediaRes = await app.request(`http://localhost:4000${uploadJson.path}`);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("content-type")).toBe("image/png");
    const servedBytes = new Uint8Array(await mediaRes.arrayBuffer());
    expect(Array.from(servedBytes)).toEqual(Array.from(pngBytes));
  });
});
