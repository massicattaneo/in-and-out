import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  fetchTopRequestedTreatmentIds,
  listMostRequestedTreatments,
  listPublicTreatments,
} from "./treatments.js";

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
  treatments: unknown[];
  promotions: unknown[];
  bookingAggregates?: Array<{ _id: string; count: number }>;
}): Db {
  return {
    collection(name: string) {
      if (name === "treatments") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.treatments.filter((doc) =>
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

      if (name === "bookings") {
        return {
          aggregate() {
            return {
              toArray: async () => collections.bookingAggregates ?? [],
            };
          },
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("treatments repository", () => {
  it("filters inactive/deleted treatments, strips internal fields, and applies active promotions", async () => {
    const now = Date.UTC(2026, 11, 5);
    const db = createFakeDb({
      treatments: [
        {
          _id: "641f447ae6e56816dae570cd",
          id: "TRT-101",
          type: "Lpg",
          title: "Lpg Corporal",
          price: 65,
          position: 2,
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
        {
          _id: "641f447ae6e56816dae570ce",
          id: "TRT-10",
          type: "Biologique Recherche",
          title: "Higiene Facial Biologique",
          price: 100,
          position: 1,
          photo: "/google/drive/tratamientos/desktop.higienefacialinandout.jpg",
          description: "Higiene facial completa",
          canBookOnline: true,
          creation: 1511391600000,
          active: true,
          averageDuration: 75,
          equipments: [],
          needRoom: true,
          deleted: false,
        },
        {
          _id: "641f447ae6e56816dae570cf",
          id: "TRT-99",
          type: "Faciales",
          title: "Tratamiento inactivo",
          price: 40,
          position: 0,
          photo: "",
          description: "",
          canBookOnline: false,
          creation: 1511391600000,
          active: false,
          averageDuration: 30,
          equipments: [],
          needRoom: false,
          deleted: false,
        },
        {
          _id: "641f447ae6e56816dae570d0",
          id: "TRT-98",
          type: "Faciales",
          title: "Tratamiento borrado",
          price: 40,
          position: 0,
          photo: "",
          description: "",
          canBookOnline: false,
          creation: 1511391600000,
          active: true,
          averageDuration: 30,
          equipments: [],
          needRoom: false,
          deleted: true,
        },
      ],
      promotions: [
        {
          _id: "641f4479e6e56816dae57070",
          id: "PROM-140",
          created: now - 10_000,
          title: "Especial Biologique",
          from: now - 86_400_000,
          to: now + 86_400_000,
          hashtags: "#biologique",
          photo: "",
          discounts: [{ quantity: 1, id: "TRT-10", multiplier: 0.85, operator: "and" }],
          description: "15% dto",
          deleted: false,
        },
        {
          _id: "641f4479e6e56816dae57071",
          id: "PROM-100",
          created: now - 1_000_000,
          title: "Promo caducada",
          from: now - 500_000,
          to: now - 100_000,
          hashtags: "",
          photo: "",
          discounts: [{ quantity: 1, id: "TRT-101", multiplier: 0.5, operator: "and" }],
          description: "",
          deleted: false,
        },
      ],
    });

    const result = await listPublicTreatments(db, now);

    expect(result).toHaveLength(2);
    expect(result.map((t) => t.id)).toEqual(["TRT-10", "TRT-101"]);
    expect(result[0]).toEqual({
      id: "TRT-10",
      type: "Biologique Recherche",
      title: "Higiene Facial Biologique",
      price: 100,
      promoPrice: 85,
      promotionTitle: "Especial Biologique",
      position: 1,
      photo: "/google/drive/tratamientos/desktop.higienefacialinandout.jpg",
      description: "Higiene facial completa",
      canBookOnline: true,
      averageDuration: 75,
    });
    expect(result[1]?.promoPrice).toBeUndefined();
    expect("equipments" in (result[0] ?? {})).toBe(false);
    expect("needRoom" in (result[0] ?? {})).toBe(false);
  });

  it("returns the top 5 most requested active treatments ordered by booking frequency with position fallback", async () => {
    const now = Date.UTC(2026, 11, 5);
    const makeTreatment = (id: string, title: string, position: number) => ({
      _id: `641f447ae6e56816dae570${position.toString().padStart(2, "0")}`,
      id,
      type: "Faciales",
      title,
      price: 50,
      position,
      photo: "",
      description: "",
      canBookOnline: true,
      creation: 1511391600000,
      active: true,
      averageDuration: 45,
      equipments: [],
      needRoom: true,
      deleted: false,
    });

    const db = createFakeDb({
      treatments: [
        makeTreatment("TRT-1", "Tratamiento Uno", 1),
        makeTreatment("TRT-2", "Tratamiento Dos", 2),
        makeTreatment("TRT-3", "Tratamiento Tres", 3),
        makeTreatment("TRT-4", "Tratamiento Cuatro", 4),
        makeTreatment("TRT-5", "Tratamiento Cinco", 5),
        makeTreatment("TRT-6", "Tratamiento Seis", 6),
      ],
      promotions: [],
      bookingAggregates: [
        { _id: "TRT-6", count: 42 },
        { _id: "TRT-4", count: 18 },
        { _id: "TRT-2", count: 9 },
      ],
    });

    const top = await listMostRequestedTreatments(db, 5, now);
    expect(top.map((t) => t.id)).toEqual(["TRT-6", "TRT-4", "TRT-2", "TRT-1", "TRT-3"]);
  });

  it("samples recent bookings via indexed _id sort and caches popularity counts within TTL", async () => {
    let aggregateCalls = 0;
    let capturedPipeline: unknown[] = [];

    const db = {
      collection(name: string) {
        if (name !== "bookings") throw new Error(`Unexpected collection: ${name}`);
        return {
          aggregate(pipeline: unknown[]) {
            aggregateCalls += 1;
            capturedPipeline = pipeline;
            return {
              toArray: async () => [{ _id: "TRT-47", count: 42 }],
            };
          },
        };
      },
    } as unknown as Db;

    const first = await fetchTopRequestedTreatmentIds(db, 10, { nowMs: 1_000, cacheTtlMs: 5_000 });
    expect(first.get("TRT-47")).toBe(42);
    expect(aggregateCalls).toBe(1);
    expect(capturedPipeline[0]).toEqual({ $sort: { _id: -1 } });
    expect(capturedPipeline[1]).toEqual({ $limit: 1000 });

    const second = await fetchTopRequestedTreatmentIds(db, 10, { nowMs: 2_000, cacheTtlMs: 5_000 });
    expect(second.get("TRT-47")).toBe(42);
    expect(aggregateCalls).toBe(1);

    await fetchTopRequestedTreatmentIds(db, 10, { nowMs: 7_000, cacheTtlMs: 5_000 });
    expect(aggregateCalls).toBe(2);
  });
});
