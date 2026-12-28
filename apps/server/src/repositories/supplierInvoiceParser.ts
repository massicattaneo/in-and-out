import {
  roundCurrency,
  type BbvaVatProfile,
  type SupplierInvoiceExtractionStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import {
  parseAiStructuredJson,
  parseLocalizedAmount,
} from "./supplierInvoiceParser/aiResponseParser.js";
import { extractInvoiceWithGemini } from "./supplierInvoiceParser/geminiInvoiceExtractor.js";
import {
  OUR_COMPANY_NIF,
  isInvoiceAiConfigured,
  type InvoiceAiConfig,
  type InvoiceAiExtractionResult,
  type InvoiceFallbackMeta,
  type ParsedSupplierInvoiceData,
} from "./supplierInvoiceParser/invoiceTypes.js";

export {
  OUR_COMPANY_NIF,
  extractInvoiceWithGemini,
  isInvoiceAiConfigured,
  parseAiStructuredJson,
  parseLocalizedAmount,
  type InvoiceAiConfig,
  type InvoiceAiExtractionResult,
  type InvoiceFallbackMeta,
  type ParsedSupplierInvoiceData,
};

export type ExtractedSupplierInvoice = ParsedSupplierInvoiceData;

const VAT_RATE_TO_PROFILE: Record<number, BbvaVatProfile> = {
  0: "exempt_0",
  4: "super_reduced_4",
  10: "reduced_10",
  21: "standard_21",
};

interface NormalizedTaxFields {
  vatLines: SupplierInvoiceVatLine[];
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  totalEur: number | null;
}

function isIntraEuExemptInvoice(supplierNif: string | null, vatEur: number | null): boolean {
  if (!supplierNif) return false;
  const isSpanishNif = /^[A-Z]?\d{7,8}[A-Z0-9]?$/.test(supplierNif);
  return !isSpanishNif && (vatEur === null || vatEur === 0);
}

function inferVatProfileFromFields(params: {
  vatRate: number | null;
  baseEur: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  supplierNif: string | null;
}): BbvaVatProfile {
  const { vatRate, baseEur, vatEur, irpfEur, supplierNif } = params;
  if (irpfEur && irpfEur > 0 && baseEur && baseEur > 0) {
    return irpfEur / baseEur >= 0.175 ? "rent_21_irpf_19" : "professional_21_irpf_15";
  }
  if (isIntraEuExemptInvoice(supplierNif, vatEur)) {
    return "intra_eu_isp";
  }
  if (vatRate !== null && vatRate in VAT_RATE_TO_PROFILE) {
    return VAT_RATE_TO_PROFILE[vatRate]!;
  }
  if (vatEur === 0 && baseEur !== null && baseEur > 0) {
    return "exempt_0";
  }
  return "standard_21";
}

function resolveTotalEur(params: {
  aiTotal: number | null | undefined;
  baseEur: number | null;
  vatEur: number | null;
  irpfEur: number | null;
}): number | null {
  if (params.aiTotal !== undefined && params.aiTotal !== null) return params.aiTotal;
  if (params.baseEur === null || params.vatEur === null) return null;
  return roundCurrency(Math.max(0, params.baseEur + params.vatEur - (params.irpfEur ?? 0)));
}

function resolveVatLines(
  rawLines: SupplierInvoiceVatLine[],
  baseEur: number | null,
  vatEur: number | null,
  vatRate: number | null,
): SupplierInvoiceVatLine[] {
  if (rawLines.length > 0) return rawLines;
  if (baseEur !== null && vatEur !== null && vatRate !== null) {
    return [{ rate: vatRate, baseEur, vatEur }];
  }
  return [];
}

function normalizeExtractedTax(aiFields: Partial<ParsedSupplierInvoiceData>): NormalizedTaxFields {
  const rawLines = (aiFields.vatLines ?? []).filter((line) => line.baseEur > 0 || line.vatEur > 0);
  const hasMultiVat = rawLines.length >= 2;
  const baseEur = hasMultiVat
    ? roundCurrency(rawLines.reduce((acc, line) => acc + line.baseEur, 0))
    : (aiFields.baseEur ?? null);
  const vatEur = hasMultiVat
    ? roundCurrency(rawLines.reduce((acc, line) => acc + line.vatEur, 0))
    : (aiFields.vatEur ?? null);
  const vatRate = hasMultiVat ? null : (aiFields.vatRate ?? null);
  const irpfEur = aiFields.irpfEur ?? null;
  const totalEur = resolveTotalEur({ aiTotal: aiFields.totalEur, baseEur, vatEur, irpfEur });
  const vatLines = resolveVatLines(rawLines, baseEur, vatEur, vatRate);

  return { vatLines, baseEur, vatRate, vatEur, irpfEur, totalEur };
}

function resolveExtractionStatus(fields: {
  totalEur: number | null;
  baseEur: number | null;
  vatEur: number | null;
  supplierNif: string | null;
  invoiceNumber: string | null;
}): SupplierInvoiceExtractionStatus {
  const hasPositiveTotal = fields.totalEur !== null && fields.totalEur > 0;
  if (hasPositiveTotal && (fields.baseEur !== null || fields.vatEur !== null)) {
    return "parsed";
  }
  if (fields.totalEur !== null || fields.supplierNif !== null || fields.invoiceNumber !== null) {
    return "partial";
  }
  return "needs_manual_data";
}

function buildEmptyExtraction(meta?: InvoiceFallbackMeta): ParsedSupplierInvoiceData {
  return {
    extractionStatus: "needs_manual_data",
    invoiceDateMs: meta?.emailDateMs ?? null,
    invoiceNumber: null,
    supplierName: meta?.fromName?.trim() || null,
    supplierNif: null,
    baseEur: null,
    vatRate: null,
    vatEur: null,
    irpfEur: null,
    totalEur: null,
    vatProfile: "standard_21",
    vatLines: [],
    pageCount: null,
  };
}

function buildParsedInvoiceFromAi(
  aiFields: Partial<ParsedSupplierInvoiceData>,
  meta?: InvoiceFallbackMeta,
): ParsedSupplierInvoiceData {
  const tax = normalizeExtractedTax(aiFields);
  const supplierName = aiFields.supplierName ?? (meta?.fromName?.trim() || null);
  const supplierNif = aiFields.supplierNif ?? null;
  const invoiceNumber = aiFields.invoiceNumber ?? null;
  const invoiceDateMs = aiFields.invoiceDateMs ?? meta?.emailDateMs ?? null;

  return {
    extractionStatus: resolveExtractionStatus({
      totalEur: tax.totalEur,
      baseEur: tax.baseEur,
      vatEur: tax.vatEur,
      supplierNif,
      invoiceNumber,
    }),
    invoiceDateMs,
    invoiceNumber,
    supplierName,
    supplierNif,
    baseEur: tax.baseEur,
    vatRate: tax.vatRate,
    vatEur: tax.vatEur,
    irpfEur: tax.irpfEur,
    totalEur: tax.totalEur,
    vatProfile: inferVatProfileFromFields({
      vatRate: tax.vatRate,
      baseEur: tax.baseEur,
      vatEur: tax.vatEur,
      irpfEur: tax.irpfEur,
      supplierNif,
    }),
    vatLines: tax.vatLines,
    pageCount: null,
  };
}

/**
 * Always-AI supplier invoice extraction using Gemini directly on the uploaded PDF/image buffer.
 */
export async function extractSupplierInvoiceData(
  fileBuffer: Buffer,
  options: {
    mimeType?: string;
    meta?: InvoiceFallbackMeta;
    aiConfig?: InvoiceAiConfig;
  } = {},
): Promise<ParsedSupplierInvoiceData> {
  if (!isInvoiceAiConfigured(options.aiConfig) || !options.aiConfig) {
    return buildEmptyExtraction(options.meta);
  }

  const aiResult = await extractInvoiceWithGemini(
    fileBuffer,
    options.mimeType ?? "application/pdf",
    options.aiConfig,
  );
  if (!aiResult.ok) {
    return buildEmptyExtraction(options.meta);
  }

  return buildParsedInvoiceFromAi(aiResult.data, options.meta);
}
