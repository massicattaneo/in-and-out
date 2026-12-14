import { formatThousands, stripTrailingChar } from "./strings.js";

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
