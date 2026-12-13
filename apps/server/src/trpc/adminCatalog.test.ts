import { getPinoLogger } from "@in-and-out/domain";
import { TRPCError } from "@trpc/server";
import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer } from "../auth/mailer.js";
import { requestDesktopOtp, verifyDesktopOtp } from "../repositories/desktopAuth.js";
import { adminRouter } from "./adminRouter.js";

function createInMemoryCatalogDb() {
  const collections = new Map<string, Record<string, unknown>[]>([
    [
      "equipments",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9d001"),
          id: "EQUI-1",
          label: "Indiba",
          installations: [{ centerId: "salitre", quantity: 1, rooms: ["Cabina 1"] }],
        },
      ],
    ],
    [
      "treatments",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9d010"),
          id: "TRT-1",
          type: "Facial",
          title: "Indiba Facial",
          price: 65,
          position: 1,
          photo: "/uploads/treatments/indiba.jpg",
          description: "<p>Tratamiento facial</p>",
          canBookOnline: true,
          creation: 1700000000000,
          active: true,
          averageDuration: 60,
          equipments: ["EQUI-1"],
          needRoom: true,
        },
      ],
    ],
    [
      "products",
      [
        {
          _id: new ObjectId("65f1a2b3c4d5e6f7a8b9d020"),
          id: "PRD-1",
          created: 1700000000000,
          brand: "Natura Bissé",
          category: "Facial",
          position: 2,
          title: "Crema Vitamina C",
          quantity: "50 ml",
          price: 89,
          description: "<p>Crema antioxidante</p>",
          photo: "",
          available: true,
          color: "",
          online: true,
          launchDate: 1700000000000,
          visibility: true,
        },
      ],
    ],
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
      if (expected && typeof expected === "object") {
        if ("$ne" in expected) return doc[key] !== (expected as { $ne: unknown }).$ne;
        if ("$gt" in expected) return Number(doc[key]) > Number((expected as { $gt: unknown }).$gt);
      }
      if (doc[key] instanceof ObjectId || expected instanceof ObjectId) {
        return String(doc[key]) === String(expected);
      }
      return doc[key] === expected;
    });

  return {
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
          return { acknowledged: true, insertedId: doc._id ?? new ObjectId() };
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> },
          options?: { upsert?: boolean },
        ) {
          let doc = getDocs(name).find((item) => matchesFilter(item, filter));
          if (!doc) {
            if (!options?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            doc = { ...filter };
            getDocs(name).push(doc);
          }
          if (update.$set) Object.assign(doc, update.$set);
          if (update.$unset) {
            for (const key of Object.keys(update.$unset)) {
              delete doc[key];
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
      };
    },
  } as unknown as Db;
}

async function createAdminCaller(db: Db, authenticated = true) {
  const secret = "test-admin-catalog-secret-32-char!";
  const tokenService = createDesktopSessionTokenService(secret);
  let desktopSession = null;

  if (authenticated) {
    let sentCode = "";
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };
    await requestDesktopOtp(db, "maxi", { mailer, isProduction: false, otpSecret: secret });
    const verified = await verifyDesktopOtp(
      db,
      { userId: "maxi", code: sentCode },
      { tokenService, otpSecret: secret },
    );
    if (verified.isOk()) {
      desktopSession = tokenService.verifyToken(verified.value.token);
    }
  }

  return adminRouter.createCaller({
    headers: new Headers(),
    session: null,
    desktopSession,
    authProviders: { google: false, apple: false, facebook: false },
    db,
    desktopSessionTokens: tokenService,
    authSecret: secret,
    isProduction: false,
    webOrigin: "http://localhost:3000",
    logger: getPinoLogger({ prettier: false }),
    requestId: "test-req-catalog",
  });
}

describe("adminRouter treatments & products procedures", () => {
  it("rejects unauthenticated access", async () => {
    const db = createInMemoryCatalogDb();
    const anon = await createAdminCaller(db, false);
    await expect(anon.treatments.list()).rejects.toBeInstanceOf(TRPCError);
    await expect(anon.products.list()).rejects.toBeInstanceOf(TRPCError);
  });

  it("supports full CRUD on treatments with HTML sanitization, EN translations, and TRT codes", async () => {
    const db = createInMemoryCatalogDb();
    const caller = await createAdminCaller(db, true);

    const list = await caller.treatments.list();
    expect(list.treatments).toHaveLength(1);
    expect(list.equipments).toEqual([{ id: "EQUI-1", label: "Indiba" }]);
    expect(list.types).toEqual(["Facial"]);

    const created = await caller.treatments.create({
      type: "Corporal",
      title: "Masaje Relajante",
      price: 55,
      position: 2,
      photo: "/uploads/treatments/masaje.webp",
      description: '<p onclick="alert(1)">Relajante</p><script>evil()</script>',
      translations: {
        en: {
          type: "Body",
          title: "Relaxing Massage",
          description: "<p>Relaxing</p>",
        },
      },
      canBookOnline: true,
      active: true,
      averageDuration: 45,
      equipments: ["EQUI-1"],
      needRoom: true,
    });

    expect(created.id).toBe("TRT-2");
    expect(created.description).toBe("<p>Relajante</p>");
    expect(created.translations?.en.title).toBe("Relaxing Massage");

    const updated = await caller.treatments.update({
      id: "TRT-2",
      type: "Corporal",
      title: "Masaje Relajante 60m",
      price: 68,
      position: 1,
      photo: "/uploads/treatments/masaje.webp",
      description: "<p>Actualizado</p>",
      canBookOnline: true,
      active: true,
      averageDuration: 60,
      equipments: [],
      needRoom: true,
    });
    expect(updated.price).toBe(68);
    expect(updated.translations).toBeUndefined();

    await caller.treatments.delete({ id: "TRT-2" });
    const afterDelete = await caller.treatments.list();
    expect(afterDelete.treatments).toHaveLength(1);
  });

  it("supports full CRUD on products with EN translations and PRD codes", async () => {
    const db = createInMemoryCatalogDb();
    const caller = await createAdminCaller(db, true);

    const list = await caller.products.list();
    expect(list.products).toHaveLength(1);
    expect(list.brands).toEqual(["Natura Bissé"]);
    expect(list.categories).toEqual(["Facial"]);

    const created = await caller.products.create({
      brand: "Casmara",
      category: "Sérum",
      title: "Sérum Hidratante",
      quantity: "30 ml",
      price: 42.5,
      position: 3,
      photo: "/uploads/products/serum.webp",
      description: "<p>Hidratación intensa</p>",
      online: true,
      available: true,
      translations: {
        en: {
          brand: "Casmara",
          category: "Serum",
          title: "Hydrating Serum",
          quantity: "30 ml",
          description: "<p>Deep hydration</p>",
        },
      },
    });

    expect(created.id).toBe("PRD-2");
    expect(created.translations?.en.title).toBe("Hydrating Serum");

    const updated = await caller.products.update({
      id: "PRD-2",
      brand: "Casmara",
      category: "Sérum",
      title: "Sérum Hidratante Pro",
      quantity: "50 ml",
      price: 54,
      position: 1,
      photo: "/uploads/products/serum.webp",
      description: "<p>Hidratación pro</p>",
      online: false,
      available: true,
    });
    expect(updated.title).toBe("Sérum Hidratante Pro");
    expect(updated.online).toBe(false);

    await caller.products.delete({ id: "PRD-2" });
    const afterDelete = await caller.products.list();
    expect(afterDelete.products).toHaveLength(1);
  });

  it("supports full CRUD on bonuses (TAR codes), beautyParties (BEA), promotions (PROM), and news (NOV)", async () => {
    const db = createInMemoryCatalogDb();
    const caller = await createAdminCaller(db, true);

    // Bonuses
    const bonus = await caller.bonuses.create({
      title: "Bono 5 Indiba",
      description: "<p>Pack 5 sesiones</p>",
      price: 280,
      credit: 0,
      position: 1,
      fromDate: "2026-01-01",
      toDate: "2026-12-31",
      treatments: [{ id: "TRT-1", quantity: 5 }],
      translations: { en: { title: "5 Indiba Pack", description: "<p>5 sessions</p>" } },
    });
    expect(bonus.id).toBe("TAR-1");
    expect(bonus.treatments).toEqual([{ id: "TRT-1", quantity: 5 }]);

    // Beauty Parties
    const bp = await caller.beautyParties.create({
      title: "Beauty Party Gold",
      price: 199,
      photo: "/uploads/beauty-parties/gold.webp",
      description: "<p>Evento privado</p>",
    });
    expect(bp.id).toBe("BEA-1");

    // Promotions
    const promoListBefore = await caller.promotions.list();
    expect(promoListBefore.targets.length).toBeGreaterThanOrEqual(3); // TRT-1, PRD-1, TAR-1

    const promo = await caller.promotions.create({
      title: "Promo Verano",
      description: "<p>20% descuento</p>",
      photo: "/uploads/promotions/verano.webp",
      fromDate: "2026-06-01",
      toDate: "2026-08-31",
      discounts: [{ id: "TRT-1", quantity: 1, multiplier: 0.8, operator: "or" }],
    });
    expect(promo.id).toBe("PROM-1");

    // News
    const newsItem = await caller.news.create({
      title: "Nueva tecnología Indiba",
      description: "<p>Ya disponible</p>",
      photo: "/uploads/news/indiba.webp",
      dateStr: "2026-05-15",
    });
    expect(newsItem.id).toBe("NOV-1");
    expect(newsItem.dateStr).toBe("2026-05-15");

    // Soft-deletes
    await caller.bonuses.delete({ id: "TAR-1" });
    await caller.beautyParties.delete({ id: "BEA-1" });
    await caller.promotions.delete({ id: "PROM-1" });
    await caller.news.delete({ id: "NOV-1" });

    expect((await caller.bonuses.list()).bonuses).toHaveLength(0);
    expect((await caller.beautyParties.list()).beautyParties).toHaveLength(0);
    expect((await caller.promotions.list()).promotions).toHaveLength(0);
    expect((await caller.news.list()).news).toHaveLength(0);
  });
});
