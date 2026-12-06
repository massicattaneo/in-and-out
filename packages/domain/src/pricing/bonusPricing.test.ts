import { describe, expect, it } from "vitest";
import type { PublicBonus } from "../schemas/catalog.js";
import { calculateBonusBundlePricing } from "./bonusPricing.js";

const SAMPLE_BONUSES: PublicBonus[] = [
  {
    id: "TAR-25",
    position: 1,
    title: "Hilo Cejas (5 sesiones)",
    description: "5 sesiones de cejas",
    price: 40,
    regularPrice: 50,
    credit: 0,
    totalSessions: 5,
    treatments: [{ id: "TRT-47", quantity: 5 }],
  },
  {
    id: "TAR-28",
    position: 1,
    title: "Hilo Cejas (10 sesiones)",
    description: "10 sesiones de cejas",
    price: 80,
    regularPrice: 100,
    credit: 0,
    totalSessions: 10,
    treatments: [{ id: "TRT-47", quantity: 10 }],
  },
  {
    id: "TAR-2",
    position: 1,
    title: "Hilo Cejas y Labio (5+5 sesiones)",
    description: "5 cejas + 5 labio",
    price: 60,
    regularPrice: 80,
    credit: 0,
    totalSessions: 10,
    treatments: [
      { id: "TRT-47", quantity: 5 },
      { id: "TRT-48", quantity: 5 },
    ],
  },
  {
    id: "TAR-46",
    position: 1,
    title: "Tinte de cejas (5 Sesiones)",
    description: "5 sesiones tinte",
    price: 30,
    regularPrice: 35,
    credit: 0,
    totalSessions: 5,
    treatments: [{ id: "TRT-96", quantity: 5 }],
  },
  {
    id: "TAR-45",
    position: 1,
    title: "Tinte de cejas (10 Sesiones)",
    description: "10 sesiones tinte",
    price: 58,
    regularPrice: 70,
    credit: 0,
    totalSessions: 10,
    treatments: [{ id: "TRT-96", quantity: 10 }],
  },
];

describe("calculateBonusBundlePricing", () => {
  it("applies no discount when quantities do not reach any bonus pack", () => {
    const result = calculateBonusBundlePricing(
      [{ id: "TRT-47", unitPrice: 10, quantity: 4 }],
      SAMPLE_BONUSES,
    );

    expect(result).toEqual({
      originalTotal: 40,
      discount: 0,
      finalTotal: 40,
      appliedBonuses: [],
    });
  });

  it("applies the 10-session pack discount when buying 10 individual threading treatments", () => {
    const result = calculateBonusBundlePricing(
      [{ id: "TRT-47", unitPrice: 10, quantity: 10 }],
      SAMPLE_BONUSES,
    );

    expect(result.originalTotal).toBe(100);
    expect(result.discount).toBe(20);
    expect(result.finalTotal).toBe(80);
    expect(result.appliedBonuses).toEqual([
      {
        bonusId: "TAR-28",
        title: "Hilo Cejas (10 sesiones)",
        quantity: 1,
        regularPrice: 100,
        bundlePrice: 80,
        savings: 20,
      },
    ]);
  });

  it("discounts the matching pack and charges standard price for leftover sessions", () => {
    const result = calculateBonusBundlePricing(
      [{ id: "TRT-47", unitPrice: 10, quantity: 12 }],
      SAMPLE_BONUSES,
    );

    expect(result.originalTotal).toBe(120);
    expect(result.discount).toBe(20);
    expect(result.finalTotal).toBe(100);
  });

  it("picks the highest-saving combination across multi-treatment packs and stacked packs", () => {
    // 5 x TRT-47 (50€) + 5 x TRT-48 (30€) = 80€, TAR-2 gives 60€ (saves 20€ vs TAR-25 saving 10€)
    const combo = calculateBonusBundlePricing(
      [
        { id: "TRT-47", unitPrice: 10, quantity: 5 },
        { id: "TRT-48", unitPrice: 6, quantity: 5 },
      ],
      SAMPLE_BONUSES,
    );

    expect(combo.originalTotal).toBe(80);
    expect(combo.discount).toBe(20);
    expect(combo.finalTotal).toBe(60);
    expect(combo.appliedBonuses.map((b) => b.bonusId)).toEqual(["TAR-2"]);

    // 15 x TRT-96 (105€) -> TAR-45 (10 for 58€) + TAR-46 (5 for 30€) = 88€ (saves 17€)
    const stacked = calculateBonusBundlePricing(
      [{ id: "TRT-96", unitPrice: 7, quantity: 15 }],
      SAMPLE_BONUSES,
    );

    expect(stacked.originalTotal).toBe(105);
    expect(stacked.discount).toBe(17);
    expect(stacked.finalTotal).toBe(88);
    expect(stacked.appliedBonuses.map((b) => b.bonusId)).toEqual(["TAR-45", "TAR-46"]);
  });

  it("never increases total if single-treatment promotional pricing is already cheaper than the pack", () => {
    const result = calculateBonusBundlePricing(
      [{ id: "TRT-47", unitPrice: 7, quantity: 10 }],
      SAMPLE_BONUSES,
    );

    expect(result.originalTotal).toBe(70);
    expect(result.discount).toBe(0);
    expect(result.finalTotal).toBe(70);
    expect(result.appliedBonuses).toEqual([]);
  });
});
