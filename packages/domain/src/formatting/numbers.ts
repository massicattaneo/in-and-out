import { formatThousands, stripTrailingChar } from "./strings.js";

/**
 * Deterministic half-up rounding to 2 decimal places (Euro cents).
 *
 * Uses `Math.abs(safe) + Number.EPSILON` before scaling so binary floating-point
 * representations of decimal midpoints (e.g. `1.005 * 100 === 100.49999999999999`)
 * round symmetrically for positive and negative values, and normalizes `-0` to `0`.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const absRounded = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  if (absRounded === 0) return 0;
  return value < 0 ? -absRounded : absRounded;
}

/**
 * Converts a Euro decimal amount into exact integer minor units (cents).
 * Normalizes non-finite inputs and `-0` to `0`.
 */
export function eurToCents(eur: number): number {
  if (!Number.isFinite(eur)) return 0;
  const absCents = Math.round((Math.abs(eur) + Number.EPSILON) * 100);
  if (absCents === 0) return 0;
  return eur < 0 ? -absCents : absCents;
}

/**
 * Converts exact integer minor units (cents) into a normalized Euro decimal.
 * Normalizes non-finite inputs and `-0` to `0`.
 */
export function centsToEur(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  const intCents = Math.round(cents);
  if (intCents === 0) return 0;
  return intCents / 100;
}

/**
 * Sums Euro amounts in integer cents to prevent intermediate floating-point drift.
 */
export function sumCurrency(values: readonly number[]): number {
  let totalCents = 0;
  for (const value of values) {
    totalCents += eurToCents(value);
  }
  return centsToEur(totalCents);
}

/**
 * Allocates `totalCents` across `weights` using the largest-remainder (Hamilton) method.
 *
 * Algebraic invariant: when `weights` has at least one positive weight,
 * `sum(result) === Math.round(totalCents)` with zero 1-cent conservation drift.
 */
export function allocateProRataCents(totalCents: number, weights: readonly number[]): number[] {
  const count = weights.length;
  if (count === 0) return [];

  const targetCents = Number.isFinite(totalCents) ? Math.round(totalCents) : 0;
  if (targetCents === 0) return new Array<number>(count).fill(0);

  const sanitizedWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const totalWeight = sanitizedWeights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return new Array<number>(count).fill(0);
  }

  const sign = targetCents < 0 ? -1 : 1;
  const absTotal = Math.abs(targetCents);

  const shares = sanitizedWeights.map((weight, index) => {
    const exact = (absTotal * weight) / totalWeight;
    const floored = Math.floor(exact);
    return { index, floored, remainder: exact - floored, weight };
  });

  let remainderCents = absTotal - shares.reduce((acc, entry) => acc + entry.floored, 0);
  const byRemainder = [...shares].sort(
    (a, b) => b.remainder - a.remainder || b.weight - a.weight || a.index - b.index,
  );

  const allocated = shares.map((entry) => entry.floored);
  for (let i = 0; i < byRemainder.length && remainderCents > 0; i += 1) {
    const entry = byRemainder[i]!;
    if (entry.weight <= 0) continue;
    allocated[entry.index] = allocated[entry.index]! + 1;
    remainderCents -= 1;
  }

  return allocated.map((cents) => (cents === 0 ? 0 : sign * cents));
}

export interface FormatSpanishNumberOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export interface FormatEurOptions {
  /**
   * - `2` (default): always 2 decimal digits (`1.745,88 €`, `80,00 €`)
   * - `0`: rounded integer (`1.746 €`, `80 €`)
   * - `"auto"`: omits `,00` for whole numbers (`80 €`, `1.200 €`), shows 2 decimals otherwise (`54,37 €`)
   */
  decimals?: 0 | 2 | "auto";
}

function groupThousands(intPart: string): string {
  return formatThousands(intPart, ".");
}

/**
 * Formats a number in Spanish style with explicit thousands grouping for all 4+ digit numbers
 * (`1.745,88`, `12.345`, `-25,50`). Avoids `Intl.NumberFormat("es-ES")` omitting the thousands
 * separator on 4-digit numbers (`1000`–`9999`) and avoids NBSP/ICU differences across runtimes.
 */
export function formatSpanishNumber(
  value: number,
  options: FormatSpanishNumberOptions = {},
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const maxDigits = Math.max(0, Math.min(20, Math.trunc(options.maximumFractionDigits ?? 2)));
  const minDigits = Math.max(
    0,
    Math.min(maxDigits, Math.trunc(options.minimumFractionDigits ?? 0)),
  );

  const factor = 10 ** maxDigits;
  const absRounded = Math.round((Math.abs(safe) + Number.EPSILON) * factor) / factor;
  const negative = safe < 0 && absRounded > 0;
  const absFixed = absRounded.toFixed(maxDigits);

  const [rawInt = "0", rawDec = ""] = absFixed.split(".");
  const groupedInt = groupThousands(rawInt);

  let decPart = rawDec;
  if (decPart.length > minDigits) {
    decPart = stripTrailingChar(decPart, "0");
    if (decPart.length < minDigits) {
      decPart = decPart.padEnd(minDigits, "0");
    }
  }

  const sign = negative ? "-" : "";
  return decPart.length > 0 ? `${sign}${groupedInt},${decPart}` : `${sign}${groupedInt}`;
}

/** Formats an integer with Spanish thousands separators (`1.745`, `-42`, `0`). */
export function formatSpanishInt(value: number): string {
  return formatSpanishNumber(value, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/** Formats a Euro amount in Spanish style (`1.745,88 €`, `1.746 €`, `80 €`). */
export function formatEur(value: number, options: FormatEurOptions = {}): string {
  const decimals = options.decimals ?? 2;
  if (decimals === 0) {
    return `${formatSpanishInt(value)} €`;
  }
  if (decimals === "auto") {
    const safe = Number.isFinite(value) ? value : 0;
    const absRounded = Math.round((Math.abs(safe) + Number.EPSILON) * 100) / 100;
    const rounded = safe < 0 && absRounded > 0 ? -absRounded : absRounded;
    const isWhole = Math.abs(absRounded - Math.trunc(absRounded)) < 1e-9;
    return `${formatSpanishNumber(rounded, {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    })} €`;
  }
  return `${formatSpanishNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/** Formats a percentage in Spanish style (`12,5%`, `100,0%`, `0%`). */
export function formatSpanishPercent(value: number, decimals = 1): string {
  return `${formatSpanishNumber(value, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

/** Formats a signed percentage delta in Spanish style (`+12,5%`, `-3,2%`, `0,0%`). */
export function formatSpanishSignedPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  const factor = 10 ** decimals;
  const absRounded = Math.round((Math.abs(safe) + Number.EPSILON) * factor) / factor;
  const rounded = safe < 0 && absRounded > 0 ? -absRounded : absRounded;
  const prefix = rounded > 0 ? "+" : "";
  return `${prefix}${formatSpanishNumber(rounded, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}
