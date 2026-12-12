import { describe, expect, it } from "vitest";
import {
  formatEur,
  formatSpanishInt,
  formatSpanishNumber,
  formatSpanishPercent,
  formatSpanishSignedPercent,
} from "./numbers.js";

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
