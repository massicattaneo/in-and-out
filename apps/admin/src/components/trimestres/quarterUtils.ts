import type { BbvaEntryType } from "@in-and-out/domain";

const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

export interface QuarterOption {
  id: string;
  label: string;
  shortLabel: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  fromMs: number;
  toMs: number;
}

const QUARTER_NAMES_ES: Record<1 | 2 | 3 | 4, string> = {
  1: "1T (Ene–Mar)",
  2: "2T (Abr–Jun)",
  3: "3T (Jul–Sep)",
  4: "4T (Oct–Dic)",
};

export function getQuarterStart(year: number, quarter: 1 | 2 | 3 | 4): Date {
  return new Date(year, (quarter - 1) * 3, 1, 0, 0, 0, 0);
}

export function getQuarterEnd(year: number, quarter: 1 | 2 | 3 | 4): Date {
  return new Date(year, quarter * 3, 0, 23, 59, 59, 999);
}

export function buildQuarterOptions(count = 12, now = new Date()): QuarterOption[] {
  const currentQuarterIdx = Math.floor(now.getMonth() / 3); // 0..3
  const currentYear = now.getFullYear();
  const options: QuarterOption[] = [];

  for (let offset = 0; offset < count; offset++) {
    const totalQuarters = currentYear * 4 + currentQuarterIdx - offset;
    const year = Math.floor(totalQuarters / 4);
    const quarter = ((totalQuarters % 4) + 1) as 1 | 2 | 3 | 4;
    const start = getQuarterStart(year, quarter);
    const end = getQuarterEnd(year, quarter);
    options.push({
      id: `${year}-Q${quarter}`,
      label: `${QUARTER_NAMES_ES[quarter]} ${year}`,
      shortLabel: `${quarter}T ${year}`,
      year,
      quarter,
      fromMs: start.getTime(),
      toMs: end.getTime(),
    });
  }

  return options;
}

/**
 * Legacy smart default: during the first 15 days of a new quarter, auto-select the
 * just-ended quarter (`options[1]`) because accounting closes the previous quarter.
 */
export function getDefaultQuarterOption(
  options: readonly QuarterOption[],
  now = new Date(),
): QuarterOption {
  const current = options[0]!;
  const previous = options[1] ?? current;
  return now.getTime() - current.fromMs < FIFTEEN_DAYS_MS ? previous : current;
}

export function formatShortDateEs(ms: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ms));
}

export function formatLongDateEs(ms: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(ms));
}

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function computePeriodBounds(selected: readonly QuarterOption[]): {
  fromMs: number;
  toMs: number;
  periodLabel: string;
} | null {
  if (selected.length === 0) return null;
  let fromMs = selected[0]!.fromMs;
  let toMs = selected[0]!.toMs;
  for (const q of selected) {
    if (q.fromMs < fromMs) fromMs = q.fromMs;
    if (q.toMs > toMs) toMs = q.toMs;
  }
  const periodLabel = `${formatShortDateEs(fromMs)} - ${formatShortDateEs(toMs)}`;
  return { fromMs, toMs, periodLabel };
}

export const BBVA_TYPE_META: Record<
  BbvaEntryType,
  { label: string; badgeClass: string }
> = {
  "credit-card-payment": {
    label: "Tarjeta",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  "direct-bank-payment": {
    label: "Domiciliación",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  "wire-payment": {
    label: "Transferencia",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
  },
  "generic-payment": {
    label: "Pago genérico",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
  "salary-payment": {
    label: "Nómina",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  "social-security-payment": {
    label: "Seg. Social",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
  },
  "tax-payment": {
    label: "Impuestos",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  "pos-deposit": {
    label: "TPV",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  "cash-deposit": {
    label: "Ingreso efectivo",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  "stripe-deposit": {
    label: "Online (Stripe)",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
  },
  "generic-deposit": {
    label: "Ingreso genérico",
    badgeClass: "bg-lime-50 text-lime-800 border-lime-200",
  },
};
