import type { AdminStatisticsTimelinePoint } from "@in-and-out/domain";

export type TrendChartMetric = "revenue" | "appointments";

export const TREND_CHART_DIMENSIONS = {
  width: 760,
  height: 240,
  padLeft: 56,
  padRight: 16,
  padTop: 18,
  padBottom: 34,
  innerWidth: 760 - 56 - 16,
  innerHeight: 240 - 18 - 34,
} as const;

export interface TrendChartPoint {
  x: number;
  y: number;
  val: number;
  pt: AdminStatisticsTimelinePoint;
  i: number;
}

export interface TrendChartGeometry {
  points: TrendChartPoint[];
  linePath: string;
  areaPath: string;
  niceMax: number;
}

export interface TrendChartYTick {
  ratio: number;
  value: number;
  y: number;
}

export function computeNiceChartMax(values: number[], metric: TrendChartMetric): number {
  const maxVal = Math.max(1, ...values);
  if (metric === "revenue") {
    return Math.ceil((maxVal * 1.12) / 50) * 50 || 100;
  }
  return Math.ceil(maxVal * 1.15) || 5;
}

export function buildTrendChartGeometry(
  timeline: AdminStatisticsTimelinePoint[],
  metric: TrendChartMetric,
): TrendChartGeometry {
  const values = timeline.map((p) => (metric === "revenue" ? p.revenueEur : p.appointmentsCount));
  const niceMax = computeNiceChartMax(values, metric);
  const count = timeline.length;
  if (count === 0) {
    return { points: [], linePath: "", areaPath: "", niceMax };
  }

  const { padLeft, padTop, innerWidth, innerHeight } = TREND_CHART_DIMENSIONS;
  const stepX = count > 1 ? innerWidth / (count - 1) : 0;
  const points: TrendChartPoint[] = timeline.map((pt, i) => {
    const x = count > 1 ? padLeft + i * stepX : padLeft + innerWidth / 2;
    const val = values[i] ?? 0;
    const y = padTop + innerHeight - (val / niceMax) * innerHeight;
    return { x, y, val, pt, i };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const baseY = padTop + innerHeight;
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const areaPath =
    firstPoint && lastPoint
      ? `${linePath} L ${lastPoint.x.toFixed(1)} ${baseY} L ${firstPoint.x.toFixed(1)} ${baseY} Z`
      : "";

  return { points, linePath, areaPath, niceMax };
}

export function buildTrendChartYTicks(niceMax: number): TrendChartYTick[] {
  const { padTop, innerHeight } = TREND_CHART_DIMENSIONS;
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: niceMax * ratio,
    y: padTop + innerHeight - ratio * innerHeight,
  }));
}

export function computeTimelineLabelStep(pointCount: number): number {
  if (pointCount <= 10) return 1;
  if (pointCount <= 20) return 2;
  if (pointCount <= 35) return 5;
  return Math.ceil(pointCount / 8);
}
