import { describe, expect, it } from "vitest";
import {
  allocateProRataCents,
  centsToEur,
  eurToCents,
  formatEur,
  formatSpanishInt,
  formatSpanishNumber,
  formatSpanishPercent,
  formatSpanishSignedPercent,
  roundCurrency,
  sumCurrency,
} from "./numbers.js";

describe("Exact currency rounding, minor units & pro-rata conservation", () => {
  it("rounds binary floating-point midpoints symmetrically and normalizes -0 / non-finite", () => {
    expect(roundCurrency(1.005)).toBe(1.01);
    expect(roundCurrency(-1.005)).toBe(-1.01);
    expect(Object.is(roundCurrency(-0.001), 0)).toBe(true);
    expect(Object.is(roundCurrency(-0), 0)).toBe(true);
    expect(roundCurrency(Number.NaN)).toBe(0);
    expect(roundCurrency(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("converts between EUR decimals and integer cents without floating-point drift", () => {
    expect(eurToCents(19.99)).toBe(1999);
    expect(eurToCents(1.005)).toBe(101);
    expect(eurToCents(-1.005)).toBe(-101);
    expect(Object.is(eurToCents(-0.0001), 0)).toBe(true);
    expect(centsToEur(1999)).toBe(19.99);
    expect(Object.is(centsToEur(-0), 0)).toBe(true);
    // 0.1 + 0.2 === 0.30000000000000004 in IEEE 754, exact 0.3 via sumCurrency
    expect(sumCurrency([0.1, 0.2])).toBe(0.3);
    expect(sumCurrency([33.33, 33.33, 33.34])).toBe(100);
  });

  it("conserves exact cents across largest-remainder (Hamilton) pro-rata allocations", () => {
    // 100.00 € (10000 cents) split 3 equal ways -> [3334, 3333, 3333], sum === 10000
    const threeWay = allocateProRataCents(10000, [1, 1, 1]);
    expect(threeWay).toEqual([3334, 3333, 3333]);
    expect(threeWay.reduce((a, b) => a + b, 0)).toBe(10000);

    // Negative expenses conservation
    const negThreeWay = allocateProRataCents(-10000, [1, 1, 1]);
    expect(negThreeWay).toEqual([-3334, -3333, -3333]);
    expect(negThreeWay.reduce((a, b) => a + b, 0)).toBe(-10000);

    // Zero weights and empty arrays
    expect(allocateProRataCents(1000, [0, 0])).toEqual([0, 0]);
    expect(allocateProRataCents(1000, [])).toEqual([]);
  });
});

describe("Spanish number & currency formatters", () => {
  it("groups 4-digit numbers with a thousands dot", () => {
    expect(formatEur(1745.88)).toBe("1.745,88 €");
    expect(formatEur(1000)).toBe("1.000,00 €");
    expect(formatEur(4000)).toBe("4.000,00 €");
    expect(formatEur(12345.67)).toBe("12.345,67 €");
    expect(formatEur(1234567.89)).toBe("1.234.567,89 €");
  });

  it("handles negative, zero, near-zero, and non-finite values", () => {
    expect(formatEur(0)).toBe("0,00 €");
    expect(formatEur(-0)).toBe("0,00 €");
    expect(formatEur(-0.001)).toBe("0,00 €");
    expect(formatEur(-25.5)).toBe("-25,50 €");
    expect(formatEur(-1745.88)).toBe("-1.745,88 €");
    expect(formatEur(Number.NaN)).toBe("0,00 €");
    expect(formatEur(Number.POSITIVE_INFINITY)).toBe("0,00 €");
  });

  it("supports 0 and auto decimals for formatEur", () => {
    expect(formatEur(1745.88, { decimals: 0 })).toBe("1.746 €");
    expect(formatEur(1000, { decimals: 0 })).toBe("1.000 €");
    expect(formatEur(80, { decimals: "auto" })).toBe("80 €");
    expect(formatEur(1200, { decimals: "auto" })).toBe("1.200 €");
    expect(formatEur(1200.001, { decimals: "auto" })).toBe("1.200 €");
    expect(formatEur(54.37, { decimals: "auto" })).toBe("54,37 €");
    expect(formatEur(54.5, { decimals: "auto" })).toBe("54,50 €");
    expect(formatEur(1745.88, { decimals: "auto" })).toBe("1.745,88 €");
  });

  it("formats integers, decimals, and percentages in Spanish style", () => {
    expect(formatSpanishInt(1745)).toBe("1.745");
    expect(formatSpanishInt(999.6)).toBe("1.000");
    expect(
      formatSpanishNumber(1234.5, { minimumFractionDigits: 0, maximumFractionDigits: 1 }),
    ).toBe("1.234,5");
    expect(
      formatSpanishNumber(1234.0, { minimumFractionDigits: 0, maximumFractionDigits: 1 }),
    ).toBe("1.234");
    expect(formatSpanishPercent(12.5)).toBe("12,5%");
    expect(formatSpanishPercent(100, 0)).toBe("100%");
    expect(formatSpanishSignedPercent(12.5)).toBe("+12,5%");
    expect(formatSpanishSignedPercent(-3.2)).toBe("-3,2%");
    expect(formatSpanishSignedPercent(0)).toBe("0,0%");
    expect(formatSpanishSignedPercent(-0.01)).toBe("0,0%");
  });
});
