import { describe, expect, it } from "vitest";
import {
  computeVatLineAmount,
  estimateRecoverableVatFromGross,
  inferSpanishVatRate,
  SPANISH_VAT_RATES,
  summarizeInvoiceVatLines,
} from "./vatMath.js";

describe("vatMath — Spanish invoice VAT lines", () => {
  it("computes rounded VAT amounts and infers standard Spanish rates", () => {
    expect(SPANISH_VAT_RATES).toEqual([21, 10, 4, 0]);
    expect(computeVatLineAmount(100, 21)).toBe(21);
    expect(computeVatLineAmount(33.33, 21)).toBe(7);
    expect(inferSpanishVatRate(100, 21)).toBe(21);
    expect(inferSpanishVatRate(100, 10)).toBe(10);
    expect(inferSpanishVatRate(100, 4)).toBe(4);
    expect(inferSpanishVatRate(100, 0)).toBe(0);
    expect(inferSpanishVatRate(0, 0)).toBe(21);
    expect(estimateRecoverableVatFromGross(121)).toBe(21);
    expect(estimateRecoverableVatFromGross(2566.14)).toBe(445.36);
    expect(estimateRecoverableVatFromGross(110, 10)).toBe(10);
    expect(estimateRecoverableVatFromGross(0)).toBe(0);
    expect(estimateRecoverableVatFromGross(-50)).toBe(0);
  });

  it("sums multi-rate lines in integer cents and subtracts IRPF withholding without drift", () => {
    const summary = summarizeInvoiceVatLines(
      [
        { baseEur: 33.33, vatEur: 7 },
        { baseEur: 33.33, vatEur: 3.33 },
        { baseEur: 33.34, vatEur: 1.33 },
      ],
      15,
    );
    expect(summary).toEqual({
      baseEur: 100,
      vatEur: 11.66,
      totalEur: 96.66,
    });
  });
});
