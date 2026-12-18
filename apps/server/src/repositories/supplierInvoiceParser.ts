import {
  stripTrailingSlashes,
  type BbvaVatProfile,
  type SupplierInvoiceExtractionStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { execFile } from "child_process";
import { randomBytes } from "crypto";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { extractImages, extractText, getDocumentProxy } from "unpdf";
import { promisify } from "util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export const OUR_COMPANY_NIF = "B93140986";

export interface InvoiceFallbackMeta {
  fromName?: string;
  fromEmail?: string;
  subject?: string;
  emailDateMs?: number;
}

export interface InvoiceAiFallbackConfig {
  enabled: boolean;
  provider?: "gemini" | "ollama";
  apiKey?: string;
  model?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  ollamaStructuringModel?: string;
}

export function isInvoiceAiConfigured(config?: InvoiceAiFallbackConfig): boolean {
  if (!config) return false;
  const provider =
    config.provider ?? (config.ollamaBaseUrl && !config.apiKey ? "ollama" : "gemini");
  if (provider === "ollama") return Boolean(config.ollamaBaseUrl);
  return Boolean(config.apiKey);
}

export interface ParsedSupplierInvoiceData {
  extractionStatus: SupplierInvoiceExtractionStatus;
  invoiceDateMs: number | null;
  invoiceNumber: string | null;
  supplierName: string | null;
  supplierNif: string | null;
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  totalEur: number | null;
  vatProfile: BbvaVatProfile;
  vatLines: SupplierInvoiceVatLine[];
  pageCount: number | null;
  rawTextLength: number;
  usedAiFallback: boolean;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Parses a localized European/English monetary amount string into a finite number.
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
    // European format: 1.234,56
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    // Check if single dot with 3 trailing digits like 1.234 (thousands) vs 12.34 (decimal)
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
  return Number.isFinite(value) ? Math.abs(round2(value)) : null;
}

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

function buildUtcMiddayMs(year: number, monthIndex: number, day: number): number | null {
  if (year < 2015 || year > 2100) return null;
  if (monthIndex < 0 || monthIndex > 11) return null;
  if (day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, monthIndex, day, 12, 0, 0));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== monthIndex || d.getUTCDate() !== day) {
    return null;
  }
  return d.getTime();
}

function parseDateSnippet(snippet: string): number | null {
  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = snippet.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const ms = buildUtcMiddayMs(year, month, day);
    if (ms !== null) return ms;
  }

  // YYYY-MM-DD
  const ymd = snippet.match(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/);
  if (ymd) {
    const ms = buildUtcMiddayMs(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (ms !== null) return ms;
  }

  // "15 de marzo de 2026"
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

function extractInvoiceDateMs(text: string): number | null {
  const labelRe =
    /(?:fecha(?:[ \t]{1,4}de)?[ \t]{1,4}(?:factura|emisi[oó]n|documento|expedici[oó]n)|fecha|invoice[ \t]{1,4}date|issue[ \t]{1,4}date|date)/gi;
  let match: RegExpExecArray | null;
  while ((match = labelRe.exec(text)) !== null) {
    const start = match.index + match[0].length;
    const nl = text.indexOf("\n", start);
    const rest = (nl === -1 ? text.slice(start) : text.slice(start, nl)).trimStart();
    const afterSep =
      rest.startsWith(":") || rest.startsWith(".") ? rest.slice(1).trimStart() : rest;
    const snippet = afterSep.slice(0, 40);
    if (snippet.length < 6) continue;
    const parsed = parseDateSnippet(snippet);
    if (parsed !== null) return parsed;
  }

  // Fallback: first plausible date in the top 1500 chars
  return parseDateSnippet(text.slice(0, 1500));
}

function extractInvoiceNumber(text: string): string | null {
  const labelRe =
    /(?:n[º°.]?[ \t]{0,3}(?:de[ \t]{1,3})?factura|factura[ \t]{0,3}(?:n[º°.]?|num(?:ero)?\.?)|fra\.?(?:[ \t]{0,3}n[º°.]?)?|invoice[ \t]{0,3}(?:no\.?|number|#)|recibo[ \t]{0,3}n[º°.]?)/gi;
  let match: RegExpExecArray | null;
  while ((match = labelRe.exec(text)) !== null) {
    let cursor = match.index + match[0].length;
    while (cursor < text.length && /\s/.test(text[cursor]!)) cursor += 1;
    if (
      cursor < text.length &&
      (text[cursor] === ":" || text[cursor] === "#" || text[cursor] === "-")
    ) {
      cursor += 1;
      while (cursor < text.length && /\s/.test(text[cursor]!)) cursor += 1;
    }
    const numMatch = /^([A-Z0-9][A-Z0-9/_-]{2,30})/i.exec(text.slice(cursor, cursor + 35));
    if (!numMatch?.[1]) continue;
    const candidate = numMatch[1].trim().replace(/[.,;:]$/, "");
    // Reject pure dates or common Spanish words
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(candidate)) continue;
    if (/^(FECHA|TOTAL|BASE|IVA|NIF|CIF|EUR|CLIENTE|CONCEPTO)$/i.test(candidate)) continue;
    if (!/\d/.test(candidate)) continue;
    return candidate;
  }
  return null;
}

function extractSupplierNif(text: string): { nif: string | null; isIntraEu: boolean } {
  const normalized = text.toUpperCase();
  const candidates: Array<{ nif: string; isIntraEu: boolean }> = [];

  // Spanish CIF/NIF/NIE (optionally prefixed with ES)
  const esRegex = /\b(?:ES[-\s]?)?([ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]|\d{8}[A-Z]|[XYZ]\d{7}[A-Z])\b/g;
  let m: RegExpExecArray | null;
  while ((m = esRegex.exec(normalized)) !== null) {
    if (!m[1]) continue;
    const clean = m[1].replace(/[-\s]/g, "");
    if (clean === OUR_COMPANY_NIF) continue;
    candidates.push({ nif: clean, isIntraEu: false });
  }

  // Intra-EU VAT numbers (non-ES)
  const euRegex =
    /\b((?:IE\d{7}[A-Z]{1,2})|(?:LU\d{8})|(?:DE\d{9})|(?:FR[A-Z0-9]{2}\d{9})|(?:NL\d{9}B\d{2})|(?:IT\d{11})|(?:BE0?\d{9})|(?:PT\d{9})|(?:AT U?\d{8}))\b/g;
  while ((m = euRegex.exec(normalized)) !== null) {
    if (!m[1]) continue;
    const clean = m[1].replace(/[-\s]/g, "");
    candidates.push({ nif: clean, isIntraEu: true });
  }

  const firstCandidate = candidates[0];
  if (!firstCandidate) return { nif: null, isIntraEu: false };
  // Prefer EU VAT if reverse charge or no ES candidate, otherwise first valid non-ours NIF
  const firstEs = candidates.find((c) => !c.isIntraEu);
  const firstEu = candidates.find((c) => c.isIntraEu);
  if (firstEu && !firstEs) return firstEu;
  return firstEs ?? firstCandidate;
}

interface LabeledAmountSpec {
  labelRe: RegExp;
  stripSign?: boolean;
  requireMultiDigit?: boolean;
}

function extractAmountAfterLabel(
  text: string,
  startIndex: number,
  spec: LabeledAmountSpec,
): number | null {
  let rest = text.slice(startIndex, startIndex + 40).trimStart();
  if (rest.startsWith(":") || rest.startsWith(".")) {
    rest = rest.slice(1).trimStart();
  }
  if (rest.startsWith("€")) {
    rest = rest.slice(1).trimStart();
  } else if (rest.slice(0, 3).toLowerCase() === "eur") {
    rest = rest.slice(3).trimStart();
  }
  if (spec.stripSign && rest.startsWith("-")) {
    rest = rest.slice(1).trimStart();
  }
  const numMatch = spec.stripSign
    ? /^(\d[\d.,]{0,18})/.exec(rest)
    : /^(-?\d[\d.,]{0,18})/.exec(rest);
  if (!numMatch?.[1]) return null;
  let rawNum = numMatch[1];
  while (rawNum.endsWith(".") || rawNum.endsWith(",")) {
    rawNum = rawNum.slice(0, -1);
  }
  if (!rawNum) return null;
  if (spec.requireMultiDigit) {
    const unsigned = rawNum.startsWith("-") ? rawNum.slice(1) : rawNum;
    if (unsigned.length < 2) return null;
  }
  return parseLocalizedAmount(rawNum);
}

function extractLabeledAmount(text: string, specs: readonly LabeledAmountSpec[]): number | null {
  for (const spec of specs) {
    const flags = spec.labelRe.flags.includes("g") ? spec.labelRe.flags : `${spec.labelRe.flags}g`;
    const re = new RegExp(spec.labelRe.source, flags);
    let lastValid: number | null = null;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const amount = extractAmountAfterLabel(text, m.index + m[0].length, spec);
      if (amount !== null && amount >= 0 && amount < 500_000) {
        lastValid = amount;
      }
    }
    if (lastValid !== null) return lastValid;
  }
  return null;
}

function extractVatRate(text: string): number | null {
  if (/(?:inversi[oó]n\s+del\s+sujeto\s+pasivo|reverse\s+charge|intracomunitari)/i.test(text)) {
    return 0;
  }
  const explicit = text.match(/(?:i\.?v\.?a\.?|vat)[:(\s]{0,12}(\d{1,2})(?:[.,]00)?\s{0,4}%/i);
  if (explicit) {
    const rate = Number(explicit[1]);
    if (rate === 21 || rate === 10 || rate === 4 || rate === 0) return rate;
  }
  const percentBeforeIva = text.match(/(\d{1,2})(?:[.,]00)?\s*%\s*(?:de\s*)?(?:i\.?v\.?a\.?|vat)/i);
  if (percentBeforeIva) {
    const rate = Number(percentBeforeIva[1]);
    if (rate === 21 || rate === 10 || rate === 4 || rate === 0) return rate;
  }
  if (/\bexent[oa]\s+de\s+iva\b|\biva\s+exento\b/i.test(text)) {
    return 0;
  }
  return null;
}

function cleanSupplierNameFromMeta(meta?: InvoiceFallbackMeta): string | null {
  if (meta?.fromName) {
    const clean = meta.fromName
      .replace(/["'<>]/g, "")
      .replace(
        /\b(facturacion|facturas|contabilidad|administracion|billing|noreply|no-reply|info)\b/gi,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length >= 2) return clean.slice(0, 120);
  }
  if (meta?.fromEmail) {
    const domain = meta.fromEmail.split("@")[1] ?? "";
    const base = domain.split(".")[0] ?? "";
    if (base && !/^(gmail|hotmail|outlook|yahoo|icloud|inandoutbelleza)$/i.test(base)) {
      return base.charAt(0).toUpperCase() + base.slice(1);
    }
  }
  return null;
}

function extractSupplierName(text: string, meta?: InvoiceFallbackMeta): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && l.length <= 90);

  for (const line of lines.slice(0, 18)) {
    // Skip our own company name & generic headers
    if (/(?:hidime|in\s*&\s*out|in\s+and\s+out|b93140986)/i.test(line)) continue;
    if (
      /^(?:factura|invoice|recibo|albar[aá]n|fecha|p[aá]gina|page|nif|cif|cliente|datos)\b/i.test(
        line,
      )
    ) {
      continue;
    }
    if (/\b(?:S\.?L\.?U?\.?|S\.?A\.?U?\.?|S\.?C\.?|LTD\.?|GMBH|INC\.?|SAS|B\.V\.)\b/i.test(line)) {
      return line.replace(/\s+/g, " ").slice(0, 120);
    }
  }

  return cleanSupplierNameFromMeta(meta);
}

function inferVatProfile(args: {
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
    const irpfRatio = args.irpfEur / args.baseEur;
    if (irpfRatio >= 0.175 && irpfRatio <= 0.21) return "rent_21_irpf_19";
    if (irpfRatio >= 0.13 && irpfRatio < 0.175) return "professional_21_irpf_15";
    if (/(?:alquiler|arrendamiento|local)/i.test(args.text)) return "rent_21_irpf_19";
    return "professional_21_irpf_15";
  }

  const effectiveRate =
    args.vatRate ??
    (args.baseEur && args.baseEur > 0 && args.vatEur !== null
      ? Math.round((args.vatEur / args.baseEur) * 100)
      : null);

  if (effectiveRate === 0) return "exempt_0";
  if (effectiveRate === 4) return "super_reduced_4";
  if (effectiveRate === 10) return "reduced_10";
  return "standard_21";
}

function extractMultiVatLines(text: string): SupplierInvoiceVatLine[] {
  const byRate = new Map<number, { baseEur: number; vatEur: number }>();

  const registerLine = (rate: number, baseEur: number, vatEur: number) => {
    if (![0, 4, 10, 21].includes(rate)) return;
    if (baseEur <= 0 || baseEur > 500_000) return;
    const expectedVat = round2(baseEur * (rate / 100));
    // Verify arithmetic coherence (allow small rounding tolerance)
    if (Math.abs(vatEur - expectedVat) > Math.max(0.15, baseEur * 0.005)) return;
    const prev = byRate.get(rate);
    if (!prev || baseEur > prev.baseEur) {
      byRate.set(rate, { baseEur: round2(baseEur), vatEur: round2(vatEur) });
    }
  };

  // Pattern A: "Base 21%: 100,00 € IVA: 21,00 €" or "Base Imponible 10% 50,00 Cuota 5,00"
  const baseFirstRe =
    /(?:base(?:[ \t]{0,4}imponible)?|b\.?[ \t]{0,4}imp\.?)[ \t]{0,4}(?:al[ \t]{1,4})?(21|10|4|0)(?:[.,]00)?[ \t]{0,3}%/gi;
  let m: RegExpExecArray | null;
  while ((m = baseFirstRe.exec(text)) !== null) {
    const rate = Number(m[1]);
    const start = m.index + m[0].length;
    const nl = text.indexOf("\n", start);
    const restOfLine = (nl === -1 ? text.slice(start) : text.slice(start, nl)).slice(0, 100);
    const firstMatch = /^[ \t]{0,6}[:.]?[ \t]{0,6}(?:€|eur)?[ \t]{0,6}(\d[\d.,]{0,18})/i.exec(
      restOfLine,
    );
    if (!firstMatch?.[1]) continue;
    const base = parseLocalizedAmount(firstMatch[1]);
    const afterBase = restOfLine.slice(firstMatch[0].length, firstMatch[0].length + 60);
    const secondMatch = /(\d[\d.,]{0,18})/.exec(afterBase);
    const vat = secondMatch?.[1] ? parseLocalizedAmount(secondMatch[1]) : null;
    if (base !== null && vat !== null) registerLine(rate, base, vat);
  }

  // Pattern B: tabular Spanish invoice summary lines, e.g. "21,00%   100,00 €   21,00 €" or "100,00 €   21%   21,00 €"
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length > 140) continue;
    const normalizedLine = line.replace(/€|eur/gi, " ").replace(/\s+/g, " ").trim();

    // Case B1: "21%  100,00  21,00" or "IVA 21%  100,00  21,00"
    const rateFirst = normalizedLine.match(
      /(?:^|\b)(?:i\.?v\.?a\.? )?(21|10|4|0)(?:[.,]00)? ?% (\d[\d.,]{0,18}) (\d[\d.,]{0,18})/i,
    );
    if (rateFirst && rateFirst[1] && rateFirst[2] && rateFirst[3]) {
      const rate = Number(rateFirst[1]);
      const a = parseLocalizedAmount(rateFirst[2]);
      const b = parseLocalizedAmount(rateFirst[3]);
      if (a !== null && b !== null) {
        registerLine(rate, a, b);
        continue;
      }
    }

    // Case B2: "100,00 €   21%   21,00 €"
    const baseMidRate = normalizedLine.match(
      /(\d[\d.,]{0,18}) (21|10|4|0)(?:[.,]00)? ?% (\d[\d.,]{0,18})/i,
    );
    if (baseMidRate && baseMidRate[1] && baseMidRate[2] && baseMidRate[3]) {
      const base = parseLocalizedAmount(baseMidRate[1]);
      const rate = Number(baseMidRate[2]);
      const vat = parseLocalizedAmount(baseMidRate[3]);
      if (base !== null && vat !== null) {
        registerLine(rate, base, vat);
      }
    }
  }

  return Array.from(byRate.entries())
    .map(([rate, vals]) => ({ rate, baseEur: vals.baseEur, vatEur: vals.vatEur }))
    .sort((a, b) => b.rate - a.rate);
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

  let baseEur = extractLabeledAmount(trimmed, [
    {
      labelRe:
        /(?:base\s{0,4}imponible|b\.?\s{0,4}imponible|subtotal|importe\s{0,4}neto|total\s{0,4}neto|total\s{0,4}base)/i,
    },
  ]);
  let vatRate = extractVatRate(trimmed);
  let vatEur = extractLabeledAmount(trimmed, [
    {
      labelRe:
        /(?:cuota\s{0,4}i\.?v\.?a\.?|total\s{0,4}i\.?v\.?a\.?|i\.?v\.?a\.?(?:\s{0,4}\(?\d{1,2}(?:[.,]00)?\s{0,2}%\)?)?|total\s{0,4}vat|vat(?:\s{0,4}\(\d{1,2}%\))?)/i,
    },
  ]);
  const irpfEur = extractLabeledAmount(trimmed, [
    {
      labelRe:
        /(?:retenci[oó]n(?:\s{0,4}i\.?r\.?p\.?f\.?)?|i\.?r\.?p\.?f\.?)(?:\s{0,4}\(?-?\d{1,2}(?:[.,]00)?\s{0,2}%\)?)?/i,
      stripSign: true,
    },
  ]);
  let totalEur = extractLabeledAmount(trimmed, [
    {
      labelRe:
        /(?:total\s{0,4}(?:factura|a\s{0,4}pagar|importe|general|documento|eur|€)|importe\s{0,4}total|l[ií]quido\s{0,4}a\s{0,4}pagar|amount\s{0,4}due|grand\s{0,4}total)/i,
    },
    {
      labelRe: /\btotal\b/i,
      requireMultiDigit: true,
    },
  ]);

  const irpfVal = irpfEur ?? 0;

  // When multiple distinct VAT lines are parsed from the invoice summary table, use their exact sum
  if (detectedVatLines.length >= 2) {
    baseEur = round2(detectedVatLines.reduce((acc, l) => acc + l.baseEur, 0));
    vatEur = round2(detectedVatLines.reduce((acc, l) => acc + l.vatEur, 0));
    vatRate = null;
    if (totalEur === null) {
      totalEur = round2(baseEur + vatEur - irpfVal);
    }
  }

  if (baseEur !== null && vatEur !== null && totalEur === null) {
    totalEur = round2(baseEur + vatEur - irpfVal);
  } else if (baseEur !== null && totalEur !== null && vatEur === null) {
    const inferredVat = round2(totalEur + irpfVal - baseEur);
    if (inferredVat >= 0 && inferredVat <= baseEur * 0.25) {
      vatEur = inferredVat;
    }
  } else if (totalEur !== null && baseEur === null && vatRate !== null) {
    const divisor = 1 + vatRate / 100;
    if (irpfVal === 0 && divisor > 0) {
      baseEur = round2(totalEur / divisor);
      vatEur = round2(totalEur - baseEur);
    }
  }

  if (vatRate === null && baseEur && baseEur > 0 && vatEur !== null) {
    const pct = Math.round((vatEur / baseEur) * 100);
    if (pct === 21 || pct === 10 || pct === 4 || pct === 0) {
      vatRate = pct;
    }
  }

  // Consistency check: if base + vat - irpf is wildly inconsistent with total, prefer total
  if (baseEur !== null && vatEur !== null && totalEur !== null) {
    const expected = round2(baseEur + vatEur - irpfVal);
    if (Math.abs(expected - totalEur) > 0.15) {
      // Sometimes regex picked up a percentage number as vatEur (e.g. 21 instead of actual cuota)
      if (vatRate !== null && Math.abs(vatEur - vatRate) < 0.01) {
        const recalcVat = round2(baseEur * (vatRate / 100));
        if (Math.abs(round2(baseEur + recalcVat - irpfVal) - totalEur) <= 0.15) {
          vatEur = recalcVat;
        }
      }
    }
  }

  const vatProfile = inferVatProfile({
    vatRate,
    baseEur,
    vatEur,
    irpfEur,
    isIntraEu,
    text: trimmed,
  });

  let extractionStatus: SupplierInvoiceExtractionStatus = "needs_manual_data";
  if (
    totalEur !== null &&
    totalEur > 0 &&
    (baseEur !== null || vatEur !== null) &&
    (invoiceDateMs !== null || invoiceNumber !== null || supplierNif !== null)
  ) {
    extractionStatus = "parsed";
  } else if (
    (totalEur !== null && totalEur > 0) ||
    supplierNif !== null ||
    invoiceNumber !== null
  ) {
    extractionStatus = "partial";
  }

  const vatLines: SupplierInvoiceVatLine[] =
    detectedVatLines.length >= 2
      ? detectedVatLines
      : baseEur !== null && vatEur !== null && vatRate !== null
        ? [{ rate: vatRate, baseEur, vatEur }]
        : [];

  return {
    extractionStatus,
    invoiceDateMs,
    invoiceNumber,
    supplierName,
    supplierNif,
    baseEur,
    vatRate,
    vatEur,
    irpfEur,
    totalEur,
    vatProfile,
    vatLines,
    pageCount,
    rawTextLength: trimmed.length,
    usedAiFallback: false,
  };
}

/**
 * Extracts plain text and page count from a PDF buffer using `unpdf`.
 */
export async function extractTextFromPdfBuffer(
  pdfBuffer: Buffer,
): Promise<{ text: string; pageCount: number | null }> {
  try {
    const data = new Uint8Array(pdfBuffer);
    const pdf = await getDocumentProxy(data);
    const pageCount = typeof pdf.numPages === "number" ? pdf.numPages : null;
    const { text } = await extractText(pdf, { mergePages: true });
    return {
      text: typeof text === "string" ? text : "",
      pageCount,
    };
  } catch {
    return { text: "", pageCount: null };
  }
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

export type InvoiceAiFallbackResult =
  { ok: true; data: Partial<ParsedSupplierInvoiceData> } | { ok: false; error: string };

function parseAiStructuredJson(rawText: string, providerLabel: string): InvoiceAiFallbackResult {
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
  cleanedJson = cleanedJson.trim();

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

  const d = parsed.data;
  const supplierNif =
    d.supplierNif && d.supplierNif.toUpperCase().replace(/[^A-Z0-9]/g, "") !== OUR_COMPANY_NIF
      ? d.supplierNif.trim().toUpperCase()
      : null;
  const invoiceNumber =
    d.invoiceNumber !== null && d.invoiceNumber !== undefined
      ? String(d.invoiceNumber).trim() || null
      : null;

  const vatLines = Array.isArray(d.vatLines)
    ? d.vatLines
        .filter(
          (l): l is { rate: number; baseEur: number; vatEur: number } =>
            typeof l.rate === "number" &&
            typeof l.baseEur === "number" &&
            typeof l.vatEur === "number",
        )
        .map((l) => ({
          rate: Math.max(0, Math.min(100, l.rate)),
          baseEur: round2(Math.abs(l.baseEur)),
          vatEur: round2(Math.abs(l.vatEur)),
        }))
    : undefined;

  return {
    ok: true,
    data: {
      invoiceDateMs: d.invoiceDate ? parseDateSnippet(d.invoiceDate) : null,
      invoiceNumber,
      supplierName: d.supplierName?.trim() || null,
      supplierNif,
      baseEur: typeof d.baseEur === "number" ? round2(Math.abs(d.baseEur)) : null,
      vatRate: typeof d.vatRate === "number" ? d.vatRate : null,
      vatEur: typeof d.vatEur === "number" ? round2(Math.abs(d.vatEur)) : null,
      irpfEur: typeof d.irpfEur === "number" ? round2(Math.abs(d.irpfEur)) : null,
      totalEur: typeof d.totalEur === "number" ? round2(Math.abs(d.totalEur)) : null,
      vatLines,
      usedAiFallback: true,
    },
  };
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

async function renderPdfPagesWithSystemTool(
  pdfBuffer: Buffer,
  maxPages: number,
): Promise<Buffer[]> {
  const workDir = await mkdtemp(join(tmpdir(), `inout-ocr-${randomBytes(4).toString("hex")}-`));
  try {
    // Try pdftoppm first (Linux / Homebrew poppler)
    const inputPath = join(workDir, "input.pdf");
    await writeFile(inputPath, pdfBuffer);

    try {
      const outPrefix = join(workDir, "page");
      await execFileAsync(
        "pdftoppm",
        ["-png", "-r", "180", "-f", "1", "-l", String(maxPages), inputPath, outPrefix],
        { timeout: 30_000 },
      );
      const rendered: Buffer[] = [];
      for (let i = 1; i <= maxPages; i += 1) {
        const candidates = [
          join(workDir, `page-${i}.png`),
          join(workDir, `page-${String(i).padStart(2, "0")}.png`),
          join(workDir, `page-${String(i).padStart(3, "0")}.png`),
        ];
        for (const candidate of candidates) {
          try {
            const buf = await readFile(candidate);
            if (buf.byteLength > 0) {
              rendered.push(buf);
              break;
            }
          } catch {
            // Try next padding format
          }
        }
      }
      if (rendered.length > 0) return rendered;
    } catch {
      // pdftoppm not available; fall through to macOS sips
    }

    if (process.platform === "darwin") {
      // Split up to maxPages using pdf-lib so macOS `sips` renders every page individually
      const srcDoc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
      const totalPages = Math.min(srcDoc.getPageCount(), maxPages);
      const rendered: Buffer[] = [];

      for (let idx = 0; idx < totalPages; idx += 1) {
        let singlePdfPath = inputPath;
        if (srcDoc.getPageCount() > 1) {
          const singleDoc = await PDFDocument.create();
          const [copied] = await singleDoc.copyPages(srcDoc, [idx]);
          if (!copied) continue;
          singleDoc.addPage(copied);
          singlePdfPath = join(workDir, `single-${idx + 1}.pdf`);
          await writeFile(singlePdfPath, await singleDoc.save());
        }
        const outPng = join(workDir, `sips-${idx + 1}.png`);
        await execFileAsync(
          "sips",
          ["-s", "format", "png", "--resampleWidth", "1600", singlePdfPath, "--out", outPng],
          { timeout: 25_000 },
        );
        const pngBuf = await readFile(outPng);
        if (pngBuf.byteLength > 0) {
          rendered.push(pngBuf);
        }
      }
      if (rendered.length > 0) return rendered;
    }

    return [];
  } catch {
    return [];
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function extractEmbeddedImagesFallback(
  pdfBuffer: Buffer,
  maxPages: number,
): Promise<Buffer[]> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
    const totalPages = Math.min(typeof pdf.numPages === "number" ? pdf.numPages : 1, maxPages);
    const images: Buffer[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const pageImgs = await extractImages(pdf, pageNum, { format: "png" });
      // Pick the largest meaningful image on the page (e.g. a full-page scan)
      const largest = pageImgs
        .filter((img) => img.width >= 200 && img.height >= 200)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (largest) {
        const optimized = await sharp(Buffer.from(largest.data))
          .resize({ width: 1600, withoutEnlargement: true })
          .png()
          .toBuffer();
        images.push(optimized);
      }
    }
    return images;
  } catch {
    return [];
  }
}

/**
 * Renders up to `maxPages` pages of a PDF (or optimizes a direct image buffer) into PNG buffers
 * suitable for local vision/OCR models like `glm-ocr`.
 */
export async function renderInvoiceToPngBuffers(
  buffer: Buffer,
  mimeType = "application/pdf",
  maxPages = 3,
): Promise<Buffer[]> {
  if (mimeType.toLowerCase().startsWith("image/")) {
    try {
      const png = await sharp(buffer)
        .resize({ width: 1600, withoutEnlargement: true })
        .png()
        .toBuffer();
      return [png];
    } catch {
      return [];
    }
  }

  const fromSystemTool = await renderPdfPagesWithSystemTool(buffer, maxPages);
  if (fromSystemTool.length > 0) return fromSystemTool;

  return extractEmbeddedImagesFallback(buffer, maxPages);
}

async function callOllamaTextStructuring(
  rawText: string,
  baseUrl: string,
  model: string,
): Promise<InvoiceAiFallbackResult> {
  const compactText =
    rawText.length <= 4_500
      ? rawText
      : `${rawText.slice(0, 2_200)}\n\n[...]\n\n${rawText.slice(-2_300)}`;

  const prompt = [
    "Extract Spanish/EU supplier invoice fields from the invoice text below as a single JSON object (not an array).",
    `Ignore buyer NIF ${OUR_COMPANY_NIF} (HIDIME BELLEZA S.L.).`,
    "Return strictly JSON with keys: invoiceDate (YYYY-MM-DD or null), invoiceNumber (string or null),",
    "supplierName (string or null), supplierNif (string or null), baseEur (number or null),",
    "vatRate (number 0/4/10/21 or null), vatEur (number or null), irpfEur (positive number or null), totalEur (number or null),",
    "vatLines (array of {rate, baseEur, vatEur}, or empty array [] if single/no VAT).",
    "",
    "INVOICE TEXT:",
    compactText,
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        keep_alive: "10m",
        options: {
          temperature: 0,
          num_ctx: 4096,
          num_predict: 350,
        },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return {
        ok: false,
        error: `Ollama (${response.status}): ${errText.slice(0, 180) || response.statusText}`,
      };
    }

    const payload = (await response.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const responseText = (payload.message?.content ?? payload.response ?? "").trim();
    if (!responseText) {
      return { ok: false, error: "Ollama devolvió una respuesta vacía." };
    }

    return parseAiStructuredJson(responseText, "Ollama");
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Tiempo de espera agotado al llamar a Ollama (120s)."
        : err instanceof Error
          ? `No se pudo conectar con Ollama en ${baseUrl}: ${err.message}`
          : `Error de red al conectar con Ollama en ${baseUrl}.`;
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

async function runOllamaVisionOcrExtraction(
  pdfBuffer: Buffer,
  mimeType: string,
  baseUrl: string,
  model: string,
  structuringModel?: string,
): Promise<InvoiceAiFallbackResult> {
  const pngPages = await renderInvoiceToPngBuffers(pdfBuffer, mimeType, 3);
  if (pngPages.length === 0) {
    return {
      ok: false,
      error:
        "No se pudieron renderizar las páginas del PDF a imagen para OCR local (instala poppler/pdftoppm o usa macOS sips).",
    };
  }

  const pageTexts: string[] = [];
  for (const pagePng of pngPages) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    try {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          keep_alive: "10m",
          options: {
            temperature: 0,
          },
          messages: [
            {
              role: "user",
              content: "Text Recognition:",
              images: [pagePng.toString("base64")],
            },
          ],
        }),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        return {
          ok: false,
          error: `Ollama OCR (${response.status}): ${errText.slice(0, 180) || response.statusText}`,
        };
      }

      const payload = (await response.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const text = (payload.message?.content ?? payload.response ?? "").trim();
      if (text) pageTexts.push(text);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Tiempo de espera agotado al ejecutar OCR en Ollama (120s)."
          : err instanceof Error
            ? `No se pudo conectar con Ollama en ${baseUrl}: ${err.message}`
            : `Error de red al conectar con Ollama en ${baseUrl}.`;
      return { ok: false, error: msg };
    } finally {
      clearTimeout(timeout);
    }
  }

  const combinedOcr = normalizeOcrTextForParsing(pageTexts.join("\n\n"));
  if (combinedOcr.length < 10) {
    return {
      ok: false,
      error: `El modelo OCR (${model}) no devolvió texto legible de esta factura.`,
    };
  }

  const parsed = parseSpanishInvoiceText(combinedOcr, undefined, pngPages.length);
  const baseData: Partial<ParsedSupplierInvoiceData> = {
    invoiceDateMs: parsed.invoiceDateMs,
    invoiceNumber: parsed.invoiceNumber,
    supplierName: parsed.supplierName,
    supplierNif: parsed.supplierNif,
    baseEur: parsed.baseEur,
    vatRate: parsed.vatRate,
    vatEur: parsed.vatEur,
    irpfEur: parsed.irpfEur,
    totalEur: parsed.totalEur,
    vatProfile: parsed.vatProfile,
    vatLines: parsed.vatLines,
    usedAiFallback: true,
  };

  // Optional 2nd stage: if a separate local text-structuring model is configured and fields are incomplete
  if (structuringModel && parsed.extractionStatus !== "parsed") {
    const structured = await callOllamaTextStructuring(combinedOcr, baseUrl, structuringModel);
    if (structured.ok) {
      return {
        ok: true,
        data: {
          ...baseData,
          invoiceDateMs: structured.data.invoiceDateMs ?? baseData.invoiceDateMs,
          invoiceNumber: structured.data.invoiceNumber ?? baseData.invoiceNumber,
          supplierName: structured.data.supplierName ?? baseData.supplierName,
          supplierNif: structured.data.supplierNif ?? baseData.supplierNif,
          baseEur: structured.data.baseEur ?? baseData.baseEur,
          vatRate: structured.data.vatRate ?? baseData.vatRate,
          vatEur: structured.data.vatEur ?? baseData.vatEur,
          irpfEur: structured.data.irpfEur ?? baseData.irpfEur,
          totalEur: structured.data.totalEur ?? baseData.totalEur,
          vatLines:
            structured.data.vatLines && structured.data.vatLines.length > 0
              ? structured.data.vatLines
              : baseData.vatLines,
          usedAiFallback: true,
        },
      };
    }
  }

  return { ok: true, data: baseData };
}

async function runOllamaInvoiceExtraction(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<InvoiceAiFallbackResult> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  // Dedicated OCR models (e.g. glm-ocr) always work visually on rendered page images
  if (isPureOcrModel(model)) {
    return runOllamaVisionOcrExtraction(
      pdfBuffer,
      mimeType,
      baseUrl,
      model,
      config.ollamaStructuringModel,
    );
  }

  const { text } = await extractTextFromPdfBuffer(pdfBuffer);
  const trimmedText = text.trim();
  if (trimmedText.length < 20) {
    if (isVisionCapableOllamaModel(model)) {
      return runOllamaVisionOcrExtraction(
        pdfBuffer,
        mimeType,
        baseUrl,
        model,
        config.ollamaStructuringModel,
      );
    }
    return {
      ok: false,
      error:
        "Este PDF parece una imagen escaneada sin texto seleccionable. Configura un modelo OCR/visión en Ollama (ej. OLLAMA_MODEL=glm-ocr) o Gemini.",
    };
  }

  return callOllamaTextStructuring(trimmedText, baseUrl, model);
}

/**
 * Detailed AI extraction (Ollama local or Gemini API) returning either parsed fields or a human-readable error.
 */
export async function runInvoiceAiFallbackDetailed(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<InvoiceAiFallbackResult> {
  if (!config.enabled) {
    return { ok: false, error: "Extracción IA desactivada." };
  }
  const provider =
    config.provider ?? (config.ollamaBaseUrl && !config.apiKey ? "ollama" : "gemini");
  if (provider === "ollama") {
    return runOllamaInvoiceExtraction(pdfBuffer, mimeType, config);
  }

  if (!config.apiKey) {
    return { ok: false, error: "IA desactivada o GEMINI_API_KEY no configurada." };
  }
  if (pdfBuffer.byteLength === 0 || pdfBuffer.byteLength > 15 * 1024 * 1024) {
    return { ok: false, error: "El PDF está vacío o supera el límite de 15 MB para IA." };
  }

  const model = config.model || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

  const prompt = [
    "Extract Spanish/EU supplier invoice fields as a single JSON object (not an array).",
    `Ignore buyer NIF ${OUR_COMPANY_NIF} (HIDIME BELLEZA S.L.).`,
    "Return JSON with keys: invoiceDate (YYYY-MM-DD or null), invoiceNumber (string or null),",
    "supplierName (string or null), supplierNif (string or null), baseEur (number or null),",
    "vatRate (number 0/4/10/21 or null), vatEur (number or null), irpfEur (positive number or null), totalEur (number or null),",
    "vatLines (array of {rate, baseEur, vatEur}, or empty array [] if single/no VAT).",
  ].join(" ");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || "application/pdf",
                  data: pdfBuffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          ...(model.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as {
        error?: { message?: string; status?: string };
      } | null;
      const detail = errBody?.error?.message || response.statusText || `HTTP ${response.status}`;
      return { ok: false, error: `Gemini (${response.status}): ${detail}` };
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        finishReason?: string;
      }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) {
      const reason = payload.candidates?.[0]?.finishReason ?? "empty";
      return { ok: false, error: `Gemini devolvió una respuesta vacía (${reason}).` };
    }

    return parseAiStructuredJson(rawText, "Gemini");
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Tiempo de espera agotado al llamar a Gemini (45s)."
        : err instanceof Error
          ? err.message
          : "Error de red al conectar con Gemini.";
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Optional ENV-gated Gemini multimodal fallback for scanned/image PDFs where `unpdf` finds
 * insufficient text. Disabled by default (`INVOICE_AI_FALLBACK_ENABLED !== "true"`).
 */
export async function runInvoiceAiFallback(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<Partial<ParsedSupplierInvoiceData> | null> {
  const res = await runInvoiceAiFallbackDetailed(pdfBuffer, mimeType, config);
  return res.ok ? res.data : null;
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

  const aiData = await runInvoiceAiFallback(pdfBuffer, "application/pdf", options.aiFallback);
  if (!aiData) return parsed;

  const mergedVatLines =
    aiData.vatLines && aiData.vatLines.length > 0 ? aiData.vatLines : parsed.vatLines;
  const mergedBase =
    mergedVatLines.length >= 2
      ? round2(mergedVatLines.reduce((acc, l) => acc + l.baseEur, 0))
      : (aiData.baseEur ?? parsed.baseEur);
  const mergedVatRate = mergedVatLines.length >= 2 ? null : (aiData.vatRate ?? parsed.vatRate);
  const mergedVat =
    mergedVatLines.length >= 2
      ? round2(mergedVatLines.reduce((acc, l) => acc + l.vatEur, 0))
      : (aiData.vatEur ?? parsed.vatEur);
  const mergedIrpf = aiData.irpfEur ?? parsed.irpfEur;
  const mergedTotal = aiData.totalEur ?? parsed.totalEur;
  const mergedDate = aiData.invoiceDateMs ?? parsed.invoiceDateMs;
  const mergedNumber = aiData.invoiceNumber ?? parsed.invoiceNumber;
  const mergedSupplier = aiData.supplierName ?? parsed.supplierName;
  const mergedNif = aiData.supplierNif ?? parsed.supplierNif;

  const vatProfile = inferVatProfile({
    vatRate: mergedVatRate,
    baseEur: mergedBase,
    vatEur: mergedVat,
    irpfEur: mergedIrpf,
    isIntraEu: Boolean(mergedNif && !/^[A-Z]?\d{7,8}[A-Z0-9]?$/.test(mergedNif)),
    text,
  });

  let extractionStatus: SupplierInvoiceExtractionStatus = parsed.extractionStatus;
  if (mergedTotal !== null && mergedTotal > 0 && (mergedBase !== null || mergedVat !== null)) {
    extractionStatus = "parsed";
  } else if (mergedTotal !== null || mergedNif !== null || mergedNumber !== null) {
    extractionStatus = "partial";
  }

  return {
    ...parsed,
    extractionStatus,
    invoiceDateMs: mergedDate,
    invoiceNumber: mergedNumber,
    supplierName: mergedSupplier,
    supplierNif: mergedNif,
    baseEur: mergedBase,
    vatRate: mergedVatRate,
    vatEur: mergedVat,
    irpfEur: mergedIrpf,
    totalEur: mergedTotal,
    vatProfile,
    vatLines: mergedVatLines,
    usedAiFallback: true,
  };
}
