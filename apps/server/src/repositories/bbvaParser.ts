import type { BbvaEntryType, LegacyCenterId } from "@in-and-out/domain";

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

/**
 * Detects whether a bank transfer description matches a known employee's full name.
 * Handles Spanish `Surname1 Surname2 Name` ordering, minor spelling variations
 * (`Michel` <-> `Michele`), and exact single-name transfers (`TRANSFERENCIAS,Yulia`).
 */
export function matchesWorkerSalaryName(
  description: string,
  workerFullNames?: readonly string[],
): boolean {
  if (NON_SALARY_TRANSFER_PATTERNS.some((pattern) => pattern.test(description))) return false;
  if (!workerFullNames || workerFullNames.length === 0) return false;

  const beneficiary = description.replace(/^TRANSFERENCIAS?,?\s*/i, "").trim();
  const descTokens = normalizeNameTokens(beneficiary);
  if (descTokens.length === 0) return false;

  for (const fullName of workerFullNames) {
    const nameTokens = Array.from(new Set(normalizeNameTokens(fullName)));
    if (nameTokens.length === 0) continue;

    // Exact single-token transfer matching a distinctive worker name (e.g. "TRANSFERENCIAS,Yulia")
    if (descTokens.length === 1 && descTokens[0]!.length >= 5) {
      if (nameTokens.some((nt) => nt === descTokens[0])) return true;
      continue;
    }

    if (nameTokens.length < 2) continue;
    let matchedCount = 0;
    for (const nt of nameTokens) {
      if (descTokens.some((dt) => tokensMatch(nt, dt))) {
        matchedCount += 1;
      }
    }
    if (matchedCount >= 2) return true;
  }

  return false;
}

function shiftSalaryDate(dateMs: number): number {
  const shifted = new Date(dateMs);
  if (shifted.getDate() >= 1 && shifted.getDate() < 15) {
    shifted.setDate(1);
    shifted.setHours(0, 0, 0, 0);
    shifted.setTime(shifted.getTime() - EIGHT_HOURS_MS);
  }
  return shifted.getTime();
}

/**
 * Classifies a raw BBVA statement row into one of the 11 canonical BBVA types and applies
 * the legacy accounting date shifts (POS Monday settlements -> Friday; early-month salaries -> previous month).
 */
export function classifyBbvaEntry(
  { date, description, amount }: RawBbvaCsvRow,
  context?: BbvaClassificationContext,
): ParsedBbvaEntry {
  if (/LIQUIDACION REMESA DE COMERCIOS(.*)/i.test(description) || /REDSYS/i.test(description)) {
    const shifted = new Date(date);
    shifted.setTime(shifted.getTime() - (shifted.getDay() === 1 ? 3 : 1) * ONE_DAY_MS);
    return {
      amount,
      description,
      date: shifted.getTime(),
      rawDate: date,
      type: "pos-deposit",
      user: null,
    };
  }

  if (
    /IMPUESTOS(.*)/i.test(description) ||
    /TRIBUTOS(.*)/i.test(description) ||
    /AGENCIA TRIBUTARIA/i.test(description) ||
    /\bAEAT\b/i.test(description) ||
    /\bP2906700F\b/i.test(description) ||
    /\bP7900001D\b/i.test(description) ||
    /PATRONATO DE MAL/i.test(description) ||
    /\bAPREMIO\b/i.test(description) ||
    /RECAUDACION MUNICIPAL/i.test(description) ||
    /EMBARGO.*AYUNTAMIENTO/i.test(description) ||
    /MODELO\s?(111|115|200|202|303|349|390)/i.test(description)
  ) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "tax-payment",
      user: null,
    };
  }

  if (/INGRESO EN EFECTIVO(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "cash-deposit",
      user: null,
    };
  }

  if (
    /ORDEN PA RECIBIDA EN EUROS(.*)/i.test(description) ||
    (amount > 0 && /\bSTRIPE\b/i.test(description))
  ) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "stripe-deposit",
      user: "online",
    };
  }

  if (
    /SEGURIDAD SOCIAL(.*)/i.test(description) ||
    /TESORERIA GENERAL/i.test(description) ||
    /\bTGSS\b/i.test(description) ||
    /\bQ2827003A\b/i.test(description)
  ) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "social-security-payment",
      user: null,
    };
  }

  if (/ADEUDO POR DOMICILIAC\s?N[oó]MINA(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "direct-bank-payment",
      user: null,
    };
  }

  if (
    /N[oó]MINA(.*)/i.test(description) ||
    /FINIQUITO/i.test(description) ||
    /PAGA EXTRA/i.test(description) ||
    (amount < 0 && /TRANSFERENCIAS?,?\s*ADELANTO\b/i.test(description)) ||
    (amount < 0 &&
      /TRANSFERENCIAS?/i.test(description) &&
      matchesWorkerSalaryName(description, context?.workerFullNames))
  ) {
    return {
      amount,
      description,
      date: shiftSalaryDate(date),
      rawDate: date,
      type: "salary-payment",
      user: null,
    };
  }

  if (
    /ADEUDO POR DOMICILIAC/i.test(description) ||
    /RECIBO DOMICILIADO/i.test(description) ||
    /ADEUDO A SU CARGO/i.test(description) ||
    /ADEUDO DE (AGUA|LUZ|GAS|TELEFONO|EMPRESA DE SEGURIDAD|ASESORIA)/i.test(description)
  ) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "direct-bank-payment",
      user: null,
    };
  }

  if (/TRANSFERENCIAS(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "wire-payment",
      user: null,
    };
  }

  if (/PA(GO)? CON TARJETA(.*)/i.test(description) || /COMPRA TARJETA/i.test(description)) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "credit-card-payment",
      user: null,
    };
  }

  if (amount > 0) {
    return {
      amount,
      description,
      date,
      rawDate: date,
      type: "generic-deposit",
      user: null,
    };
  }

  return {
    amount,
    description,
    date,
    rawDate: date,
    type: "generic-payment",
    user: null,
  };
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

  const firstDateMatch = /\d\d\/\d\d\/\d\d\d\d/.exec(trimmed);
  if (!firstDateMatch) return null;
  const dateStr = firstDateMatch[0];

  let rest = trimmed.replace(`${dateStr},`, "");
  const secondDateMatch = /\d\d\/\d\d\/\d\d\d\d/.exec(rest);
  if (secondDateMatch) {
    rest = rest.replace(`${secondDateMatch[0]},`, "");
  }

  const firstComma = rest.indexOf(",");
  if (firstComma === -1) return null;
  rest = rest.substring(firstComma + 1);

  for (let i = 0; i < 2; i++) {
    const idx = rest.lastIndexOf(",");
    if (idx === -1) return null;
    rest = rest.substring(0, idx);
  }

  const amountSep = rest.lastIndexOf(",");
  if (amountSep === -1) return null;
  const rawAmount = rest.substring(amountSep + 1).trim();
  const amount = Number.parseFloat(rawAmount);
  if (!Number.isFinite(amount)) return null;

  rest = rest.substring(0, amountSep);
  const trailingSep = rest.lastIndexOf(",");
  if (trailingSep === -1) return null;
  const description = rest.substring(0, trailingSep);

  const [day, month, year] = dateStr.split("/").map(Number);
  if (!year || !month || !day) return null;
  const dateMs = new Date(year, month - 1, day).getTime();
  if (!Number.isFinite(dateMs)) return null;

  return classifyBbvaEntry(
    {
      date: dateMs,
      description,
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
