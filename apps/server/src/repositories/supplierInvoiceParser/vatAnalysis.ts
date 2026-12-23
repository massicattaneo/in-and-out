import {
  roundCurrency,
  type BbvaVatProfile,
  type SupplierInvoiceExtractionStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import {
  STANDARD_SPANISH_VAT_RATES,
  extractInvoiceDateMs,
  extractInvoiceNumber,
  extractLabeledAmount,
  extractSupplierName,
  extractSupplierNif,
  extractVatRate,
  parseLocalizedAmount,
  type LabeledAmountSpec,
} from "./fieldExtractors.js";
import type { InvoiceFallbackMeta, ParsedSupplierInvoiceData } from "./invoiceTypes.js";

const VAT_PROFILE_BY_RATE: Readonly<Record<number, BbvaVatProfile>> = {
  0: "exempt_0",
  4: "super_reduced_4",
  10: "reduced_10",
};

const BASE_AMOUNT_SPECS: readonly LabeledAmountSpec[] = [
  {
    labelRe:
      /(?:base\s{0,4}imponible|b\.?\s{0,4}imponible|subtotal|importe\s{0,4}neto|total\s{0,4}neto|total\s{0,4}base)/i,
  },
];

const VAT_AMOUNT_SPECS: readonly LabeledAmountSpec[] = [
  {
    labelRe:
      /(?:cuota\s{0,4}i\.?v\.?a\.?|total\s{0,4}i\.?v\.?a\.?|i\.?v\.?a\.?(?:\s{0,4}\(?\d{1,2}(?:[.,]00)?\s{0,2}%\)?)?|total\s{0,4}vat|vat(?:\s{0,4}\(\d{1,2}%\))?)/i,
  },
];

const IRPF_AMOUNT_SPECS: readonly LabeledAmountSpec[] = [
  {
    labelRe:
      /(?:retenci[oó]n(?:\s{0,4}i\.?r\.?p\.?f\.?)?|i\.?r\.?p\.?f\.?)(?:\s{0,4}\(?-?\d{1,2}(?:[.,]00)?\s{0,2}%\)?)?/i,
    stripSign: true,
  },
];

const TOTAL_AMOUNT_SPECS: readonly LabeledAmountSpec[] = [
  {
    labelRe:
      /(?:total\s{0,4}(?:factura|a\s{0,4}pagar|importe|general|documento|eur|€)|importe\s{0,4}total|l[ií]quido\s{0,4}a\s{0,4}pagar|amount\s{0,4}due|grand\s{0,4}total)/i,
  },
  {
    labelRe: /\btotal\b/i,
    requireMultiDigit: true,
  },
];

interface ExtractedInvoiceAmounts {
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  totalEur: number | null;
}

function classifyIrpfVatProfile(irpfEur: number, baseEur: number, text: string): BbvaVatProfile {
  const irpfRatio = irpfEur / baseEur;
  if (irpfRatio >= 0.175 && irpfRatio <= 0.21) return "rent_21_irpf_19";
  if (irpfRatio >= 0.13 && irpfRatio < 0.175) return "professional_21_irpf_15";
  if (/(?:alquiler|arrendamiento|local)/i.test(text)) return "rent_21_irpf_19";
  return "professional_21_irpf_15";
}

function resolveEffectiveVatRate(
  vatRate: number | null,
  baseEur: number | null,
  vatEur: number | null,
): number | null {
  if (vatRate !== null) return vatRate;
  if (baseEur && baseEur > 0 && vatEur !== null) {
    return Math.round((vatEur / baseEur) * 100);
  }
  return null;
}

export function inferVatProfile(args: {
  vatRate: number | null;
  baseEur: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  isIntraEu: boolean;
  text: string;
}): BbvaVatProfile {
  const isReverseCharge =
    args.isIntraEu ||
    /(?:inversi[oó]n\s+del\s+sujeto\s+pasivo|reverse\s+charge|intracomunitari)/i.test(args.text);
  if (isReverseCharge && (args.vatEur === null || args.vatEur === 0)) {
    return "intra_eu_isp";
  }

  if (args.irpfEur && args.irpfEur > 0 && args.baseEur && args.baseEur > 0) {
    return classifyIrpfVatProfile(args.irpfEur, args.baseEur, args.text);
  }

  const effectiveRate = resolveEffectiveVatRate(args.vatRate, args.baseEur, args.vatEur);
  if (effectiveRate !== null && effectiveRate in VAT_PROFILE_BY_RATE) {
    return VAT_PROFILE_BY_RATE[effectiveRate]!;
  }
  return "standard_21";
}

function registerCoherentVatLine(
  byRate: Map<number, { baseEur: number; vatEur: number }>,
  line: SupplierInvoiceVatLine,
): void {
  if (!STANDARD_SPANISH_VAT_RATES.has(line.rate)) return;
  if (line.baseEur <= 0 || line.baseEur > 500_000) return;
  const expectedVat = roundCurrency(line.baseEur * (line.rate / 100));
  // Verify arithmetic coherence (allow small rounding tolerance)
  if (Math.abs(line.vatEur - expectedVat) > Math.max(0.15, line.baseEur * 0.005)) return;
  const prev = byRate.get(line.rate);
  if (!prev || line.baseEur > prev.baseEur) {
    byRate.set(line.rate, {
      baseEur: roundCurrency(line.baseEur),
      vatEur: roundCurrency(line.vatEur),
    });
  }
}

function collectBaseFirstVatLines(
  text: string,
  byRate: Map<number, { baseEur: number; vatEur: number }>,
): void {
  // Pattern A: "Base 21%: 100,00 € IVA: 21,00 €" or "Base Imponible 10% 50,00 Cuota 5,00"
  const baseFirstRe =
    /(?:base(?:[ \t]{0,4}imponible)?|b\.?[ \t]{0,4}imp\.?)[ \t]{0,4}(?:al[ \t]{1,4})?(21|10|4|0)(?:[.,]00)?[ \t]{0,3}%/gi;
  let match: RegExpExecArray | null;
  while ((match = baseFirstRe.exec(text)) !== null) {
    const rate = Number(match[1]);
    const start = match.index + match[0].length;
    const nl = text.indexOf("\n", start);
    const restOfLine = (nl === -1 ? text.slice(start) : text.slice(start, nl)).slice(0, 100);
    const firstMatch = /^[ \t]{0,6}[:.]?[ \t]{0,6}(?:€|eur)?[ \t]{0,6}(\d[\d.,]{0,18})/i.exec(
      restOfLine,
    );
    if (!firstMatch?.[1]) continue;
    const baseEur = parseLocalizedAmount(firstMatch[1]);
    const afterBase = restOfLine.slice(firstMatch[0].length, firstMatch[0].length + 60);
    const secondMatch = /(\d[\d.,]{0,18})/.exec(afterBase);
    const vatEur = secondMatch?.[1] ? parseLocalizedAmount(secondMatch[1]) : null;
    if (baseEur !== null && vatEur !== null) {
      registerCoherentVatLine(byRate, { rate, baseEur, vatEur });
    }
  }
}

function parseRateFirstVatLine(normalizedLine: string): SupplierInvoiceVatLine | null {
  // Case B1: "21%  100,00  21,00" or "IVA 21%  100,00  21,00"
  const match = normalizedLine.match(
    /(?:^|\b)(?:i\.?v\.?a\.? )?(21|10|4|0)(?:[.,]00)? ?% (\d[\d.,]{0,18}) (\d[\d.,]{0,18})/i,
  );
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const baseEur = parseLocalizedAmount(match[2]);
  const vatEur = parseLocalizedAmount(match[3]);
  if (baseEur === null || vatEur === null) return null;
  return { rate: Number(match[1]), baseEur, vatEur };
}

function parseBaseMidRateVatLine(normalizedLine: string): SupplierInvoiceVatLine | null {
  // Case B2: "100,00 €   21%   21,00 €"
  const match = normalizedLine.match(
    /(\d[\d.,]{0,18}) (21|10|4|0)(?:[.,]00)? ?% (\d[\d.,]{0,18})/i,
  );
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const baseEur = parseLocalizedAmount(match[1]);
  const vatEur = parseLocalizedAmount(match[3]);
  if (baseEur === null || vatEur === null) return null;
  return { rate: Number(match[2]), baseEur, vatEur };
}

function parseTabularVatLine(normalizedLine: string): SupplierInvoiceVatLine | null {
  return parseRateFirstVatLine(normalizedLine) ?? parseBaseMidRateVatLine(normalizedLine);
}

function collectTabularVatLines(
  text: string,
  byRate: Map<number, { baseEur: number; vatEur: number }>,
): void {
  // Pattern B: tabular Spanish invoice summary lines, e.g. "21,00%   100,00 €   21,00 €"
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.length > 140) continue;
    const normalizedLine = line.replace(/€|eur/gi, " ").replace(/\s+/g, " ").trim();
    const parsedLine = parseTabularVatLine(normalizedLine);
    if (parsedLine) {
      registerCoherentVatLine(byRate, parsedLine);
    }
  }
}

export function extractMultiVatLines(text: string): SupplierInvoiceVatLine[] {
  const byRate = new Map<number, { baseEur: number; vatEur: number }>();
  collectBaseFirstVatLines(text, byRate);
  collectTabularVatLines(text, byRate);
  return Array.from(byRate.entries())
    .map(([rate, vals]) => ({ rate, baseEur: vals.baseEur, vatEur: vals.vatEur }))
    .sort((a, b) => b.rate - a.rate);
}

function extractRawInvoiceAmounts(trimmed: string): ExtractedInvoiceAmounts {
  return {
    baseEur: extractLabeledAmount(trimmed, BASE_AMOUNT_SPECS),
    vatRate: extractVatRate(trimmed),
    vatEur: extractLabeledAmount(trimmed, VAT_AMOUNT_SPECS),
    irpfEur: extractLabeledAmount(trimmed, IRPF_AMOUNT_SPECS),
    totalEur: extractLabeledAmount(trimmed, TOTAL_AMOUNT_SPECS),
  };
}

function applyMultiVatTotals(
  amounts: ExtractedInvoiceAmounts,
  detectedVatLines: readonly SupplierInvoiceVatLine[],
): ExtractedInvoiceAmounts {
  if (detectedVatLines.length < 2) return amounts;
  const irpfVal = amounts.irpfEur ?? 0;
  const baseEur = roundCurrency(detectedVatLines.reduce((acc, line) => acc + line.baseEur, 0));
  const vatEur = roundCurrency(detectedVatLines.reduce((acc, line) => acc + line.vatEur, 0));
  const totalEur = amounts.totalEur ?? roundCurrency(baseEur + vatEur - irpfVal);
  return { ...amounts, baseEur, vatEur, vatRate: null, totalEur };
}

function inferVatFromBaseAndTotal(
  amounts: ExtractedInvoiceAmounts,
  baseEur: number,
  totalEur: number,
): ExtractedInvoiceAmounts {
  const irpfVal = amounts.irpfEur ?? 0;
  const inferredVat = roundCurrency(totalEur + irpfVal - baseEur);
  if (inferredVat >= 0 && inferredVat <= baseEur * 0.25) {
    return { ...amounts, vatEur: inferredVat };
  }
  return amounts;
}

function inferBaseFromTotalAndRate(
  amounts: ExtractedInvoiceAmounts,
  totalEur: number,
  vatRate: number,
): ExtractedInvoiceAmounts {
  const divisor = 1 + vatRate / 100;
  if ((amounts.irpfEur ?? 0) !== 0 || divisor <= 0) return amounts;
  const inferredBase = roundCurrency(totalEur / divisor);
  return { ...amounts, baseEur: inferredBase, vatEur: roundCurrency(totalEur - inferredBase) };
}

function inferMissingInvoiceAmount(amounts: ExtractedInvoiceAmounts): ExtractedInvoiceAmounts {
  const { baseEur, vatEur, totalEur, vatRate } = amounts;
  if (baseEur !== null && vatEur !== null && totalEur === null) {
    return { ...amounts, totalEur: roundCurrency(baseEur + vatEur - (amounts.irpfEur ?? 0)) };
  }
  if (baseEur !== null && totalEur !== null && vatEur === null) {
    return inferVatFromBaseAndTotal(amounts, baseEur, totalEur);
  }
  if (totalEur !== null && baseEur === null && vatRate !== null) {
    return inferBaseFromTotalAndRate(amounts, totalEur, vatRate);
  }
  return amounts;
}

function inferMissingVatRate(amounts: ExtractedInvoiceAmounts): ExtractedInvoiceAmounts {
  if (amounts.vatRate !== null || !amounts.baseEur || amounts.baseEur <= 0) return amounts;
  if (amounts.vatEur === null) return amounts;
  const pct = Math.round((amounts.vatEur / amounts.baseEur) * 100);
  if (!STANDARD_SPANISH_VAT_RATES.has(pct)) return amounts;
  return { ...amounts, vatRate: pct };
}

function correctMisreadVatPercentage(amounts: ExtractedInvoiceAmounts): ExtractedInvoiceAmounts {
  const { baseEur, vatEur, totalEur, vatRate } = amounts;
  if (baseEur === null || vatEur === null || totalEur === null || vatRate === null) {
    return amounts;
  }
  const irpfVal = amounts.irpfEur ?? 0;
  const expected = roundCurrency(baseEur + vatEur - irpfVal);
  if (Math.abs(expected - totalEur) <= 0.15) return amounts;
  // Sometimes regex picked up a percentage number as vatEur (e.g. 21 instead of actual cuota)
  if (Math.abs(vatEur - vatRate) >= 0.01) return amounts;
  const recalcVat = roundCurrency(baseEur * (vatRate / 100));
  if (Math.abs(roundCurrency(baseEur + recalcVat - irpfVal) - totalEur) <= 0.15) {
    return { ...amounts, vatEur: recalcVat };
  }
  return amounts;
}

function determineTextExtractionStatus(fields: {
  totalEur: number | null;
  baseEur: number | null;
  vatEur: number | null;
  invoiceDateMs: number | null;
  invoiceNumber: string | null;
  supplierNif: string | null;
}): SupplierInvoiceExtractionStatus {
  const hasPositiveTotal = fields.totalEur !== null && fields.totalEur > 0;
  const hasTaxComponent = fields.baseEur !== null || fields.vatEur !== null;
  const hasIdentifier =
    fields.invoiceDateMs !== null || fields.invoiceNumber !== null || fields.supplierNif !== null;

  if (hasPositiveTotal && hasTaxComponent && hasIdentifier) {
    return "parsed";
  }
  if (hasPositiveTotal || fields.supplierNif !== null || fields.invoiceNumber !== null) {
    return "partial";
  }
  return "needs_manual_data";
}

function buildFinalVatLines(
  detectedVatLines: SupplierInvoiceVatLine[],
  amounts: ExtractedInvoiceAmounts,
): SupplierInvoiceVatLine[] {
  if (detectedVatLines.length >= 2) return detectedVatLines;
  if (amounts.baseEur !== null && amounts.vatEur !== null && amounts.vatRate !== null) {
    return [{ rate: amounts.vatRate, baseEur: amounts.baseEur, vatEur: amounts.vatEur }];
  }
  return [];
}

/**
 * Deterministic parser for Spanish and EU supplier invoices extracted as plain text.
 */
export function parseSpanishInvoiceText(
  text: string,
  meta?: InvoiceFallbackMeta,
  pageCount: number | null = null,
): ParsedSupplierInvoiceData {
  const trimmed = text.trim();
  const invoiceDateMs = extractInvoiceDateMs(trimmed);
  const invoiceNumber = extractInvoiceNumber(trimmed);
  const { nif: supplierNif, isIntraEu } = extractSupplierNif(trimmed);
  const supplierName = extractSupplierName(trimmed, meta);
  const detectedVatLines = extractMultiVatLines(trimmed);

  const rawAmounts = extractRawInvoiceAmounts(trimmed);
  const withMultiVat = applyMultiVatTotals(rawAmounts, detectedVatLines);
  const withInferredAmount = inferMissingInvoiceAmount(withMultiVat);
  const withInferredRate = inferMissingVatRate(withInferredAmount);
  const amounts = correctMisreadVatPercentage(withInferredRate);

  const vatProfile = inferVatProfile({
    vatRate: amounts.vatRate,
    baseEur: amounts.baseEur,
    vatEur: amounts.vatEur,
    irpfEur: amounts.irpfEur,
    isIntraEu,
    text: trimmed,
  });

  const extractionStatus = determineTextExtractionStatus({
    totalEur: amounts.totalEur,
    baseEur: amounts.baseEur,
    vatEur: amounts.vatEur,
    invoiceDateMs,
    invoiceNumber,
    supplierNif,
  });

  return {
    extractionStatus,
    invoiceDateMs,
    invoiceNumber,
    supplierName,
    supplierNif,
    baseEur: amounts.baseEur,
    vatRate: amounts.vatRate,
    vatEur: amounts.vatEur,
    irpfEur: amounts.irpfEur,
    totalEur: amounts.totalEur,
    vatProfile,
    vatLines: buildFinalVatLines(detectedVatLines, amounts),
    pageCount,
    rawTextLength: trimmed.length,
    usedAiFallback: false,
  };
}
