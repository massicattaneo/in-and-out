export const VIP_ANNUAL_SPEND_EUR = 1000;
export const VIP_ANNUAL_MIN_VISITS = 12;
export const VIP_ANNUAL_MIN_SPEND_WITH_VISITS_EUR = 600;

export const FREQUENT_ANNUAL_SPEND_EUR = 300;
export const FREQUENT_ANNUAL_MIN_VISITS = 4;

export interface VipThresholds {
  spendOnlyEur: number;
  minVisits: number;
  spendWithVisitsEur: number;
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/**
 * Computes VIP thresholds scaled proportionally to `periodDays` (365 days = full annual thresholds).
 * - Annual (>=330d): >=1,000 € or (>=12 visits & >=600 €)
 * - Quarter (~90d): >=250 € or (>=3 visits & >=150 €)
 * - Month (~30d): >=100 € or (>=2 visits & >=60 €)
 */
export function computeVipThresholdsForPeriod(periodDays: number): VipThresholds {
  const safeDays = Math.max(1, periodDays);
  if (safeDays >= 330) {
    return {
      spendOnlyEur: VIP_ANNUAL_SPEND_EUR,
      minVisits: VIP_ANNUAL_MIN_VISITS,
      spendWithVisitsEur: VIP_ANNUAL_MIN_SPEND_WITH_VISITS_EUR,
    };
  }
  const ratio = safeDays / 365;
  return {
    spendOnlyEur: Math.max(100, roundToStep(VIP_ANNUAL_SPEND_EUR * ratio, 10)),
    minVisits: Math.max(2, Math.round(VIP_ANNUAL_MIN_VISITS * ratio)),
    spendWithVisitsEur: Math.max(60, roundToStep(VIP_ANNUAL_MIN_SPEND_WITH_VISITS_EUR * ratio, 10)),
  };
}

/** Returns true when a client qualifies as VIP for the given visit/spend metrics and period length. */
export function isVipClient(visits: number, spentEur: number, periodDays = 365): boolean {
  const thresholds = computeVipThresholdsForPeriod(periodDays);
  return (
    spentEur >= thresholds.spendOnlyEur ||
    (visits >= thresholds.minVisits && spentEur >= thresholds.spendWithVisitsEur)
  );
}
