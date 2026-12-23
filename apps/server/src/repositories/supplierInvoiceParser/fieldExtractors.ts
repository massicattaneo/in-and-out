import { roundCurrency } from "@in-and-out/domain";
import { OUR_COMPANY_NIF, type InvoiceFallbackMeta } from "./invoiceTypes.js";

export const STANDARD_SPANISH_VAT_RATES = new Set([0, 4, 10, 21]);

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

export function extractInvoiceDateMs(text: string): number | null {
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

function skipWhitespace(text: string, startIndex: number): number {
  let cursor = startIndex;
  while (cursor < text.length && /\s/.test(text[cursor]!)) {
    cursor += 1;
  }
  return cursor;
}

function advancePastInvoiceNumberSeparator(text: string, startIndex: number): number {
  const afterSpaces = skipWhitespace(text, startIndex);
  const sep = text[afterSpaces];
  if (sep === ":" || sep === "#" || sep === "-") {
    return skipWhitespace(text, afterSpaces + 1);
  }
  return afterSpaces;
}

function isPlausibleInvoiceNumber(candidate: string): boolean {
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(candidate)) return false;
  if (/^(FECHA|TOTAL|BASE|IVA|NIF|CIF|EUR|CLIENTE|CONCEPTO)$/i.test(candidate)) return false;
  return /\d/.test(candidate);
}

export function extractInvoiceNumber(text: string): string | null {
  const labelRe =
    /(?:n[º°.]?[ \t]{0,3}(?:de[ \t]{1,3})?factura|factura[ \t]{0,3}(?:n[º°.]?|num(?:ero)?\.?)|fra\.?(?:[ \t]{0,3}n[º°.]?)?|invoice[ \t]{0,3}(?:no\.?|number|#)|recibo[ \t]{0,3}n[º°.]?)/gi;
  let match: RegExpExecArray | null;
  while ((match = labelRe.exec(text)) !== null) {
    const cursor = advancePastInvoiceNumberSeparator(text, match.index + match[0].length);
    const numMatch = /^([A-Z0-9][A-Z0-9/_-]{2,30})/i.exec(text.slice(cursor, cursor + 35));
    if (!numMatch?.[1]) continue;
    const candidate = numMatch[1].trim().replace(/[.,;:]$/, "");
    if (!isPlausibleInvoiceNumber(candidate)) continue;
    return candidate;
  }
  return null;
}

export function extractSupplierNif(text: string): { nif: string | null; isIntraEu: boolean } {
  const normalized = text.toUpperCase();
  const candidates: Array<{ nif: string; isIntraEu: boolean }> = [];

  // Spanish CIF/NIF/NIE (optionally prefixed with ES)
  const esRegex = /\b(?:ES[-\s]?)?([ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]|\d{8}[A-Z]|[XYZ]\d{7}[A-Z])\b/g;
  let match: RegExpExecArray | null;
  while ((match = esRegex.exec(normalized)) !== null) {
    if (!match[1]) continue;
    const clean = match[1].replace(/[-\s]/g, "");
    if (clean === OUR_COMPANY_NIF) continue;
    candidates.push({ nif: clean, isIntraEu: false });
  }

  // Intra-EU VAT numbers (non-ES)
  const euRegex =
    /\b((?:IE\d{7}[A-Z]{1,2})|(?:LU\d{8})|(?:DE\d{9})|(?:FR[A-Z0-9]{2}\d{9})|(?:NL\d{9}B\d{2})|(?:IT\d{11})|(?:BE0?\d{9})|(?:PT\d{9})|(?:AT U?\d{8}))\b/g;
  while ((match = euRegex.exec(normalized)) !== null) {
    if (!match[1]) continue;
    const clean = match[1].replace(/[-\s]/g, "");
    candidates.push({ nif: clean, isIntraEu: true });
  }

  const firstCandidate = candidates[0];
  if (!firstCandidate) return { nif: null, isIntraEu: false };
  // Prefer EU VAT if reverse charge or no ES candidate, otherwise first valid non-ours NIF
  const firstEs = candidates.find((candidate) => !candidate.isIntraEu);
  const firstEu = candidates.find((candidate) => candidate.isIntraEu);
  if (firstEu && !firstEs) return firstEu;
  return firstEs ?? firstCandidate;
}

export interface LabeledAmountSpec {
  labelRe: RegExp;
  stripSign?: boolean;
  requireMultiDigit?: boolean;
}

function stripLeadingCurrencyPrefix(rawSlice: string): string {
  let rest = rawSlice.trimStart();
  if (rest.startsWith(":") || rest.startsWith(".")) {
    rest = rest.slice(1).trimStart();
  }
  if (rest.startsWith("€")) {
    return rest.slice(1).trimStart();
  }
  if (rest.slice(0, 3).toLowerCase() === "eur") {
    return rest.slice(3).trimStart();
  }
  return rest;
}

function trimTrailingSeparators(rawNum: string): string {
  let trimmed = rawNum;
  while (trimmed.endsWith(".") || trimmed.endsWith(",")) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed;
}

function isSingleDigitToken(rawNum: string): boolean {
  const unsigned = rawNum.startsWith("-") ? rawNum.slice(1) : rawNum;
  return unsigned.length < 2;
}

function extractAmountAfterLabel(
  text: string,
  startIndex: number,
  spec: LabeledAmountSpec,
): number | null {
  let rest = stripLeadingCurrencyPrefix(text.slice(startIndex, startIndex + 40));
  if (spec.stripSign && rest.startsWith("-")) {
    rest = rest.slice(1).trimStart();
  }
  const numPattern = spec.stripSign ? /^(\d[\d.,]{0,18})/ : /^(-?\d[\d.,]{0,18})/;
  const numMatch = numPattern.exec(rest);
  if (!numMatch?.[1]) return null;
  const rawNum = trimTrailingSeparators(numMatch[1]);
  if (!rawNum) return null;
  if (spec.requireMultiDigit && isSingleDigitToken(rawNum)) return null;
  return parseLocalizedAmount(rawNum);
}

export function extractLabeledAmount(
  text: string,
  specs: readonly LabeledAmountSpec[],
): number | null {
  for (const spec of specs) {
    const flags = spec.labelRe.flags.includes("g") ? spec.labelRe.flags : `${spec.labelRe.flags}g`;
    const re = new RegExp(spec.labelRe.source, flags);
    let lastValid: number | null = null;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      const amount = extractAmountAfterLabel(text, match.index + match[0].length, spec);
      if (amount !== null && amount >= 0 && amount < 500_000) {
        lastValid = amount;
      }
    }
    if (lastValid !== null) return lastValid;
  }
  return null;
}

export function extractVatRate(text: string): number | null {
  if (/(?:inversi[oó]n\s+del\s+sujeto\s+pasivo|reverse\s+charge|intracomunitari)/i.test(text)) {
    return 0;
  }
  const explicit = text.match(/(?:i\.?v\.?a\.?|vat)[:(\s]{0,12}(\d{1,2})(?:[.,]00)?\s{0,4}%/i);
  if (explicit && STANDARD_SPANISH_VAT_RATES.has(Number(explicit[1]))) {
    return Number(explicit[1]);
  }
  const percentBeforeIva = text.match(/(\d{1,2})(?:[.,]00)?\s*%\s*(?:de\s*)?(?:i\.?v\.?a\.?|vat)/i);
  if (percentBeforeIva && STANDARD_SPANISH_VAT_RATES.has(Number(percentBeforeIva[1]))) {
    return Number(percentBeforeIva[1]);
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

export function extractSupplierName(text: string, meta?: InvoiceFallbackMeta): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 3 && line.length <= 90);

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
