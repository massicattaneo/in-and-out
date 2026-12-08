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
});
