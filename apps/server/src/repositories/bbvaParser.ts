import type { BbvaEntryType, LegacyCenterId } from "@in-and-out/domain";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

export interface RawBbvaCsvRow {
  date: number;
  description: string;
  amount: number;
}

export interface ParsedBbvaEntry {
  date: number;
  description: string;
  amount: number;
  type: BbvaEntryType;
  user: LegacyCenterId | null;
}

/**
 * Classifies a raw BBVA statement row into one of the 11 canonical BBVA types and applies
 * the legacy accounting date shifts (POS Monday settlements -> Friday; early-month salaries -> previous month).
 */
export function classifyBbvaEntry({ date, description, amount }: RawBbvaCsvRow): ParsedBbvaEntry {
  if (/LIQUIDACION REMESA DE COMERCIOS(.*)/.test(description)) {
    const shifted = new Date(date);
    shifted.setTime(shifted.getTime() - (shifted.getDay() === 1 ? 3 : 1) * ONE_DAY_MS);
    return {
      amount,
      description,
      date: shifted.getTime(),
      type: "pos-deposit",
      user: null,
    };
  }

  if (/IMPUESTOS(.*)/i.test(description) || /TRIBUTOS(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "tax-payment",
      user: null,
    };
  }

  if (/INGRESO EN EFECTIVO(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "cash-deposit",
      user: null,
    };
  }

  if (/ORDEN PA RECIBIDA EN EUROS(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "stripe-deposit",
      user: "online",
    };
  }

  if (/SEGURIDAD SOCIAL(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "social-security-payment",
      user: null,
    };
  }

  if (/ADEUDO POR DOMICILIAC\s?N[oó]MINA(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "direct-bank-payment",
      user: null,
    };
  }

  if (/N[oó]MINA(.*)/i.test(description)) {
    const shifted = new Date(date);
    if (shifted.getDate() >= 1 && shifted.getDate() < 15) {
      shifted.setDate(1);
      shifted.setHours(0, 0, 0, 0);
      shifted.setTime(shifted.getTime() - EIGHT_HOURS_MS);
    }
    return {
      amount,
      description,
      date: shifted.getTime(),
      type: "salary-payment",
      user: null,
    };
  }

  if (/TRANSFERENCIAS(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "wire-payment",
      user: null,
    };
  }

  if (/PA CON TARJETA(.*)/i.test(description)) {
    return {
      amount,
      description,
      date,
      type: "credit-card-payment",
      user: null,
    };
  }

  if (amount > 0) {
    return {
      amount,
      description,
      date,
      type: "generic-deposit",
      user: null,
    };
  }

  return {
    amount,
    description,
    date,
    type: "generic-payment",
    user: null,
  };
}

/**
 * Parses a single BBVA CSV data row matching the legacy export layout:
 * `DD/MM/YYYY,DD/MM/YYYY,<concept>,<description...>,<extra>,<amount>,<currency>,<balance>`
 */
export function parseBbvaCsvLine(line: string): ParsedBbvaEntry | null {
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

  return classifyBbvaEntry({
    date: dateMs,
    description,
    amount,
  });
}

/** Parses a BBVA CSV file buffer, skipping the header line and ignoring malformed/blank rows. */
export function parseBbvaCsvBuffer(buffer: Buffer): ParsedBbvaEntry[] {
  const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).slice(1);
  const entries: ParsedBbvaEntry[] = [];

  for (const line of lines) {
    const parsed = parseBbvaCsvLine(line);
    if (parsed) {
      entries.push(parsed);
    }
  }

  return entries;
}

/** Builds a deterministic deduplication key matching all 5 canonical BBVA fields. */
export function buildBbvaEntryKey(entry: ParsedBbvaEntry): string {
  return `${entry.date}|${entry.amount}|${entry.type}|${entry.user ?? ""}|${entry.description}`;
}
