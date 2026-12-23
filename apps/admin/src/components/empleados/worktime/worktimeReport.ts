import {
  formatEur as formatDomainEur,
  formatSpanishNumber,
  stripTrailingSlashes,
  type AdminWorktimeWorkerContribution,
} from "@in-and-out/domain";

export type DatePreset = "this_month" | "prev_month" | "last_3_months" | "this_year" | "custom";
export type WorkerSortKey =
  "hours" | "occupancyRate" | "appointmentsCount" | "hoursDelta" | "overtimeDays";
export type SortDirection = "desc" | "asc";

export interface HourBookPdfParams {
  apiBaseUrl: string;
  fromDate: string;
  toDate: string;
  centerIndex?: number;
  workerIndex?: number;
}

export const DATE_PRESETS: ReadonlyArray<{ id: Exclude<DatePreset, "custom">; label: string }> = [
  { id: "this_month", label: "Este mes" },
  { id: "prev_month", label: "Mes anterior" },
  { id: "last_3_months", label: "Últimos 3 meses" },
  { id: "this_year", label: "Este año" },
];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatEur(value: number): string {
  return formatDomainEur(value, { decimals: "auto" });
}

export function formatHours(value: number): string {
  return `${formatSpanishNumber(value, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} h`;
}

export function formatSignedHoursDelta(delta: number): string {
  const formatted = formatSpanishNumber(delta, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return delta > 0 ? `+${formatted}` : formatted;
}

export function hoursDeltaColorClass(delta: number): string {
  if (delta > 2) return "text-amber-700";
  if (delta < -2) return "text-rose-600";
  return "text-stone-600";
}

export function isValidIsoDateRange(fromDate: string, toDate: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && /^\d{4}-\d{2}-\d{2}$/.test(toDate) && toDate >= fromDate
  );
}

export function computePresetRange(preset: Exclude<DatePreset, "custom">): {
  fromDate: string;
  toDate: string;
} {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === "this_month") {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "prev_month") {
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  if (preset === "last_3_months") {
    const start = new Date(y, m - 2, 1);
    const end = new Date(y, m + 1, 0);
    return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
  }
  return { fromDate: `${y}-01-01`, toDate: `${y}-12-31` };
}

export function occupancyBarColor(rate: number): string {
  if (rate >= 75) return "bg-[#56ab29]";
  if (rate >= 50) return "bg-amber-400";
  return "bg-rose-500";
}

export function occupancyBadgeColor(rate: number): string {
  if (rate >= 75) return "bg-emerald-50 text-emerald-800";
  if (rate >= 50) return "bg-amber-50 text-amber-800";
  return "bg-rose-50 text-rose-700";
}

export function sortWorkersByMetric(
  workers: ReadonlyArray<AdminWorktimeWorkerContribution>,
  sortKey: WorkerSortKey,
  sortDir: SortDirection,
): AdminWorktimeWorkerContribution[] {
  const list = [...workers];
  const mult = sortDir === "desc" ? -1 : 1;
  list.sort((a, b) => {
    const diff = (a[sortKey] - b[sortKey]) * mult;
    return diff !== 0 ? diff : a.workerIndex - b.workerIndex;
  });
  return list;
}

export async function downloadHourBookPdf(params: HourBookPdfParams): Promise<void> {
  const query = new URLSearchParams({
    from: params.fromDate,
    to: params.toDate,
  });
  if (params.centerIndex !== undefined) {
    query.set("centerIndex", String(params.centerIndex));
  }
  if (params.workerIndex !== undefined) {
    query.set("workerIndex", String(params.workerIndex));
  }

  const base = stripTrailingSlashes(params.apiBaseUrl);
  const res = await fetch(`${base}/api/admin/worker-hour-book?${query.toString()}`, {
    credentials: "include",
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "No se pudo descargar el PDF del Libro de Firmas.");
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `libro-firmas-${params.fromDate}-${params.toDate}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
