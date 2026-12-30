import { centsToEur, eurToCents, roundCurrency } from "../formatting/numbers.js";

/** Standard Spanish IVA rates (Ley 37/1992 del IVA): general 21%, reduced 10%, super-reduced 4%, exempt 0%. */
export const SPANISH_VAT_RATES = [21, 10, 4, 0] as const;
export type SpanishVatRate = (typeof SPANISH_VAT_RATES)[number];

export interface InvoiceVatLineAmountInput {
  baseEur: number;
  vatEur: number;
}

export interface InvoiceVatLinesSummary {
  baseEur: number;
  vatEur: number;
  totalEur: number;
}

/** Computes the rounded VAT amount in Euros for a net base and percentage rate. */
export function computeVatLineAmount(baseEur: number, ratePercent: number): number {
  if (!Number.isFinite(baseEur) || !Number.isFinite(ratePercent)) return 0;
  return roundCurrency((baseEur * ratePercent) / 100);
}

/**
 * Estimates the deductible Spanish VAT (IVA incluido) contained in a gross bank payment.
 * For example, 121.00 € gross at 21% IVA contains 21.00 € of recoverable VAT.
 */
export function estimateRecoverableVatFromGross(grossEur: number, vatRatePercent = 21): number {
  if (
    !Number.isFinite(grossEur) ||
    !Number.isFinite(vatRatePercent) ||
    grossEur <= 0 ||
    vatRatePercent <= 0
  ) {
    return 0;
  }
  return roundCurrency(grossEur - grossEur / (1 + vatRatePercent / 100));
}

/**
 * Infers the closest standard Spanish VAT rate (within ±1 percentage point)
 * from an existing net base and VAT amount, defaulting to 21%.
 */
export function inferSpanishVatRate(baseEur: number, vatEur: number | null): SpanishVatRate {
  if (!Number.isFinite(baseEur) || baseEur <= 0 || vatEur === null || !Number.isFinite(vatEur)) {
    return 21;
  }
  const observedRate = Math.round((vatEur / baseEur) * 100);
  return SPANISH_VAT_RATES.find((rate) => Math.abs(observedRate - rate) <= 1) ?? 21;
}

/**
 * Sums multi-rate invoice VAT lines in exact integer cents and derives the net
 * payable total after IRPF withholding: `max(0, sumBase + sumVat - irpfEur)`.
 */
export function summarizeInvoiceVatLines(
  lines: readonly InvoiceVatLineAmountInput[],
  irpfEur = 0,
): InvoiceVatLinesSummary {
  let baseCents = 0;
  let vatCents = 0;
  for (const line of lines) {
    baseCents += eurToCents(line.baseEur);
    vatCents += eurToCents(line.vatEur);
  }
  const irpfCents = eurToCents(irpfEur);
  const totalCents = Math.max(0, baseCents + vatCents - irpfCents);

  return {
    baseEur: centsToEur(baseCents),
    vatEur: centsToEur(vatCents),
    totalEur: centsToEur(totalCents),
  };
}
