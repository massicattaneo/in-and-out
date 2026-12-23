import { roundCurrency, type SupplierInvoiceVatLine } from "@in-and-out/domain";
import { z } from "zod";
import { parseDateSnippet, parseLocalizedAmount } from "./fieldExtractors.js";
import {
  OUR_COMPANY_NIF,
  type InvoiceAiFallbackResult,
  type ParsedSupplierInvoiceData,
} from "./invoiceTypes.js";

const numericLikeSchema = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((val) => {
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    if (typeof val === "string") return parseLocalizedAmount(val);
    return null;
  });

const aiFallbackVatLineSchema = z.object({
  rate: numericLikeSchema,
  baseEur: numericLikeSchema,
  vatEur: numericLikeSchema,
});

const aiFallbackResponseSchema = z.object({
  invoiceDate: z.string().nullable().optional(),
  invoiceNumber: z.union([z.string(), z.number()]).nullable().optional(),
  supplierName: z.string().nullable().optional(),
  supplierNif: z.string().nullable().optional(),
  baseEur: numericLikeSchema,
  vatRate: numericLikeSchema,
  vatEur: numericLikeSchema,
  irpfEur: numericLikeSchema,
  totalEur: numericLikeSchema,
  vatLines: z.array(aiFallbackVatLineSchema).nullable().optional(),
});

type ParsedAiResponsePayload = z.infer<typeof aiFallbackResponseSchema>;

function stripJsonCodeFence(rawText: string): string {
  let cleanedJson = rawText.trim();
  if (cleanedJson.startsWith("```")) {
    cleanedJson = cleanedJson.slice(3);
    if (cleanedJson.slice(0, 4).toLowerCase() === "json") {
      cleanedJson = cleanedJson.slice(4);
    }
    cleanedJson = cleanedJson.trimStart();
  }
  if (cleanedJson.endsWith("```")) {
    cleanedJson = cleanedJson.slice(0, -3).trimEnd();
  }
  return cleanedJson.trim();
}

function roundAbsoluteEur(value: number | null | undefined): number | null {
  return typeof value === "number" ? roundCurrency(Math.abs(value)) : null;
}

function normalizeAiSupplierNif(rawNif: string | null | undefined): string | null {
  if (!rawNif) return null;
  const compact = rawNif.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact === OUR_COMPANY_NIF) return null;
  return rawNif.trim().toUpperCase();
}

function normalizeAiInvoiceNumber(rawNumber: string | number | null | undefined): string | null {
  if (rawNumber === null || rawNumber === undefined) return null;
  return String(rawNumber).trim() || null;
}

function normalizeAiVatLines(
  rawLines: ParsedAiResponsePayload["vatLines"],
): SupplierInvoiceVatLine[] | undefined {
  if (!Array.isArray(rawLines)) return undefined;
  return rawLines
    .filter(
      (line): line is { rate: number; baseEur: number; vatEur: number } =>
        typeof line.rate === "number" &&
        typeof line.baseEur === "number" &&
        typeof line.vatEur === "number",
    )
    .map((line) => ({
      rate: Math.max(0, Math.min(100, line.rate)),
      baseEur: roundCurrency(Math.abs(line.baseEur)),
      vatEur: roundCurrency(Math.abs(line.vatEur)),
    }));
}

function mapAiPayloadToInvoiceFields(
  payload: ParsedAiResponsePayload,
): Partial<ParsedSupplierInvoiceData> {
  return {
    invoiceDateMs: payload.invoiceDate ? parseDateSnippet(payload.invoiceDate) : null,
    invoiceNumber: normalizeAiInvoiceNumber(payload.invoiceNumber),
    supplierName: payload.supplierName?.trim() || null,
    supplierNif: normalizeAiSupplierNif(payload.supplierNif),
    baseEur: roundAbsoluteEur(payload.baseEur),
    vatRate: typeof payload.vatRate === "number" ? payload.vatRate : null,
    vatEur: roundAbsoluteEur(payload.vatEur),
    irpfEur: roundAbsoluteEur(payload.irpfEur),
    totalEur: roundAbsoluteEur(payload.totalEur),
    vatLines: normalizeAiVatLines(payload.vatLines),
    usedAiFallback: true,
  };
}

export function parseAiStructuredJson(
  rawText: string,
  providerLabel: string,
): InvoiceAiFallbackResult {
  const cleanedJson = stripJsonCodeFence(rawText);

  let rawObj: unknown;
  try {
    rawObj = JSON.parse(cleanedJson);
  } catch {
    return { ok: false, error: `${providerLabel} devolvió un JSON no válido.` };
  }
  if (Array.isArray(rawObj)) {
    rawObj = rawObj[0] ?? {};
  }

  const parsed = aiFallbackResponseSchema.safeParse(rawObj);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Formato inesperado de ${providerLabel}: ${parsed.error.issues[0]?.message ?? "invalid schema"}`,
    };
  }

  return { ok: true, data: mapAiPayloadToInvoiceFields(parsed.data) };
}

export function isPureOcrModel(model: string): boolean {
  return /\b(?:glm-ocr|deepseek-ocr|got-ocr|olmocr|dots\.ocr)\b|ocr/i.test(model);
}

export function isVisionCapableOllamaModel(model: string): boolean {
  return (
    isPureOcrModel(model) ||
    /(?:vision|llava|minicpm-v|qwen2\.5-?vl|qwen3-?vl|gemma3|pixtral|moondream|llama3\.2-vision)/i.test(
      model,
    )
  );
}

/**
 * Normalizes OCR output (Markdown tables, HTML tables, bold/italic markers from models like glm-ocr)
 * into clean line-oriented text suitable for `parseSpanishInvoiceText`.
 */
export function normalizeOcrTextForParsing(raw: string): string {
  let text = raw;
  // Convert HTML table cells/rows into spaced columns and line breaks
  text = text
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, "   ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  // Remove Markdown table separator rows like | --- | ---: |
  text = text.replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, "");
  // Convert Markdown pipe separators into column spaces
  text = text.replace(/\|/g, "   ");
  // Strip Markdown bold/italic/heading markers
  text = text.replace(/\*\*|__|`/g, "").replace(/^\s*#{1,6}\s+/gm, "");
  // Collapse excessive horizontal whitespace while preserving line breaks
  text = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]{2,}/g, "  ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
  return text;
}
