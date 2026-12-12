import {
  formatEur as formatDomainEur,
  formatSpanishInt,
  formatSpanishNumber,
  formatSpanishPercent,
  formatSpanishSignedPercent,
} from "@in-and-out/domain";

export type StatsPeriodPreset =
  "thisMonth" | "prevMonth" | "thisQuarter" | "prevQuarter" | "thisYear" | "lastYear";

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
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = toIsoDate(now);

  if (preset === "prevMonth") {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "thisQuarter") {
    const qStartMonth = Math.floor(month / 3) * 3;
    const start = new Date(year, qStartMonth, 1);
    return { fromDate: toIsoDate(start), toDate: today };
  }
  if (preset === "prevQuarter") {
    const qStartMonth = Math.floor(month / 3) * 3;
    const start = new Date(year, qStartMonth - 3, 1);
    const end = new Date(year, qStartMonth, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "thisYear") {
    const start = new Date(year, 0, 1);
    return { fromDate: toIsoDate(start), toDate: today };
  }
  if (preset === "lastYear") {
    const start = new Date(year - 1, 0, 1);
    const end = new Date(year - 1, 11, 31);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  // thisMonth default
  const start = new Date(year, month, 1);
  return { fromDate: toIsoDate(start), toDate: today };
}
