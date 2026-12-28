import { describe, expect, it } from "vitest";
import { computeVipThresholdsForPeriod, isVipClient } from "./clientLoyalty.js";

describe("clientLoyalty", () => {
  it("computes annual, quarterly, and monthly VIP thresholds", () => {
    expect(computeVipThresholdsForPeriod(365)).toEqual({
      spendOnlyEur: 1000,
      minVisits: 12,
      spendWithVisitsEur: 600,
    });
    expect(computeVipThresholdsForPeriod(90)).toEqual({
      spendOnlyEur: 250,
      minVisits: 3,
      spendWithVisitsEur: 150,
    });
    expect(computeVipThresholdsForPeriod(30)).toEqual({
      spendOnlyEur: 100,
      minVisits: 2,
      spendWithVisitsEur: 60,
    });
  });

  it("classifies annual VIPs strictly by high spend or high frequency + meaningful spend", () => {
    // Low-ticket frequent eyebrow client (12 visits * 18€ = 216€) -> NOT VIP
    expect(isVipClient(12, 216, 365)).toBe(false);
    // Old threshold (5 visits / 400€) -> NOT VIP over a full year
    expect(isVipClient(5, 400, 365)).toBe(false);
    // High-frequency loyal client with meaningful spend -> VIP
    expect(isVipClient(12, 600, 365)).toBe(true);
    // High-spend client with fewer visits -> VIP
    expect(isVipClient(4, 1050, 365)).toBe(true);
  });

  it("scales VIP classification to shorter periods (e.g. 30-day month)", () => {
    expect(isVipClient(2, 50, 30)).toBe(false);
    expect(isVipClient(2, 60, 30)).toBe(true);
    expect(isVipClient(1, 100, 30)).toBe(true);
  });
});
