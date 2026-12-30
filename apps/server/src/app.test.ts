import { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createDesktopSessionTokenService } from "./auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "./auth/mailer.js";
import { resolveAuthProviders } from "./auth/auth.js";
import { resolveMongoUri } from "./config/env.js";
import { createNewsletterTokenService } from "./newsletter/tokens.js";
import { createOrderReceiptTokenService } from "./pdf/orderReceiptToken.js";
import { appRouter } from "./trpc/router.js";
import type { TrpcContext } from "./trpc/trpc.js";

function createTestCaller(
  db: Db | null = null,
  overrides: Partial<
    Pick<
      TrpcContext,
      "session" | "authProviders" | "mailer" | "newsletterTokens" | "webOrigin" | "apiOrigin"
    >
  > = {},
) {
  return appRouter.createCaller({
    headers: new Headers(),
    session: overrides.session ?? null,
    authProviders: overrides.authProviders,
    db,
    mailer: overrides.mailer,
    newsletterTokens: overrides.newsletterTokens,
    webOrigin: overrides.webOrigin,
    apiOrigin: overrides.apiOrigin,
    requestId: "test-request-id",
    logger: getPinoLogger({ prettier: false }),
  });
}

function createFakeDb(): Db {
  const newsletterSubscribers = new Map<string, Record<string, unknown>>();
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
                  rooms: ["Cera"],
                  google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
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
              limit: () => ({
                next: async () => null,
              }),
            }),
          }),
        };
      }
      if (name === "treatments") {
        const docs = [
          {
            _id: "641f447ae6e56816dae570cd",
            id: "TRT-101",
            type: "Lpg",
            title: "Lpg Corporal",
            price: 65,
            position: 1,
            photo: "",
            description: "Tratamiento corporal",
            canBookOnline: true,
            creation: 1511391600000,
            active: true,
            averageDuration: 90,
            equipments: ["EQUI-2"],
            needRoom: true,
            deleted: false,
          },
        ];
        return {
          find: () => ({
            toArray: async () => docs,
            sort: () => ({
              toArray: async () => docs,
            }),
          }),
        };
      }
      if (name === "promotions") {
        return {
          find: () => ({
            toArray: async () => [],
            sort: () => ({
              toArray: async () => [],
            }),
          }),
        };
      }
      if (name === "news") {
        const docs = [
          {
            _id: "6658565cc92c250026a26003",
            id: "NOV-49",
            title: "Laminado de cejas Elan",
            description: "<p>Cejas perfectas.</p>",
            date: 1717065452022,
            photo: "/uploads/novedad-nuevo.png",
            deleted: false,
          },
        ];
        return {
          countDocuments: async () => docs.length,
          find: () => ({
            sort: () => ({
              toArray: async () => docs,
              skip: (offset: number) => ({
                limit: (limit: number) => ({
                  toArray: async () => docs.slice(offset, offset + limit),
                }),
              }),
              limit: (limit: number) => ({
                toArray: async () => docs.slice(0, limit),
              }),
            }),
          }),
        };
      }
      if (name === "bonusCards") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [
                {
                  _id: "641f447be6e56816dae57200",
                  id: "TAR-44",
                  position: 1,
                  title: "LPG Corporal (10 sesiones)",
                  description: "Bono 10 sesiones LPG Corporal.",
                  price: 620,
                  from: 1640991600000,
                  to: 4102527599000,
                  credit: 0,
                  treatments: [{ id: "TRT-101", quantity: 10 }],
                  deleted: false,
                },
              ],
            }),
          }),
        };
      }
      if (name === "bookings") {
        return {
          aggregate: () => ({
            toArray: async () => [{ _id: "TRT-101", count: 12 }],
          }),
          find: () => ({
            toArray: async () => [],
            limit: () => ({
              toArray: async () => [],
            }),
            sort: () => ({
              limit: () => ({
                toArray: async () => [],
              }),
            }),
          }),
          updateMany: async () => ({ modifiedCount: 0 }),
        };
      }
      if (name === "settings") {
        return {
          find: () => ({
            limit: () => ({
              next: async () => ({ _id: "641f447ae6e56816dae57901", bookingOnlineEnabled: true }),
            }),
          }),
        };
      }
      if (
        name === "workers" ||
        name === "equipments" ||
        name === "processes" ||
        name === "closures"
      ) {
        return {
          find: () => ({
            toArray: async () => [],
          }),
        };
      }
      if (name === "orders") {
        return {
          findOne: async () => ({
            _id: "order-99",
            payed: true,
            gifts: [
              {
                id: "order-99-0",
                name: "Lucia",
                amount: 115,
                message: "Feliz cumple!",
                cart: [{ id: "TRT-101", used: false }],
                credit: { amount: 50, used: false },
              },
            ],
          }),
          find: () => ({
            sort: () => ({
              limit: () => ({
                toArray: async () => [],
              }),
            }),
          }),
        };
      }
      if (name === "user") {
        return {
          findOne: async () => ({
            id: "ba-1",
            email: "lucia@example.com",
            name: "Lucia",
            emailVerified: true,
            role: "customer",
          }),
          updateOne: async () => ({ modifiedCount: 1 }),
          deleteMany: async () => ({ deletedCount: 1 }),
        };
      }
      if (name === "session" || name === "account" || name === "verification") {
        return {
          deleteMany: async () => ({ deletedCount: 1 }),
        };
      }
      if (name === "users") {
        return {
          findOne: async () => null,
          updateOne: async () => ({ modifiedCount: 0 }),
          updateMany: async () => ({ modifiedCount: 0 }),
        };
      }
      if (name === "newsletter_subscribers") {
        return {
          findOne: async (filter: { email?: string }) =>
            filter.email ? (newsletterSubscribers.get(filter.email) ?? null) : null,
          deleteMany: async (filter: { email?: string }) => {
            if (filter.email && newsletterSubscribers.delete(filter.email)) {
              return { deletedCount: 1 };
            }
            return { deletedCount: 0 };
          },
          updateOne: async (
            filter: { email: string },
            update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> },
            opts?: { upsert?: boolean },
          ) => {
            const existing = newsletterSubscribers.get(filter.email);
            if (!existing) {
              if (!opts?.upsert) return { matchedCount: 0, modifiedCount: 0 };
              newsletterSubscribers.set(filter.email, {
                _id: `sub-${newsletterSubscribers.size + 1}`,
                email: filter.email,
                ...(update.$setOnInsert ?? {}),
                ...(update.$set ?? {}),
              });
              return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
            }
            newsletterSubscribers.set(filter.email, {
              ...existing,
              ...(update.$set ?? {}),
            });
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      }
      if (name === "bonus") {
        return {
          find: () => ({
            sort: () => ({
              limit: () => ({
                toArray: async () => [],
              }),
            }),
          }),
        };
      }
      if (name === "products") {
        const docs = [
          {
            _id: "641330445f758bb19ef320d2",
            id: "PRD-84",
            created: 1583017200000,
            brand: "Biologique Recherche",
            category: "Labios",
            position: 1,
            title: "Biologique Recherche: Biokiss",
            quantity: "15ml",
            price: 54.37,
            description: "Bálsamo nutritivo de labios.",
            photo: "/google/drive/productos/desktop.biokiss-15ml.jpg",
            available: true,
            color: "",
            online: true,
            launchDate: 1583017200000,
            visibility: true,
          },
          {
            _id: "641330445f758bb19ef320d3",
            id: "PRD-129",
            created: 1583017200000,
            brand: "Natura Bisse",
            category: "Serum",
            position: 2,
            title: "Natura Bisse: C+C Vitamin Complex",
            quantity: "30ml",
            price: 94,
            description: "Sérum antioxidante.",
            photo: "/google/drive/productos/desktop.cc-complex.jpg",
            available: true,
            color: "",
            online: true,
            launchDate: 1583017200000,
            visibility: true,
          },
        ];
        return {
          find: () => ({
            toArray: async () => docs,
            sort: () => ({
              toArray: async () => docs,
            }),
          }),
        };
      }
      if (name === "cash") {
        return {
          aggregate: () => ({
            toArray: async () => [{ _id: "PRD-129", count: 9 }],
          }),
        };
      }
      if (name === "beautyParties") {
        const docs = [
          {
            _id: "641f447ce6e56816dae57224",
            id: "BEA-2",
            photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
            price: 50,
            title: "Pack Basic",
            description: "<ul><li><p>Manicura permanente</p></li></ul>",
            created: 1564610400000,
            deleted: false,
          },
        ];
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => docs,
            }),
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("server app", () => {
  it("responds to /health", async () => {
    const app = createApp();
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, service: "in-and-out-server" });
  });

  it("serves API-scoped /robots.txt allowing media proxy paths and disallowing API routes", async () => {
    const app = createApp();
    const res = await app.request("/robots.txt");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    const text = await res.text();
    expect(text).toContain("Allow: /google/drive/");
    expect(text).toContain("Allow: /uploads/");
    expect(text).toContain("Allow: /wp-uploads/");
    expect(text).toContain("Disallow: /");
  });

  it("throws INTERNAL_SERVER_ERROR on centers.list when db is unavailable", async () => {
    const caller = createTestCaller();

    await expect(caller.centers.list()).rejects.toThrow("Database connection unavailable");
  });

  it("loads centers.list via orchestrator parallel steps when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.centers.list()).resolves.toEqual([
      {
        id: "salitre",
        index: 0,
        label: "Salitre",
        color: "#cdfaff",
        address: "C. Salitre, 11",
        phone: "951 131 460",
        mobile: "633 909 103",
        rooms: ["Cera"],
        google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
        weeklyHours: [],
      },
    ]);
  });

  it("loads treatments.list via orchestrator parallel steps when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.treatments.list()).resolves.toEqual([
      {
        id: "TRT-101",
        type: "Lpg",
        title: "Lpg Corporal",
        price: 65,
        position: 1,
        photo: "",
        description: "Tratamiento corporal",
        canBookOnline: true,
        averageDuration: 90,
      },
    ]);
  });

  it("loads treatments.mostRequested via orchestrator parallel steps", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.treatments.mostRequested()).resolves.toEqual([
      {
        id: "TRT-101",
        type: "Lpg",
        title: "Lpg Corporal",
        price: 65,
        position: 1,
        photo: "",
        description: "Tratamiento corporal",
        canBookOnline: true,
        averageDuration: 90,
      },
    ]);
  });

  it("loads bonuses.list via orchestrator parallel steps when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.bonuses.list()).resolves.toEqual([
      {
        id: "TAR-44",
        position: 1,
        title: "LPG Corporal (10 sesiones)",
        description: "Bono 10 sesiones LPG Corporal.",
        price: 620,
        regularPrice: 650,
        credit: 0,
        totalSessions: 10,
        treatments: [
          {
            id: "TRT-101",
            quantity: 10,
            title: "Lpg Corporal",
            type: "Lpg",
            price: 65,
            photo: "",
            averageDuration: 90,
          },
        ],
      },
    ]);
  });

  it("loads beautyParties.list via orchestrator when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.beautyParties.list()).resolves.toEqual([
      {
        id: "BEA-2",
        title: "Pack Basic",
        description: "<ul><li><p>Manicura permanente</p></li></ul>",
        price: 50,
        photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
      },
    ]);
  });

  it("loads highlights.home via orchestrator when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.highlights.home()).resolves.toEqual({
      promotions: [],
      news: [
        {
          id: "NOV-49",
          title: "Laminado de cejas Elan",
          description: "<p>Cejas perfectas.</p>",
          photo: "/uploads/novedad-nuevo.png",
          date: 1717065452022,
        },
      ],
    });
  });

  it("loads paginated news.list via orchestrator when db is available", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.news.list({ offset: 0, limit: 12 })).resolves.toEqual({
      items: [
        {
          id: "NOV-49",
          title: "Laminado de cejas Elan",
          description: "<p>Cejas perfectas.</p>",
          photo: "/uploads/novedad-nuevo.png",
          date: 1717065452022,
        },
      ],
      total: 1,
      nextOffset: null,
    });

    await expect(caller.news.bySlug({ slug: "laminado-de-cejas-elan" })).resolves.toEqual({
      item: {
        id: "NOV-49",
        title: "Laminado de cejas Elan",
        description: "<p>Cejas perfectas.</p>",
        photo: "/uploads/novedad-nuevo.png",
        date: 1717065452022,
      },
      related: [],
      slug: "laminado-de-cejas-elan",
      slugs: {
        es: "laminado-de-cejas-elan",
        en: "laminado-de-cejas-elan",
      },
    });

    await expect(caller.news.bySlug({ slug: "no-existe" })).rejects.toThrow(
      "News article not found",
    );
  });

  it("loads gifts.byId via orchestrator when order is paid", async () => {
    const caller = createTestCaller(createFakeDb());

    await expect(caller.gifts.byId({ orderId: "order-99", index: 0 })).resolves.toEqual({
      id: "order-99-0",
      name: "Lucia",
      amount: 115,
      message: "Feliz cumple!",
      cart: [{ id: "TRT-101", used: false }],
      credit: { amount: 50, used: false },
    });
  });

  it("loads products.list and products.bestSellers with Biologique Recherche price redacted for guests and visible when signed in", async () => {
    const guestCaller = createTestCaller(createFakeDb());
    const guestList = await guestCaller.products.list();
    expect(guestList).toHaveLength(2);
    expect(guestList[0]?.id).toBe("PRD-84");
    expect(guestList[0]?.priceRequiresAuth).toBe(true);
    expect(guestList[0]?.price).toBeUndefined();
    expect(guestList[1]?.id).toBe("PRD-129");
    expect(guestList[1]?.priceRequiresAuth).toBe(false);
    expect(guestList[1]?.price).toBe(94);

    const guestBest = await guestCaller.products.bestSellers();
    expect(guestBest.map((p) => p.id)).toEqual(["PRD-129", "PRD-84"]);
    expect(guestBest[1]?.price).toBeUndefined();

    const authCaller = createTestCaller(createFakeDb(), {
      session: {
        session: {
          id: "sess-1",
          userId: "ba-1",
          token: "tok",
          createdAt: new Date(),
          updatedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
        },
        user: {
          id: "ba-1",
          email: "lucia@example.com",
          name: "Lucia",
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as unknown as TrpcContext["session"],
    });
    const authList = await authCaller.products.list();
    expect(authList[0]?.price).toBe(54.37);
  });

  it("serves a PDF gift preview from /api/gift-pdf/preview", async () => {
    const app = createApp({ db: createFakeDb() });

    const pdfRes = await app.request(
      "/api/gift-pdf/preview?name=Lucia&credit=50&cart=TRT-101&lang=es",
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("parses EvenNode APP_CONFIG for MongoDB connection string", () => {
    const uri = resolveMongoUri({
      APP_CONFIG: JSON.stringify({
        mongo: {
          user: "dbuser",
          hostString: "host1:27017,host2:27017/mydb?replicaSet=rs0",
        },
      }),
      MONGO_PASSWORD: "s3cr3t@value",
    });

    expect(uri).toBe("mongodb://dbuser:s3cr3t%40value@host1:27017,host2:27017/mydb?replicaSet=rs0");
  });

  it("blocks rapid sequential calls, malicious probes, and NoSQL JSON payloads via WAF middleware", async () => {
    const app = createApp({
      db: createFakeDb(),
      corsOrigins: ["http://localhost:3000"],
      waf: {
        rules: {
          auth: {
            id: "rate-auth",
            burstMax: 3,
            burstWindowMs: 10_000,
            sustainedMax: 10,
            sustainedWindowMs: 60_000,
          },
          checkout: {
            id: "rate-checkout",
            burstMax: 8,
            burstWindowMs: 10_000,
            sustainedMax: 25,
            sustainedWindowMs: 60_000,
          },
          pdf: {
            id: "rate-pdf",
            burstMax: 2,
            burstWindowMs: 10_000,
            sustainedMax: 10,
            sustainedWindowMs: 60_000,
          },
          trpc: {
            id: "rate-trpc",
            burstMax: 5,
            burstWindowMs: 10_000,
            sustainedMax: 20,
            sustainedWindowMs: 60_000,
          },
          api: {
            id: "rate-api",
            burstMax: 10,
            burstWindowMs: 10_000,
            sustainedMax: 30,
            sustainedWindowMs: 60_000,
          },
          web: {
            id: "rate-web",
            burstMax: 10,
            burstWindowMs: 10_000,
            sustainedMax: 30,
            sustainedWindowMs: 60_000,
          },
          static: {
            id: "rate-static",
            burstMax: 20,
            burstWindowMs: 10_000,
            sustainedMax: 50,
            sustainedWindowMs: 60_000,
          },
        },
      },
    });

    // Security headers: DENY framing on normal routes, allow corsOrigins on /api/gift-pdf/*
    const healthRes = await app.request("/health");
    expect(healthRes.headers.get("x-frame-options")).toBe("DENY");

    const pdf1 = await app.request("/api/gift-pdf/preview?name=Lucia", {
      headers: { "x-forwarded-for": "198.51.100.10" },
    });
    expect(pdf1.status).toBe(200);
    expect(pdf1.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'self' http://localhost:3000",
    );

    const pdf2 = await app.request("/api/gift-pdf/preview?name=Lucia", {
      headers: { "x-forwarded-for": "198.51.100.10" },
    });
    expect(pdf2.status).toBe(200);

    // 3rd consecutive call triggers burst 429
    const pdf3 = await app.request("/api/gift-pdf/preview?name=Lucia", {
      headers: { "x-forwarded-for": "198.51.100.10" },
    });
    expect(pdf3.status).toBe(429);
    expect(pdf3.headers.get("retry-after")).toBeTruthy();

    // Scanner probe blocked with 403
    const probeRes = await app.request("/.env", {
      headers: { "x-forwarded-for": "198.51.100.20" },
    });
    expect(probeRes.status).toBe(403);

    // NoSQL operator injection in JSON body blocked with 403
    const nosqlRes = await app.request("/trpc/gifts.byId", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.21",
      },
      body: JSON.stringify({ orderId: { $ne: "" }, index: 0 }),
    });
    expect(nosqlRes.status).toBe(403);

    // Admin upload routes allow payloads > 256 KB (reaches auth check 401 instead of WAF 413)
    const oversizedForJson = "a".repeat(300 * 1024);
    const adminUploadRes = await app.request("/api/admin/media/upload", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=---test",
        "x-forwarded-for": "198.51.100.22",
      },
      body: oversizedForJson,
    });
    expect(adminUploadRes.status).toBe(401);

    // Non-upload routes still block payloads > 256 KB with 413
    const normalOversizedRes = await app.request("/trpc/gifts.byId", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.23",
      },
      body: JSON.stringify({ orderId: oversizedForJson }),
    });
    expect(normalOversizedRes.status).toBe(413);
  });

  it("lets authenticated admin batch uploads bypass WAF burst rate limits while keeping unauthenticated limits and signature checks", async () => {
    const desktopSessionTokens = createDesktopSessionTokenService("test-admin-waf-secret");
    const adminToken = desktopSessionTokens.signToken({ userId: "admin-1", adminLevel: 2 });
    const app = createApp({
      db: createFakeDb(),
      desktopSessionTokens,
      corsOrigins: ["http://localhost:3000"],
      waf: {
        rules: {
          auth: {
            id: "rate-auth",
            burstMax: 5,
            burstWindowMs: 10_000,
            sustainedMax: 20,
            sustainedWindowMs: 60_000,
          },
          checkout: {
            id: "rate-checkout",
            burstMax: 5,
            burstWindowMs: 10_000,
            sustainedMax: 20,
            sustainedWindowMs: 60_000,
          },
          pdf: {
            id: "rate-pdf",
            burstMax: 5,
            burstWindowMs: 10_000,
            sustainedMax: 20,
            sustainedWindowMs: 60_000,
          },
          trpc: {
            id: "rate-trpc",
            burstMax: 3,
            burstWindowMs: 10_000,
            sustainedMax: 10,
            sustainedWindowMs: 60_000,
          },
          api: {
            id: "rate-api",
            burstMax: 3,
            burstWindowMs: 10_000,
            sustainedMax: 10,
            sustainedWindowMs: 60_000,
          },
          web: {
            id: "rate-web",
            burstMax: 5,
            burstWindowMs: 10_000,
            sustainedMax: 20,
            sustainedWindowMs: 60_000,
          },
          static: {
            id: "rate-static",
            burstMax: 10,
            burstWindowMs: 10_000,
            sustainedMax: 30,
            sustainedWindowMs: 60_000,
          },
        },
      },
    });

    // Verified admin cookie can fire more than burstMax (3) consecutive supplier-invoice uploads without hitting 429
    for (let i = 0; i < 6; i += 1) {
      const res = await app.request("/api/admin/finance/supplier-invoices/upload", {
        method: "POST",
        headers: {
          cookie: `inout_admin_session=${encodeURIComponent(adminToken)}`,
          "x-forwarded-for": "198.51.100.30",
        },
      });
      expect(res.status).not.toBe(429);
    }

    // Verified admin is still blocked by WAF signature inspection (NoSQL operator injection)
    const adminNosqlRes = await app.request("/trpc-admin/finance.updateSupplierInvoice", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `inout_admin_session=${encodeURIComponent(adminToken)}`,
        "x-forwarded-for": "198.51.100.30",
      },
      body: JSON.stringify({ id: { $ne: "" } }),
    });
    expect(adminNosqlRes.status).toBe(403);

    // Unauthenticated callers on the same upload route still hit burst 429 after 3 calls
    for (let i = 0; i < 3; i += 1) {
      const res = await app.request("/api/admin/finance/supplier-invoices/upload", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.31" },
      });
      expect(res.status).toBe(401);
    }
    const unauthBlocked = await app.request("/api/admin/finance/supplier-invoices/upload", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.31" },
    });
    expect(unauthBlocked.status).toBe(429);
  });

  it("reports unauthenticated auth.me and blocks protected account routes when signed out", async () => {
    const caller = createTestCaller(createFakeDb(), {
      authProviders: resolveAuthProviders({
        google: { clientId: "gid", clientSecret: "gsec" },
        facebook: { clientId: "fbid", clientSecret: "fbsec" },
      }),
    });

    await expect(caller.auth.me()).resolves.toEqual({
      authenticated: false,
      user: null,
      providers: { google: true, apple: false, facebook: true },
    });

    await expect(caller.account.overview()).rejects.toThrow("Authentication required");
  });

  it("resolves authenticated customer in auth.me and allows account.overview", async () => {
    const caller = createTestCaller(createFakeDb(), {
      session: {
        session: {
          id: "sess-1",
          userId: "ba-1",
          token: "tok-1",
          expiresAt: new Date(Date.now() + 3600_000),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        user: {
          id: "ba-1",
          email: "lucia@example.com",
          name: "Lucia",
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as unknown as TrpcContext["session"],
    });

    const me = await caller.auth.me();
    expect(me.authenticated).toBe(true);
    expect(me.user?.email).toBe("lucia@example.com");
    expect(me.user?.role).toBe("customer");

    const overview = await caller.account.overview();
    expect(overview).toEqual({
      bookings: [],
      bonuses: [],
      orders: [],
    });

    const updated = await caller.account.updateProfile({
      name: "Lucia M.",
      surname: "Fernandez",
      phone: "600111222",
      preferredLocale: "en",
    });
    expect(updated).toMatchObject({
      email: "lucia@example.com",
      name: "Lucia M.",
      surname: "Fernandez",
      phone: "600111222",
      preferredLocale: "en",
    });
  });

  it("exposes public booking.availability endpoint with per-center slot summaries", async () => {
    const caller = createTestCaller(createFakeDb());
    const availability = await caller.booking.availability({
      date: "2026-12-07",
      treatmentIds: ["TRT-101"],
    });
    expect(availability.date).toBe("2026-12-07");
    expect(availability.bookingOnlineEnabled).toBe(true);
    expect(availability.totalDurationMinutes).toBe(90);
    expect(availability.centers).toHaveLength(1);
    expect(availability.centers[0]?.centerId).toBe("salitre");
  });

  it("rejects unauthenticated booking.cancel and allows authenticated cancellation", async () => {
    const baseDb = createFakeDb();
    const unauthCaller = createTestCaller(baseDb);
    await expect(
      unauthCaller.booking.cancel({ bookingId: "641f447ae6e56816dae57111" }),
    ).rejects.toThrow("Authentication required");

    const logs: Array<Record<string, unknown>> = [];
    let bookingPresent = true;
    const cancelDb = {
      collection(name: string) {
        if (name === "bookings") {
          return {
            findOne: async () =>
              bookingPresent
                ? {
                    _id: "641f447ae6e56816dae57111",
                    email: "lucia@example.com",
                    clientId: "",
                    start: Date.now() + 86_400_000,
                    end: Date.now() + 88_000_000,
                    source: "client",
                  }
                : null,
            deleteOne: async () => {
              if (!bookingPresent) return { deletedCount: 0 };
              bookingPresent = false;
              return { deletedCount: 1 };
            },
          };
        }
        if (name === "bookings-logs") {
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              logs.push(doc);
              return { insertedId: "log-1" };
            },
          };
        }
        return baseDb.collection(name);
      },
    } as unknown as Db;

    const authCaller = createTestCaller(cancelDb, {
      session: {
        session: {
          id: "sess-1",
          userId: "ba-1",
          token: "tok-1",
          expiresAt: new Date(Date.now() + 3600_000),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        user: {
          id: "ba-1",
          email: "lucia@example.com",
          name: "Lucia",
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as unknown as TrpcContext["session"],
    });

    const result = await authCaller.booking.cancel({
      bookingId: "641f447ae6e56816dae57111",
    });
    expect(result).toEqual({
      id: "641f447ae6e56816dae57111",
      cancelled: true,
    });
    expect(bookingPresent).toBe(false);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe("delete");
  });

  it("supports trpc.newsletter flow and RFC 8058 POST one-click unsubscribe", async () => {
    const db = createFakeDb();
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };
    const newsletterTokens = createNewsletterTokenService("test-newsletter-secret");
    const caller = createTestCaller(db, {
      mailer,
      newsletterTokens,
      webOrigin: "https://inandoutbelleza.es",
      apiOrigin: "https://api.inandoutbelleza.es",
    });

    const sub = await caller.newsletter.subscribe({
      email: "Visitor@Example.com",
      locale: "es",
      source: "footer",
    });
    expect(sub).toEqual({ status: "pending_confirmation" });
    expect(sentEmails).toHaveLength(1);

    const confirmMatch = sentEmails[0]?.html.match(/token=([A-Za-z0-9._-]+)/);
    expect(confirmMatch?.[1]).toBeTruthy();

    const confirmed = await caller.newsletter.confirm({
      token: decodeURIComponent(confirmMatch![1]!),
    });
    expect(confirmed).toEqual({
      status: "subscribed",
      email: "visitor@example.com",
    });

    const app = createApp({
      db,
      newsletterTokens,
      webOrigin: "https://inandoutbelleza.es",
    });
    const unsubToken = newsletterTokens.signUnsubscribeToken("visitor@example.com", "en");

    const postMissing = await app.request("/api/newsletter/one-click-unsubscribe", {
      method: "POST",
    });
    expect(postMissing.status).toBe(400);

    const postBad = await app.request("/api/newsletter/one-click-unsubscribe?token=invalid", {
      method: "POST",
    });
    expect(postBad.status).toBe(400);

    const postOk = await app.request(
      `/api/newsletter/one-click-unsubscribe?token=${encodeURIComponent(unsubToken)}`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      },
    );
    expect(postOk.status).toBe(200);
    await expect(postOk.json()).resolves.toEqual({ ok: true, status: "unsubscribed" });

    const getRedirect = await app.request(
      `/api/newsletter/one-click-unsubscribe?token=${encodeURIComponent(unsubToken)}`,
    );
    expect(getRedirect.status).toBe(302);
    expect(getRedirect.headers.get("location")).toBe(
      `https://www.inandoutbelleza.es/en/newsletter?action=unsubscribe&token=${encodeURIComponent(unsubToken)}`,
    );
  });

  it("supports trpc account.deleteAccount when authenticated customer has no upcoming bookings", async () => {
    const db = createFakeDb();
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };
    const caller = createTestCaller(db, {
      mailer,
      session: {
        session: {
          id: "sess-del",
          userId: "ba-1",
          token: "tok-del",
          expiresAt: new Date(Date.now() + 3600_000),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        user: {
          id: "ba-1",
          email: "lucia@example.com",
          name: "Lucia",
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as unknown as TrpcContext["session"],
    });

    const deleted = await caller.account.deleteAccount({ confirm: true });
    expect(deleted).toEqual({ deleted: true });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("lucia@example.com");
  });

  it("serves order receipt PDF (/api/order-pdf/:orderId and /api/pdf/:orderId) and QR PNG (/api/qr-code/:id) with token/session guards", async () => {
    const db = createFakeDb();
    const orderReceiptTokens = createOrderReceiptTokenService("test-order-receipt-secret");
    const app = createApp({
      db,
      orderReceiptTokens,
      webOrigin: "https://inandoutbelleza.es",
      corsOrigins: ["https://inandoutbelleza.es"],
    });

    // Reject unauthenticated requests without a valid token
    const noTokenPdf = await app.request("/api/order-pdf/order-99");
    expect(noTokenPdf.status).toBe(401);

    const badTokenPdf = await app.request("/api/order-pdf/order-99?token=invalid");
    expect(badTokenPdf.status).toBe(403);

    const noTokenQr = await app.request("/api/qr-code/order-99");
    expect(noTokenQr.status).toBe(401);

    // Valid HMAC receipt token returns binary %PDF- attachment & legacy /api/pdf alias works
    const token = orderReceiptTokens.signToken("order-99");
    const okPdf = await app.request(
      `/api/order-pdf/order-99?lang=es&download=1&token=${encodeURIComponent(token)}`,
    );
    expect(okPdf.status).toBe(200);
    expect(okPdf.headers.get("content-type")).toBe("application/pdf");
    expect(okPdf.headers.get("content-disposition")).toContain('attachment; filename="pedido-');
    const pdfBytes = Buffer.from(await okPdf.arrayBuffer());
    expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const legacyPdf = await app.request(`/api/pdf/order-99?token=${encodeURIComponent(token)}`);
    expect(legacyPdf.status).toBe(200);
    expect(legacyPdf.headers.get("content-type")).toBe("application/pdf");

    // Valid QR token returns PNG image with CORP cross-origin header
    const okQr = await app.request(`/api/qr-code/order-99?token=${encodeURIComponent(token)}`);
    expect(okQr.status).toBe(200);
    expect(okQr.headers.get("content-type")).toBe("image/png");
    expect(okQr.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    const qrBytes = Buffer.from(await okQr.arrayBuffer());
    expect(qrBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });
});
