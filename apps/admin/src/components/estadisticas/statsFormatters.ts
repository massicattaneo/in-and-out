export type StatsPeriodPreset = "30d" | "thisMonth" | "90d" | "ytd" | "12m";

const eurFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

const eurNoDecimalsFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const intFormatter = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 0,
});

export function formatEur(value: number): string {
  return eurFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatEurWhole(value: number): string {
  return eurNoDecimalsFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatCompactEur(value: number): string {
  if (!Number.isFinite(value)) return "0 €";
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(".", ",")}k €`;
  }
  return `${Math.round(value)} €`;
}

export function formatInt(value: number): string {
  return intFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatPct(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(1).replace(".", ",")}%`;
}

export function formatDelta(deltaPct: number | null): string {
  if (deltaPct === null || !Number.isFinite(deltaPct)) return "Sin ref.";
  const sign = deltaPct > 0 ? "+" : "";
  return `${sign}${deltaPct.toFixed(1).replace(".", ",")}%`;
}

export function formatShortDateMs(ms: number): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(ms));
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getPresetDateRange(
  preset: StatsPeriodPreset,
  now = new Date(),
): { fromDate: string; toDate: string } {
  const toDate = toIsoDate(now);
  if (preset === "thisMonth") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { fromDate: toIsoDate(start), toDate };
  }
  if (preset === "ytd") {
    const start = new Date(now.getFullYear(), 0, 1);
    return { fromDate: toIsoDate(start), toDate };
  }
  if (preset === "90d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    return { fromDate: toIsoDate(start), toDate };
  }
  if (preset === "12m") {
    const start = new Date(now);
    start.setFullYear(start.getFullYear() - 1);
    start.setDate(start.getDate() + 1);
    return { fromDate: toIsoDate(start), toDate };
  }
  // 30d default
  const start = new Date(now);
  start.setDate(start.getDate() - 29);
  return { fromDate: toIsoDate(start), toDate };
}
