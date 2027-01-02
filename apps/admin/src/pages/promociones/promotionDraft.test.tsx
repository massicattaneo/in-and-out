import type { AdminPromotionTargetOption } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import {
  calculateEstimatedDiscount,
  calculateEstimatedTotal,
  computeDiscountedUnitPrice,
  computeDiscountPercent,
  computeMultiplierFromDiscountedPrice,
} from "./promotionDraft";

describe("promotionDraft discounted price helpers", () => {
  it("converts exact promo prices to multipliers that round back to exact euros", () => {
    const lashMultiplier = computeMultiplierFromDiscountedPrice(55, 45);
    expect(computeDiscountedUnitPrice(55, lashMultiplier)).toBe(45);
    expect(computeDiscountPercent(lashMultiplier)).toBe(18);

    const collagenMultiplier = computeMultiplierFromDiscountedPrice(70, 60);
    expect(computeDiscountedUnitPrice(70, collagenMultiplier)).toBe(60);
    expect(computeDiscountPercent(collagenMultiplier)).toBe(14);

    const decimalMultiplier = computeMultiplierFromDiscountedPrice(55, 44.5);
    expect(computeDiscountedUnitPrice(55, decimalMultiplier)).toBe(44.5);
  });

  it("handles zero price, clamping at 10x, and invalid base prices safely", () => {
    expect(computeMultiplierFromDiscountedPrice(55, 0)).toBe(0);
    expect(computeDiscountPercent(0)).toBe(100);
    expect(computeMultiplierFromDiscountedPrice(55, -10)).toBe(0);
    expect(computeMultiplierFromDiscountedPrice(55, 1000)).toBe(10);
    expect(computeMultiplierFromDiscountedPrice(0, 45)).toBe(1);
    expect(computeMultiplierFromDiscountedPrice(55, Number.NaN)).toBe(1);
    expect(computeDiscountPercent(1)).toBe(0);
    expect(computeDiscountPercent(1.2)).toBe(0);
  });

  it("computes exact estimated total and discount for single and multi-quantity promo items", () => {
    const targets: AdminPromotionTargetOption[] = [
      {
        id: "TRT-80",
        kind: "treatment",
        groupLabel: "Tratamientos",
        label: "Beauty: Laminado de pestañas con queratina",
        price: 55,
      },
    ];
    const multiplier = computeMultiplierFromDiscountedPrice(55, 45);
    expect(
      calculateEstimatedTotal(targets, [
        { id: "TRT-80", quantity: 1, multiplier, operator: "and" },
      ]),
    ).toBe(45);
    expect(
      calculateEstimatedTotal(targets, [
        { id: "TRT-80", quantity: 2, multiplier, operator: "and" },
      ]),
    ).toBe(90);
    expect(
      calculateEstimatedDiscount(targets, [
        { id: "TRT-80", quantity: 1, multiplier, operator: "and" },
      ]),
    ).toEqual({ amountEur: 10, percent: 18 });
    expect(
      calculateEstimatedDiscount(targets, [
        { id: "TRT-80", quantity: 2, multiplier, operator: "and" },
      ]),
    ).toEqual({ amountEur: 20, percent: 18 });
    expect(
      calculateEstimatedDiscount(targets, [
        { id: "TRT-80", quantity: 1, multiplier: 1, operator: "and" },
      ]),
    ).toEqual({ amountEur: 0, percent: 0 });
  });
});
