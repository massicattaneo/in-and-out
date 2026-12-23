import { describe, expect, it } from "vitest";
import { calculateDesktopTreatmentsTotal } from "./cartPricing.js";

describe("calculateDesktopTreatmentsTotal", () => {
  const treatments = [
    { id: "TRT-1", price: 50 },
    { id: "TRT-2", price: 30 },
  ];

  it("sums standard treatment prices when no promotions or bonus cards apply", () => {
    const res = calculateDesktopTreatmentsTotal({
      treatmentIds: ["TRT-1", "TRT-2"],
      treatments,
      promotions: [],
      bonusCards: [],
      nowMs: 1_000,
    });
    expect(res).toEqual({ total: 80, discount: 0, real: 80 });
  });

  it("applies active bonus card bundle pricing and active promotions picking the best price", () => {
    const res = calculateDesktopTreatmentsTotal({
      treatmentIds: ["TRT-1", "TRT-1"],
      treatments,
      promotions: [
        {
          id: "PROMO-1",
          title: "10% off TRT-1",
          from: 0,
          to: 5_000,
          created: 100,
          discounts: [{ id: "TRT-1", quantity: 1, multiplier: 0.9, operator: "or" }],
        },
      ],
      bonusCards: [
        {
          id: "TAR-1",
          title: "2x TRT-1",
          price: 85,
          from: 0,
          to: 5_000,
          credit: 0,
          treatments: [{ id: "TRT-1", quantity: 2 }],
        },
      ],
      nowMs: 1_000,
    });
    expect(res).toEqual({ total: 100, discount: 15, real: 85 });
  });

  it("handles empty carts, boundary timestamps, and non-terminating bundle ratios without 1-cent drift", () => {
    expect(
      calculateDesktopTreatmentsTotal({
        treatmentIds: [],
        treatments,
        promotions: [],
        bonusCards: [],
        nowMs: 1_000,
      }),
    ).toEqual({ total: 0, discount: 0, real: 0 });

    // 3 * 40 = 120 regular -> 100 fixed bundle price (ratio 100/120 = 0.8333... must stay exact 100.00)
    const exactBundle = calculateDesktopTreatmentsTotal({
      treatmentIds: ["TRT-A", "TRT-A", "TRT-A"],
      treatments: [{ id: "TRT-A", price: 40 }],
      promotions: [],
      bonusCards: [
        {
          id: "TAR-3",
          title: "3x TRT-A",
          price: 100,
          from: 0,
          to: 5_000,
          credit: 0,
          treatments: [{ id: "TRT-A", quantity: 3 }],
        },
      ],
      nowMs: 5_000, // exact inclusive `to` boundary
    });
    expect(exactBundle).toEqual({ total: 120, discount: 20, real: 100 });
    expect(exactBundle.total - exactBundle.discount).toBe(exactBundle.real);

    // Past `to` boundary: bonus card is expired
    const expired = calculateDesktopTreatmentsTotal({
      treatmentIds: ["TRT-A", "TRT-A", "TRT-A"],
      treatments: [{ id: "TRT-A", price: 40 }],
      promotions: [],
      bonusCards: [
        {
          id: "TAR-3",
          title: "3x TRT-A",
          price: 100,
          from: 0,
          to: 5_000,
          credit: 0,
          treatments: [{ id: "TRT-A", quantity: 3 }],
        },
      ],
      nowMs: 5_001,
    });
    expect(expired).toEqual({ total: 120, discount: 0, real: 120 });
  });
});
