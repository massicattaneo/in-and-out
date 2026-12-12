import {
  formatEur as formatDomainEur,
  formatSpanishInt,
  formatSpanishNumber,
  formatSpanishPercent,
  formatSpanishSignedPercent,
} from "@in-and-out/domain";

export type StatsPeriodPreset = "30d" | "thisMonth" | "90d" | "ytd" | "12m";

export function formatEur(value: number): string {
  return formatDomainEur(value, { decimals: 2 });
}

export function formatEurWhole(value: number): string {
  return formatDomainEur(value, { decimals: 0 });
}

export function formatCompactEur(value: number): string {
  if (!Number.isFinite(value)) return "0 €";
  if (Math.abs(value) >= 1000) {
    return `${formatSpanishNumber(value / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k €`;
  }
  return formatDomainEur(value, { decimals: 0 });
}

export function formatInt(value: number): string {
  return formatSpanishInt(value);
}

export function formatPct(value: number): string {
  return formatSpanishPercent(value, 1);
}

export function formatDelta(deltaPct: number | null): string {
  if (deltaPct === null || !Number.isFinite(deltaPct)) return "Sin ref.";
  return formatSpanishSignedPercent(deltaPct, 1);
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
