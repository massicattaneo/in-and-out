import type { BbvaEntryType, LegacyCenterId } from "@in-and-out/domain";
import { getMadridDateParts, madridLocalToUtcMs } from "./booking.js";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

const SPANISH_NAME_STOPWORDS = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "y",
  "e",
  "da",
  "do",
]);

/**
 * Known non-employee beneficiaries (e.g. commercial landlords) that must never be classified
 * as `salary-payment` even if a similarly named record exists in `workers`.
 */
const NON_SALARY_TRANSFER_PATTERNS: readonly RegExp[] = [
  /NIEVES\s+PADILLA/i,
  /PIEDAD\s+DEL\s+RIO/i,
];

const POS_DEPOSIT_PATTERNS: readonly RegExp[] = [/LIQUIDACION REMESA DE COMERCIOS(.*)/i, /REDSYS/i];

const TAX_PAYMENT_PATTERNS: readonly RegExp[] = [
  /IMPUESTOS(.*)/i,
  /TRIBUTOS(.*)/i,
  /AGENCIA TRIBUTARIA/i,
  /\bAEAT\b/i,
  /\bP2906700F\b/i,
  /\bP7900001D\b/i,
  /PATRONATO DE MAL/i,
  /\bAPREMIO\b/i,
  /RECAUDACION MUNICIPAL/i,
  /EMBARGO.*AYUNTAMIENTO/i,
  /MODELO\s?(111|115|200|202|303|349|390)/i,
];

const CASH_DEPOSIT_PATTERNS: readonly RegExp[] = [/INGRESO EN EFECTIVO(.*)/i];

const SOCIAL_SECURITY_PATTERNS: readonly RegExp[] = [
  /SEGURIDAD SOCIAL(.*)/i,
  /TESORERIA GENERAL/i,
  /\bTGSS\b/i,
  /\bQ2827003A\b/i,
];

const DIRECT_DEBIT_NOMINA_PATTERN = /ADEUDO POR DOMICILIAC\s?N[oó]MINA(.*)/i;

const SALARY_KEYWORD_PATTERNS: readonly RegExp[] = [/N[oó]MINA(.*)/i, /FINIQUITO/i, /PAGA EXTRA/i];

const DIRECT_BANK_PAYMENT_PATTERNS: readonly RegExp[] = [
  /ADEUDO POR DOMICILIAC/i,
  /RECIBO DOMICILIADO/i,
  /ADEUDO A SU CARGO/i,
  /ADEUDO DE (AGUA|LUZ|GAS|TELEFONO|EMPRESA DE SEGURIDAD|ASESORIA)/i,
];

const WIRE_PAYMENT_PATTERNS: readonly RegExp[] = [/TRANSFERENCIAS(.*)/i];

const CREDIT_CARD_PAYMENT_PATTERNS: readonly RegExp[] = [
  /PA(GO)? CON TARJETA(.*)/i,
  /COMPRA TARJETA/i,
];

export interface RawBbvaCsvRow {
  date: number;
  description: string;
  amount: number;
}

export interface ParsedBbvaEntry {
  date: number;
  rawDate?: number;
  description: string;
  amount: number;
  type: BbvaEntryType;
  user: LegacyCenterId | null;
}

export interface BbvaClassificationContext {
  /** Full names (e.g. `worker.fullName`) of current and former employees to detect salary transfers. */
  workerFullNames?: readonly string[];
}

interface BbvaClassificationRule {
  type: BbvaEntryType;
  matches: (row: RawBbvaCsvRow, context?: BbvaClassificationContext) => boolean;
  resolveDate?: (dateMs: number) => number;
  user?: LegacyCenterId;
}

function matchesAnyPattern(value: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(value));
}

function normalizeNameTokens(value: string): string[] {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !SPANISH_NAME_STOPWORDS.has(token));
}

function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  // Allow minor spelling variations on first names >= 5 chars (e.g. "michel" <-> "michele")
  if (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a))) {
    return Math.abs(a.length - b.length) <= 2;
  }
  return false;
}

function matchesSingleWorkerName(descTokens: readonly string[], fullName: string): boolean {
  const nameTokens = Array.from(new Set(normalizeNameTokens(fullName)));
  if (nameTokens.length === 0) return false;

  // Exact single-token transfer matching a distinctive worker name (e.g. "TRANSFERENCIAS,Yulia")
  if (descTokens.length === 1 && descTokens[0]!.length >= 5) {
    return nameTokens.some((nameToken) => nameToken === descTokens[0]);
  }

  if (nameTokens.length < 2) return false;
  const matchedCount = nameTokens.filter((nameToken) =>
    descTokens.some((descToken) => tokensMatch(nameToken, descToken)),
  ).length;
  return matchedCount >= 2;
}

/**
 * Detects whether a bank transfer description matches a known employee's full name.
 * Handles Spanish `Surname1 Surname2 Name` ordering, minor spelling variations
 * (`Michel` <-> `Michele`), and exact single-name transfers (`TRANSFERENCIAS,Yulia`).
 */
export function matchesWorkerSalaryName(
  description: string,
  workerFullNames?: readonly string[],
): boolean {
  if (matchesAnyPattern(description, NON_SALARY_TRANSFER_PATTERNS)) return false;
  if (!workerFullNames || workerFullNames.length === 0) return false;

  const beneficiary = description.replace(/^TRANSFERENCIAS?,?\s*/i, "").trim();
  const descTokens = normalizeNameTokens(beneficiary);
  if (descTokens.length === 0) return false;

  return workerFullNames.some((fullName) => matchesSingleWorkerName(descTokens, fullName));
}

/** Shifts POS settlements back to the business day in `Europe/Madrid` (Monday -> Friday, else -1 day). */
function shiftPosSettlementDate(dateMs: number): number {
  const madridDayOfWeek = getMadridDateParts(dateMs).dayOfWeek;
  return dateMs - (madridDayOfWeek === 1 ? 3 : 1) * ONE_DAY_MS;
}

/**
 * Shifts early-month salary transfers (days 1..14 in `Europe/Madrid`) to 16:00 on the last
 * day of the preceding month so salaries accrue in the fiscal month they compensate.
 */
function shiftSalaryDate(dateMs: number): number {
  const parts = getMadridDateParts(dateMs);
  if (parts.day >= 1 && parts.day < 15) {
    const firstOfMonthIso = `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-01`;
    return madridLocalToUtcMs(firstOfMonthIso, 0) - EIGHT_HOURS_MS;
  }
  return dateMs;
}

function isStripeDeposit(row: RawBbvaCsvRow): boolean {
  return (
    /ORDEN PA RECIBIDA EN EUROS(.*)/i.test(row.description) ||
    (row.amount > 0 && /\bSTRIPE\b/i.test(row.description))
  );
}

function isSalaryPayment(row: RawBbvaCsvRow, context?: BbvaClassificationContext): boolean {
  if (matchesAnyPattern(row.description, SALARY_KEYWORD_PATTERNS)) return true;
  if (!(row.amount < 0)) return false;
  if (/TRANSFERENCIAS?,?\s*ADELANTO\b/i.test(row.description)) return true;
  return (
    /TRANSFERENCIAS?/i.test(row.description) &&
    matchesWorkerSalaryName(row.description, context?.workerFullNames)
  );
}

/** Ordered precedence rules mapping BBVA statement rows to canonical entry types. */
const BBVA_CLASSIFICATION_RULES: readonly BbvaClassificationRule[] = [
  {
    type: "pos-deposit",
    matches: (row) => matchesAnyPattern(row.description, POS_DEPOSIT_PATTERNS),
    resolveDate: shiftPosSettlementDate,
  },
  {
    type: "tax-payment",
    matches: (row) => matchesAnyPattern(row.description, TAX_PAYMENT_PATTERNS),
  },
  {
    type: "cash-deposit",
    matches: (row) => matchesAnyPattern(row.description, CASH_DEPOSIT_PATTERNS),
  },
  {
    type: "stripe-deposit",
    matches: isStripeDeposit,
    user: "online",
  },
  {
    type: "social-security-payment",
    matches: (row) => matchesAnyPattern(row.description, SOCIAL_SECURITY_PATTERNS),
  },
  {
    // Direct debits containing "NOMINA" (e.g. utility bills) must precede generic salary keywords.
    type: "direct-bank-payment",
    matches: (row) => DIRECT_DEBIT_NOMINA_PATTERN.test(row.description),
  },
  {
    type: "salary-payment",
    matches: isSalaryPayment,
    resolveDate: shiftSalaryDate,
  },
  {
    type: "direct-bank-payment",
    matches: (row) => matchesAnyPattern(row.description, DIRECT_BANK_PAYMENT_PATTERNS),
  },
  {
    type: "wire-payment",
    matches: (row) => matchesAnyPattern(row.description, WIRE_PAYMENT_PATTERNS),
  },
  {
    type: "credit-card-payment",
    matches: (row) => matchesAnyPattern(row.description, CREDIT_CARD_PAYMENT_PATTERNS),
  },
];

/**
 * Classifies a raw BBVA statement row into one of the 11 canonical BBVA types and applies
 * the legacy accounting date shifts in `Europe/Madrid` time
 * (POS Monday settlements -> Friday; early-month salaries -> previous month).
 */
export function classifyBbvaEntry(
  row: RawBbvaCsvRow,
  context?: BbvaClassificationContext,
): ParsedBbvaEntry {
  const matchedRule = BBVA_CLASSIFICATION_RULES.find((rule) => rule.matches(row, context));
  if (matchedRule) {
    return {
      amount: row.amount,
      description: row.description,
      date: matchedRule.resolveDate ? matchedRule.resolveDate(row.date) : row.date,
      rawDate: row.date,
      type: matchedRule.type,
      user: matchedRule.user ?? null,
    };
  }

  return {
    amount: row.amount,
    description: row.description,
    date: row.date,
    rawDate: row.date,
    type: row.amount > 0 ? "generic-deposit" : "generic-payment",
    user: null,
  };
}

function stripLeadingDatesAndConcept(
  trimmedLine: string,
): { dateStr: string; body: string } | null {
  const firstDateMatch = /\d\d\/\d\d\/\d\d\d\d/.exec(trimmedLine);
  if (!firstDateMatch) return null;
  const dateStr = firstDateMatch[0];

  let rest = trimmedLine.replace(`${dateStr},`, "");
  const secondDateMatch = /\d\d\/\d\d\/\d\d\d\d/.exec(rest);
  if (secondDateMatch) {
    rest = rest.replace(`${secondDateMatch[0]},`, "");
  }

  const firstComma = rest.indexOf(",");
  if (firstComma === -1) return null;
  return { dateStr, body: rest.substring(firstComma + 1) };
}

function stripTrailingCsvColumns(value: string, count: number): string | null {
  let remaining = value;
  for (let i = 0; i < count; i++) {
    const idx = remaining.lastIndexOf(",");
    if (idx === -1) return null;
    remaining = remaining.substring(0, idx);
  }
  return remaining;
}

function parseSpanishDateToMadridMs(dateStr: string): number | null {
  const [day, month, year] = dateStr.split("/").map(Number);
  if (!year || !month || !day) return null;
  const isoDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const dateMs = madridLocalToUtcMs(isoDate, 0);
  return Number.isFinite(dateMs) ? dateMs : null;
}

/**
 * Parses a single BBVA CSV data row matching the legacy export layout:
 * `DD/MM/YYYY,DD/MM/YYYY,<concept>,<description...>,<extra>,<amount>,<currency>,<balance>`
 */
export function parseBbvaCsvLine(
  line: string,
  context?: BbvaClassificationContext,
): ParsedBbvaEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const header = stripLeadingDatesAndConcept(trimmed);
  if (!header) return null;

  const withoutCurrencyAndBalance = stripTrailingCsvColumns(header.body, 2);
  if (withoutCurrencyAndBalance === null) return null;

  const amountSep = withoutCurrencyAndBalance.lastIndexOf(",");
  if (amountSep === -1) return null;
  const amount = Number.parseFloat(withoutCurrencyAndBalance.substring(amountSep + 1).trim());
  if (!Number.isFinite(amount)) return null;

  const beforeAmount = withoutCurrencyAndBalance.substring(0, amountSep);
  const trailingSep = beforeAmount.lastIndexOf(",");
  if (trailingSep === -1) return null;

  const dateMs = parseSpanishDateToMadridMs(header.dateStr);
  if (dateMs === null) return null;

  return classifyBbvaEntry(
    {
      date: dateMs,
      description: beforeAmount.substring(0, trailingSep),
      amount,
    },
    context,
  );
}

/** Parses a BBVA CSV file buffer, skipping the header line and ignoring malformed/blank rows. */
export function parseBbvaCsvBuffer(
  buffer: Buffer,
  context?: BbvaClassificationContext,
): ParsedBbvaEntry[] {
  const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).slice(1);
  const entries: ParsedBbvaEntry[] = [];

  for (const line of lines) {
    const parsed = parseBbvaCsvLine(line, context);
    if (parsed) {
      entries.push(parsed);
    }
  }

  return entries;
}

/** Builds a deterministic deduplication key matching canonical BBVA identity fields. */
export function buildBbvaEntryKey(
  entry: Pick<ParsedBbvaEntry, "date" | "amount" | "description"> & {
    rawDate?: number;
  },
): string {
  const canonicalDate = entry.rawDate ?? entry.date;
  return `${canonicalDate}|${entry.amount}|${entry.description}`;
}
