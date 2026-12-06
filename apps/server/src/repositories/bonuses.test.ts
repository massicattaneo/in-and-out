import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { listPublicBonuses } from "./bonuses.js";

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

function createFakeDb(collections: { bonusCards: unknown[]; treatments: unknown[] }): Db {
  return {
    collection(name: string) {
      if (name === "bonusCards") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.bonusCards.filter((doc) =>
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

      if (name === "treatments") {
        return {
          find(filter: Record<string, unknown>) {
            const matched = collections.treatments.filter((doc) =>
              matchesFilter(doc as Record<string, unknown>, filter),
            );
            return {
              toArray: async () => matched,
            };
          },
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("bonuses repository", () => {
  it("filters deleted/expired/gift-only bonusCards, enriches treatment info, and computes savings", async () => {
    const now = Date.UTC(2026, 11, 6);
    const db = createFakeDb({
      bonusCards: [
        {
          _id: "641f447be6e56816dae571f4",
          id: "TAR-1",
          position: 1,
          title: "Tarjeta regalo",
          description: "Cheque regalo genérico",
          price: 50,
          from: now - 86_400_000,
          to: now + 86_400_000,
          credit: 50,
          treatments: [],
          deleted: false,
        },
        {
          _id: "641f447be6e56816dae57200",
          id: "TAR-25",
          position: 1,
          title: "Hilo Cejas (5 sesiones)",
          description: "Bono de cinco sesiones de depilación con hilo.",
          translations: {
            en: {
              title: "Eyebrow Threading (5 sessions)",
              description: "Pack of five eyebrow threading sessions.",
            },
          },
          price: 40,
          from: now - 86_400_000,
          to: now + 86_400_000,
          credit: 0,
          treatments: [{ id: "TRT-47", quantity: 5 }],
          deleted: false,
        },
        {
          _id: "69297ce5443d310027a5cb95",
          id: "TAR-52",
          position: 2,
          title: "Ritual Kobido (10 sesiones)",
          description: "<p>Diez encuentros Kobido.</p>",
          price: 500,
          from: now - 86_400_000,
          to: now + 86_400_000,
          credit: 0,
          treatments: [{ id: "TRT-111", quantity: 10 }],
          deleted: false,
        },
        {
          _id: "641f447be6e56816dae571f8",
          id: "TAR-14",
          position: 1,
          title: "Bono eliminado",
          description: "",
          price: 100,
          from: now - 86_400_000,
          to: now + 86_400_000,
          credit: 0,
          treatments: [{ id: "TRT-47", quantity: 10 }],
          deleted: true,
        },
        {
          _id: "641f447be6e56816dae571f9",
          id: "TAR-10",
          position: 1,
          title: "Bono caducado",
          description: "",
          price: 100,
          from: now - 200_000,
          to: now - 100_000,
          credit: 0,
          treatments: [{ id: "TRT-47", quantity: 10 }],
          deleted: false,
        },
      ],
      treatments: [
        {
          _id: "641f447ae6e56816dae570cd",
          id: "TRT-47",
          type: "Depilación con Hilo",
          title: "Diseño y depilación de cejas",
          price: 10,
          position: 1,
          photo: "",
          description: "Diseño de cejas",
          translations: {
            en: {
              type: "Threading",
              title: "Eyebrow Shaping & Threading",
              description: "Eyebrow threading",
            },
          },
          canBookOnline: true,
          creation: 1511391600000,
          active: true,
          averageDuration: 20,
          equipments: [],
          needRoom: false,
          deleted: false,
        },
        {
          _id: "641f447ae6e56816dae570ce",
          id: "TRT-111",
          type: "Faciales",
          title: "Ritual Kobido",
          price: 50,
          position: 2,
          photo: "/uploads/kobido.png",
          description: "Masaje facial",
          canBookOnline: true,
          creation: 1511391600000,
          active: true,
          averageDuration: 60,
          equipments: [],
          needRoom: true,
          deleted: false,
        },
      ],
    });

    const result = await listPublicBonuses(db, now);

    expect(result).toHaveLength(2);
    expect(result.map((b) => b.id)).toEqual(["TAR-25", "TAR-52"]);
    expect(result[0]).toEqual({
      id: "TAR-25",
      position: 1,
      title: "Hilo Cejas (5 sesiones)",
      description: "Bono de cinco sesiones de depilación con hilo.",
      translations: {
        en: {
          title: "Eyebrow Threading (5 sessions)",
          description: "Pack of five eyebrow threading sessions.",
        },
      },
      price: 40,
      regularPrice: 50,
      credit: 0,
      totalSessions: 5,
      treatments: [
        {
          id: "TRT-47",
          quantity: 5,
          title: "Diseño y depilación de cejas",
          type: "Depilación con Hilo",
          price: 10,
          photo: "",
          averageDuration: 20,
          translations: {
            en: {
              type: "Threading",
              title: "Eyebrow Shaping & Threading",
              description: "Eyebrow threading",
            },
          },
        },
      ],
    });
    expect(result[1]?.regularPrice).toBeUndefined();
    expect(result[1]?.totalSessions).toBe(10);
  });
});
