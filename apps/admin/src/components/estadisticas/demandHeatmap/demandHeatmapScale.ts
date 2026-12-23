import { formatInt } from "../statsFormatters";

export type DemandHeatmapMetric = "count" | "hours";

export const DEMAND_DAY_SHORT: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

export const DEMAND_DAY_FULL: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

export function getDemandHeatColor(ratio: number): { bg: string; text: string } {
  if (ratio <= 0) return { bg: "#fafaf9", text: "#a8a29e" };
  if (ratio < 0.2) return { bg: "#eaf6e2", text: "#2d5717" };
  if (ratio < 0.4) return { bg: "#c5e8ae", text: "#224510" };
  if (ratio < 0.65) return { bg: "#87cc5d", text: "#143007" };
  if (ratio < 0.85) return { bg: "#56ab29", text: "#ffffff" };
  return { bg: "#2e6912", text: "#ffffff" };
}

export function formatHourRange(hour: number): string {
  const start = String(hour).padStart(2, "0");
  const end = String(hour + 1).padStart(2, "0");
  return `${start}:00–${end}:00`;
}

export function formatHoursDecimal(hours: number): string {
  return `${hours.toFixed(1).replace(".", ",")} h`;
}

export function readDemandMetricValue(
  entry: { count: number; hours: number } | undefined,
  metric: DemandHeatmapMetric,
): number {
  if (!entry) return 0;
  return metric === "count" ? entry.count : entry.hours;
}

export function formatCompactMetricValue(value: number, metric: DemandHeatmapMetric): string {
  return metric === "count" ? String(value) : `${value.toFixed(0)}h`;
}

export function formatTotalMetricValue(value: number, metric: DemandHeatmapMetric): string {
  return metric === "count" ? formatInt(value) : `${value.toFixed(0)}h`;
}
