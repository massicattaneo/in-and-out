import {
  normalizeHttpUrl,
  normalizeSupplierEmail,
  normalizeSupplierPhone,
  normalizeWhatsappNumber,
  roundCurrency,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { z } from "zod";
import {
  OUR_COMPANY_NIF,
  type InvoiceAiExtractionResult,
  type ParsedSupplierInvoiceData,
} from "./invoiceTypes.js";

const SPANISH_MONTHS: Record<string, number> = {
  enero: 0,
  ene: 0,
  febrero: 1,
  feb: 1,
  marzo: 2,
  mar: 2,
  abril: 3,
  abr: 3,
  mayo: 4,
  may: 4,
  junio: 5,
  jun: 5,
  julio: 6,
  jul: 6,
  agosto: 7,
  ago: 7,
  septiembre: 8,
  sep: 8,
  sept: 8,
  octubre: 9,
  oct: 9,
  noviembre: 10,
  nov: 10,
  diciembre: 11,
  dic: 11,
};

/**
 * Parses a localized European/English monetary amount string into a positive finite number.
 * Examples: "1.234,56" -> 1234.56, "1,234.56" -> 1234.56, "193,60" -> 193.6, "45.00" -> 45.
 */
export function parseLocalizedAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/[^\d.,-]/g, "")
    .replace(/^-+/, "-")
    .trim();
  if (!cleaned || !/\d/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    const afterDot = cleaned.slice(lastDot + 1);
    if (lastComma === -1 && afterDot.length === 3 && cleaned.indexOf(".") === lastDot) {
      normalized = cleaned.replace(/\./g, "");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? Math.abs(roundCurrency(value)) : null;
}

function buildUtcMiddayMs(year: number, monthIndex: number, day: number): number | null {
  if (year < 2015 || year > 2100) return null;
  if (monthIndex < 0 || monthIndex > 11) return null;
  if (day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, monthIndex, day, 12, 0, 0));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== monthIndex ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.getTime();
}

export function parseDateSnippet(snippet: string): number | null {
  const ymd = snippet.match(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/);
  if (ymd) {
    const ms = buildUtcMiddayMs(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (ms !== null) return ms;
  }

  const dmy = snippet.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const ms = buildUtcMiddayMs(year, Number(dmy[2]) - 1, Number(dmy[1]));
    if (ms !== null) return ms;
  }

  const textDate = snippet
    .toLowerCase()
    .match(/\b(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+)?(20\d{2})\b/);
  if (textDate && textDate[2]) {
    const monthIndex = SPANISH_MONTHS[textDate[2]];
    if (monthIndex !== undefined) {
      const ms = buildUtcMiddayMs(Number(textDate[3]), monthIndex, Number(textDate[1]));
      if (ms !== null) return ms;
    }
  }

  return null;
}

const numericLikeSchema = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((val) => {
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    if (typeof val === "string") return parseLocalizedAmount(val);
    return null;
  });

const aiVatLineSchema = z.object({
  rate: numericLikeSchema,
  baseEur: numericLikeSchema,
  vatEur: numericLikeSchema,
});

const aiResponseSchema = z.object({
  invoiceDate: z.string().nullable().optional(),
  invoiceNumber: z.union([z.string(), z.number()]).nullable().optional(),
  supplierName: z.string().nullable().optional(),
  supplierNif: z.string().nullable().optional(),
  supplierEmail: z.string().nullable().optional(),
  supplierPhone: z.string().nullable().optional(),
  supplierWhatsapp: z.string().nullable().optional(),
  supplierWebsite: z.string().nullable().optional(),
  baseEur: numericLikeSchema,
  vatRate: numericLikeSchema,
  vatEur: numericLikeSchema,
  irpfEur: numericLikeSchema,
  totalEur: numericLikeSchema,
  vatLines: z.array(aiVatLineSchema).nullable().optional(),
});

type ParsedAiResponsePayload = z.infer<typeof aiResponseSchema>;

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
    supplierEmail: normalizeSupplierEmail(payload.supplierEmail),
    supplierPhone: normalizeSupplierPhone(payload.supplierPhone),
    supplierWhatsapp: normalizeWhatsappNumber(payload.supplierWhatsapp),
    supplierWebsite: normalizeHttpUrl(payload.supplierWebsite),
    baseEur: roundAbsoluteEur(payload.baseEur),
    vatRate: typeof payload.vatRate === "number" ? payload.vatRate : null,
    vatEur: roundAbsoluteEur(payload.vatEur),
    irpfEur: roundAbsoluteEur(payload.irpfEur),
    totalEur: roundAbsoluteEur(payload.totalEur),
    vatLines: normalizeAiVatLines(payload.vatLines),
  };
}

export function parseAiStructuredJson(
  rawText: string,
  providerLabel = "Gemini",
): InvoiceAiExtractionResult {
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

  const parsed = aiResponseSchema.safeParse(rawObj);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Formato inesperado de ${providerLabel}: ${parsed.error.issues[0]?.message ?? "invalid schema"}`,
    };
  }

  return { ok: true, data: mapAiPayloadToInvoiceFields(parsed.data) };
}
