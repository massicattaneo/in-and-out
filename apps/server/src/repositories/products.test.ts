import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { fetchTopSoldProductIds, listBestSellingProducts, listPublicProducts } from "./products.js";

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, condition]) => {
    const val = doc[key];
    if (condition !== null && typeof condition === "object" && !Array.isArray(condition)) {
      const ops = condition as Record<string, unknown>;
      if ("$ne" in ops && val === ops.$ne) return false;
      if ("$lte" in ops && (typeof val !== "number" || val > (ops.$lte as number))) return false;
      if ("$gte" in ops && (typeof val !== "number" || val < (ops.$gte as number))) return false;
      return true;
    }
    return val === condition;
  });
}

function createFakeDb(collections: {
  products: unknown[];
  promotions: unknown[];
  cashAggregates?: Array<{ _id: string; count: number }>;
}): Db {
  return {
    collection(name: string) {
      if (name === "products") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.products.filter((doc) =>
              matchesFilter(doc as Record<string, unknown>, filter),
            );
            return {
              sort(sortSpec: Record<string, 1 | -1>) {
                const sorted = [...matched].sort((a, b) => {
                  for (const [field, dir] of Object.entries(sortSpec)) {
                    const aVal = (a as Record<string, unknown>)[field];
                    const bVal = (b as Record<string, unknown>)[field];
                    if (typeof aVal === "number" && typeof bVal === "number" && aVal !== bVal) {
                      return (aVal - bVal) * dir;
                    }
                    if (typeof aVal === "string" && typeof bVal === "string" && aVal !== bVal) {
                      return aVal.localeCompare(bVal) * dir;
                    }
                  }
                  return 0;
                });
                return {
                  toArray: async () => sorted,
                };
              },
            };
          },
        };
      }

      if (name === "promotions") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.promotions.filter((doc) =>
              matchesFilter(doc as Record<string, unknown>, filter),
            );
            return {
              toArray: async () => matched,
            };
          },
        };
      }

      if (name === "cash") {
        return {
          aggregate() {
            return {
              toArray: async () => collections.cashAggregates ?? [],
            };
          },
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("products repository", () => {
  it("filters offline/unavailable/deleted products, applies promos, and redacts Biologique Recherche prices for guests", async () => {
    const now = Date.UTC(2026, 11, 5);
    const db = createFakeDb({
      products: [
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
          deleted: false,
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
          price: 100,
          description: "Sérum antioxidante.",
          photo: "/google/drive/productos/desktop.cc-complex.jpg",
          available: true,
          color: "",
          online: true,
          launchDate: 1583017200000,
          visibility: true,
          deleted: false,
        },
        {
          _id: "641330445f758bb19ef320d4",
          id: "PRD-99",
          created: 1583017200000,
          brand: "Carita",
          category: "Crema",
          position: 0,
          title: "Carita: Producto offline",
          quantity: "50ml",
          price: 80,
          description: "",
          photo: "",
          available: true,
          color: "",
          online: false,
          launchDate: 1583017200000,
          visibility: false,
          deleted: false,
        },
        {
          _id: "641330445f758bb19ef320d5",
          id: "PRD-98",
          created: 1583017200000,
          brand: "OPI",
          category: "Esmalte",
          position: 0,
          title: "OPI: Producto borrado",
          quantity: "15ml",
          price: 20,
          description: "",
          photo: "",
          available: true,
          color: "",
          online: true,
          launchDate: 1583017200000,
          visibility: true,
          deleted: true,
        },
      ],
      promotions: [
        {
          _id: "641f4479e6e56816dae57070",
          id: "PROM-140",
          created: now - 10_000,
          title: "Semana Antioxidante",
          from: now - 86_400_000,
          to: now + 86_400_000,
          hashtags: "#naturabisse",
          photo: "",
          discounts: [
            { quantity: 1, id: "PRD-129", multiplier: 0.85, operator: "and" },
            { quantity: 1, id: "PRD-84", multiplier: 0.9, operator: "and" },
          ],
          description: "15% dto",
          deleted: false,
        },
      ],
    });

    const guestProducts = await listPublicProducts(db, { authenticated: false, nowMs: now });
    expect(guestProducts).toHaveLength(2);
    expect(guestProducts.map((p) => p.id)).toEqual(["PRD-84", "PRD-129"]);

    // Biologique Recherche price is withheld for unauthenticated guests
    expect(guestProducts[0]).toEqual({
      id: "PRD-84",
      brand: "Biologique Recherche",
      category: "Labios",
      position: 1,
      title: "Biologique Recherche: Biokiss",
      quantity: "15ml",
      priceRequiresAuth: true,
      description: "Bálsamo nutritivo de labios.",
      photo: "/google/drive/productos/desktop.biokiss-15ml.jpg",
      color: "",
      launchDate: 1583017200000,
    });
    expect(guestProducts[0]?.price).toBeUndefined();
    expect(guestProducts[0]?.promoPrice).toBeUndefined();

    // Non-restricted brand exposes price and promoPrice for guests
    expect(guestProducts[1]?.price).toBe(100);
    expect(guestProducts[1]?.promoPrice).toBe(85);
    expect(guestProducts[1]?.promotionTitle).toBe("Semana Antioxidante");
    expect(guestProducts[1]?.priceRequiresAuth).toBe(false);

    // Authenticated user sees Biologique Recherche price + promo
    const authProducts = await listPublicProducts(db, { authenticated: true, nowMs: now });
    expect(authProducts[0]?.price).toBe(54.37);
    expect(authProducts[0]?.promoPrice).toBe(48.93);
    expect(authProducts[0]?.priceRequiresAuth).toBe(true);
  });

  it("supports custom extensible price visibility configuration", async () => {
    const now = Date.UTC(2026, 11, 5);
    const db = createFakeDb({
      products: [
        {
          _id: "641330445f758bb19ef320d3",
          id: "PRD-129",
          created: 1583017200000,
          brand: "Natura Bisse",
          category: "Serum",
          position: 1,
          title: "Natura Bisse: C+C Vitamin Complex",
          quantity: "30ml",
          price: 100,
          description: "Sérum antioxidante.",
          photo: "/google/drive/productos/desktop.cc-complex.jpg",
          available: true,
          color: "",
          online: true,
          launchDate: 1583017200000,
          visibility: true,
        },
      ],
      promotions: [],
    });

    const result = await listPublicProducts(db, {
      authenticated: false,
      nowMs: now,
      visibilityConfig: {
        rules: [{ brand: "Natura Bissé", requireAuthForPrice: true, hidePriceInPublicFeeds: true }],
      },
    });
    expect(result[0]?.priceRequiresAuth).toBe(true);
    expect(result[0]?.price).toBeUndefined();
  });

  it("returns the top 5 best selling active products ordered by cash sales with position fallback", async () => {
    const now = Date.UTC(2026, 11, 5);
    const makeProduct = (id: string, title: string, position: number) => ({
      _id: `641330445f758bb19ef320${position.toString().padStart(2, "0")}`,
      id,
      created: 1583017200000,
      brand: "In&out",
      category: "Crema",
      position,
      title,
      quantity: "50ml",
      price: 35,
      description: "",
      photo: `/google/drive/productos/${id}.jpg`,
      available: true,
      color: "",
      online: true,
      launchDate: 1583017200000,
      visibility: true,
    });

    const db = createFakeDb({
      products: [
        makeProduct("PRD-1", "Producto Uno", 1),
        makeProduct("PRD-2", "Producto Dos", 2),
        makeProduct("PRD-3", "Producto Tres", 3),
        makeProduct("PRD-4", "Producto Cuatro", 4),
        makeProduct("PRD-5", "Producto Cinco", 5),
        makeProduct("PRD-6", "Producto Seis", 6),
      ],
      promotions: [],
      cashAggregates: [
        { _id: "TRT-1", count: 99 },
        { _id: "PRD-6", count: 25 },
        { _id: "PRD-4", count: 12 },
        { _id: "PRD-2", count: 5 },
      ],
    });

    const top = await listBestSellingProducts(db, { authenticated: false, limit: 5, nowMs: now });
    expect(top.map((p) => p.id)).toEqual(["PRD-6", "PRD-4", "PRD-2", "PRD-1", "PRD-3"]);
  });

  it("samples recent cash receipts via indexed _id sort and caches product sales counts within TTL", async () => {
    let aggregateCalls = 0;
    let capturedPipeline: unknown[] = [];

    const db = {
      collection(name: string) {
        if (name !== "cash") throw new Error(`Unexpected collection: ${name}`);
        return {
          aggregate(pipeline: unknown[]) {
            aggregateCalls += 1;
            capturedPipeline = pipeline;
            return {
              toArray: async () => [
                { _id: "TRT-10", count: 80 },
                { _id: "PRD-84", count: 14 },
              ],
            };
          },
        };
      },
    } as unknown as Db;

    const first = await fetchTopSoldProductIds(db, 10, { nowMs: 1_000, cacheTtlMs: 5_000 });
    expect(first.get("PRD-84")).toBe(14);
    expect(first.has("TRT-10")).toBe(false);
    expect(aggregateCalls).toBe(1);
    expect(capturedPipeline[0]).toEqual({ $sort: { _id: -1 } });
    expect(capturedPipeline[1]).toEqual({ $limit: 2000 });

    const second = await fetchTopSoldProductIds(db, 10, { nowMs: 2_000, cacheTtlMs: 5_000 });
    expect(second.get("PRD-84")).toBe(14);
    expect(aggregateCalls).toBe(1);

    await fetchTopSoldProductIds(db, 10, { nowMs: 7_000, cacheTtlMs: 5_000 });
    expect(aggregateCalls).toBe(2);
  });
});
