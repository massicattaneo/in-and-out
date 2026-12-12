import {
  formatEur as formatDomainEur,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
  type BbvaVatSource,
} from "@in-and-out/domain";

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
  return formatDomainEur(amount, { decimals: 2 });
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

export const BBVA_TYPE_META: Record<BbvaEntryType, { label: string; badgeClass: string }> = {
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

export const VAT_PROFILE_META: Record<
  BbvaVatProfile,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  standard_21: {
    label: "IVA General (21%)",
    shortLabel: "IVA 21%",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  reduced_10: {
    label: "IVA Reducido (10%)",
    shortLabel: "IVA 10%",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  super_reduced_4: {
    label: "IVA Superreducido (4%)",
    shortLabel: "IVA 4%",
    badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
  },
  rent_21_irpf_19: {
    label: "Alquiler (IVA 21% · IRPF -19%)",
    shortLabel: "Alq. 21%/-19%",
    badgeClass: "bg-violet-50 text-violet-800 border-violet-200",
  },
  professional_21_irpf_15: {
    label: "Profesional (IVA 21% · IRPF -15%)",
    shortLabel: "Prof. 21%/-15%",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
  },
  intra_eu_isp: {
    label: "Intracomunitario / ISP (Neto 0 €)",
    shortLabel: "ISP (0 €)",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  exempt_0: {
    label: "Exento / Sin IVA (0%)",
    shortLabel: "Exento 0%",
    badgeClass: "bg-stone-100 text-stone-600 border-stone-200",
  },
  non_deductible: {
    label: "No deducible",
    shortLabel: "No deduc.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const VAT_SOURCE_META: Record<BbvaVatSource, { label: string; badgeClass: string }> = {
  invoice: {
    label: "Factura",
    badgeClass: "bg-emerald-100 text-emerald-900",
  },
  manual: {
    label: "Manual",
    badgeClass: "bg-blue-50 text-blue-800",
  },
  rule: {
    label: "Regla",
    badgeClass: "bg-indigo-50 text-indigo-800",
  },
  default: {
    label: "Estimado",
    badgeClass: "bg-amber-50 text-amber-800",
  },
};

export const EXPENSE_CATEGORY_META: Record<
  BbvaExpenseCategory,
  { label: string; shortLabel: string; badgeClass: string; barClass: string }
> = {
  personal: {
    label: "Personal y Nóminas",
    shortLabel: "Personal",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    barClass: "bg-amber-500",
  },
  alquiler: {
    label: "Alquiler y Locales",
    shortLabel: "Alquiler",
    badgeClass: "bg-violet-50 text-violet-900 border-violet-200",
    barClass: "bg-violet-500",
  },
  proveedores_estetica: {
    label: "Productos y Cosmética",
    shortLabel: "Productos",
    badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-200",
    barClass: "bg-emerald-500",
  },
  suministros: {
    label: "Suministros (Luz, Agua, Tel.)",
    shortLabel: "Suministros",
    badgeClass: "bg-sky-50 text-sky-900 border-sky-200",
    barClass: "bg-sky-500",
  },
  marketing: {
    label: "Marketing y Publicidad",
    shortLabel: "Marketing",
    badgeClass: "bg-pink-50 text-pink-900 border-pink-200",
    barClass: "bg-pink-500",
  },
  software_it: {
    label: "Software y Tecnología",
    shortLabel: "Software/IT",
    badgeClass: "bg-indigo-50 text-indigo-900 border-indigo-200",
    barClass: "bg-indigo-500",
  },
  asesoria_servicios: {
    label: "Asesoría y Servicios",
    shortLabel: "Servicios",
    badgeClass: "bg-teal-50 text-teal-900 border-teal-200",
    barClass: "bg-teal-500",
  },
  seguros_banca: {
    label: "Seguros y Banca",
    shortLabel: "Seguros/Banca",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    barClass: "bg-slate-500",
  },
  prestamos: {
    label: "Préstamos y Financiación",
    shortLabel: "Préstamos",
    badgeClass: "bg-zinc-100 text-zinc-900 border-zinc-300",
    barClass: "bg-zinc-700",
  },
  impuestos: {
    label: "Impuestos y Tributos",
    shortLabel: "Impuestos",
    badgeClass: "bg-rose-50 text-rose-900 border-rose-200",
    barClass: "bg-rose-500",
  },
  equipamiento: {
    label: "Equipamiento y Local",
    shortLabel: "Equipamiento",
    badgeClass: "bg-cyan-50 text-cyan-900 border-cyan-200",
    barClass: "bg-cyan-500",
  },
  viajes_personal: {
    label: "Viajes, Ocio y Compras tarjeta",
    shortLabel: "Viajes / Ocio",
    badgeClass: "bg-orange-50 text-orange-900 border-orange-200",
    barClass: "bg-orange-400",
  },
  otros: {
    label: "Otros / Sin clasificar",
    shortLabel: "Sin clasificar",
    badgeClass: "bg-stone-100 text-stone-600 border-stone-200",
    barClass: "bg-stone-400",
  },
};
