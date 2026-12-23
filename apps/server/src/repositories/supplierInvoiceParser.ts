import {
  roundCurrency,
  type SupplierInvoiceExtractionStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import {
  runInvoiceAiFallback,
  runInvoiceAiFallbackDetailed,
} from "./supplierInvoiceParser/aiFallbackClient.js";
import {
  isPureOcrModel,
  isVisionCapableOllamaModel,
  normalizeOcrTextForParsing,
} from "./supplierInvoiceParser/aiResponseParser.js";
import { parseLocalizedAmount } from "./supplierInvoiceParser/fieldExtractors.js";
import {
  OUR_COMPANY_NIF,
  isInvoiceAiConfigured,
  type InvoiceAiFallbackConfig,
  type InvoiceAiFallbackResult,
  type InvoiceFallbackMeta,
  type ParsedSupplierInvoiceData,
} from "./supplierInvoiceParser/invoiceTypes.js";
import {
  extractTextFromPdfBuffer,
  renderInvoiceToPngBuffers,
} from "./supplierInvoiceParser/pdfRendering.js";
import { inferVatProfile, parseSpanishInvoiceText } from "./supplierInvoiceParser/vatAnalysis.js";

export {
  OUR_COMPANY_NIF,
  extractTextFromPdfBuffer,
  isInvoiceAiConfigured,
  isPureOcrModel,
  isVisionCapableOllamaModel,
  normalizeOcrTextForParsing,
  parseLocalizedAmount,
  parseSpanishInvoiceText,
  renderInvoiceToPngBuffers,
  runInvoiceAiFallback,
  runInvoiceAiFallbackDetailed,
  type InvoiceAiFallbackConfig,
  type InvoiceAiFallbackResult,
  type InvoiceFallbackMeta,
  type ParsedSupplierInvoiceData,
};

export type ExtractedSupplierInvoice = ParsedSupplierInvoiceData;

function preferNonNull<T>(primary: T | null | undefined, fallback: T): T {
  return primary ?? fallback;
}

function resolveMergedTaxAmounts(
  parsed: ParsedSupplierInvoiceData,
  aiFields: Partial<ParsedSupplierInvoiceData>,
): {
  vatLines: SupplierInvoiceVatLine[];
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
} {
  const vatLines =
    aiFields.vatLines && aiFields.vatLines.length > 0 ? aiFields.vatLines : parsed.vatLines;
  if (vatLines.length >= 2) {
    return {
      vatLines,
      baseEur: roundCurrency(vatLines.reduce((acc, line) => acc + line.baseEur, 0)),
      vatRate: null,
      vatEur: roundCurrency(vatLines.reduce((acc, line) => acc + line.vatEur, 0)),
    };
  }
  return {
    vatLines,
    baseEur: preferNonNull(aiFields.baseEur, parsed.baseEur),
    vatRate: preferNonNull(aiFields.vatRate, parsed.vatRate),
    vatEur: preferNonNull(aiFields.vatEur, parsed.vatEur),
  };
}

function resolveMergedExtractionStatus(
  fallbackStatus: SupplierInvoiceExtractionStatus,
  merged: {
    totalEur: number | null;
    baseEur: number | null;
    vatEur: number | null;
    supplierNif: string | null;
    invoiceNumber: string | null;
  },
): SupplierInvoiceExtractionStatus {
  const hasPositiveTotal = merged.totalEur !== null && merged.totalEur > 0;
  if (hasPositiveTotal && (merged.baseEur !== null || merged.vatEur !== null)) {
    return "parsed";
  }
  if (merged.totalEur !== null || merged.supplierNif !== null || merged.invoiceNumber !== null) {
    return "partial";
  }
  return fallbackStatus;
}

function mergeAiFieldsIntoParsedInvoice(
  parsed: ParsedSupplierInvoiceData,
  aiFields: Partial<ParsedSupplierInvoiceData>,
  rawText: string,
): ParsedSupplierInvoiceData {
  const taxAmounts = resolveMergedTaxAmounts(parsed, aiFields);
  const irpfEur = preferNonNull(aiFields.irpfEur, parsed.irpfEur);
  const totalEur = preferNonNull(aiFields.totalEur, parsed.totalEur);
  const invoiceDateMs = preferNonNull(aiFields.invoiceDateMs, parsed.invoiceDateMs);
  const invoiceNumber = preferNonNull(aiFields.invoiceNumber, parsed.invoiceNumber);
  const supplierName = preferNonNull(aiFields.supplierName, parsed.supplierName);
  const supplierNif = preferNonNull(aiFields.supplierNif, parsed.supplierNif);

  const vatProfile = inferVatProfile({
    vatRate: taxAmounts.vatRate,
    baseEur: taxAmounts.baseEur,
    vatEur: taxAmounts.vatEur,
    irpfEur,
    isIntraEu: Boolean(supplierNif && !/^[A-Z]?\d{7,8}[A-Z0-9]?$/.test(supplierNif)),
    text: rawText,
  });

  const extractionStatus = resolveMergedExtractionStatus(parsed.extractionStatus, {
    totalEur,
    baseEur: taxAmounts.baseEur,
    vatEur: taxAmounts.vatEur,
    supplierNif,
    invoiceNumber,
  });

  return {
    ...parsed,
    extractionStatus,
    invoiceDateMs,
    invoiceNumber,
    supplierName,
    supplierNif,
    baseEur: taxAmounts.baseEur,
    vatRate: taxAmounts.vatRate,
    vatEur: taxAmounts.vatEur,
    irpfEur,
    totalEur,
    vatProfile,
    vatLines: taxAmounts.vatLines,
    usedAiFallback: true,
  };
}

/**
 * Full pipeline: `unpdf` text extraction -> deterministic Spanish invoice parser ->
 * optional ENV-gated AI fallback if scanned/unreadable.
 */
export async function extractSupplierInvoiceData(
  pdfBuffer: Buffer,
  options: {
    meta?: InvoiceFallbackMeta;
    aiFallback?: InvoiceAiFallbackConfig;
  } = {},
): Promise<ParsedSupplierInvoiceData> {
  const { text, pageCount } = await extractTextFromPdfBuffer(pdfBuffer);
  const parsed = parseSpanishInvoiceText(text, options.meta, pageCount);

  const shouldTryAi =
    options.aiFallback?.enabled === true &&
    isInvoiceAiConfigured(options.aiFallback) &&
    (parsed.rawTextLength < 40 || parsed.extractionStatus === "needs_manual_data");

  if (!shouldTryAi || !options.aiFallback) {
    return parsed;
  }

  const aiFields = await runInvoiceAiFallback(pdfBuffer, "application/pdf", options.aiFallback);
  if (!aiFields) return parsed;

  return mergeAiFieldsIntoParsedInvoice(parsed, aiFields, text);
}
