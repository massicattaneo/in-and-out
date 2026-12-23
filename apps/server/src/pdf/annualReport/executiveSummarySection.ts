import type {
  AnnualFinancialReportData,
  AnnualReportMonthRow,
  AnnualReportQuarterRow,
} from "../../repositories/adminAnnualReport.js";
import { PDF_COLORS } from "../pdfTheme.js";
import {
  CONTENT_WIDTH,
  drawTableHeaderRow,
  formatAnnualEur,
  formatCompactEur,
  formatDeltaPct,
  PAGE_MARGIN,
  type AnnualReportCanvas,
  type AnnualReportTableColumn,
} from "./reportLayout.js";

interface KpiCardSpec {
  label: string;
  value: string;
  sub: string;
  accent: string;
}

interface MonthlyChartPlotArea {
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  leftPad: number;
}

interface TrendPoint {
  x: number;
  y: number;
}

const QUARTERLY_COLUMNS: readonly AnnualReportTableColumn[] = [
  { label: "TRIM.", width: 52, align: "left" },
  { label: "INGRESOS", width: 74, align: "right" },
  { label: "GASTOS BBVA", width: 78, align: "right" },
  { label: "BENEFICIO", width: 74, align: "right" },
  { label: "IVA REPERC.", width: 74, align: "right" },
  { label: "IVA SOPORT.", width: 74, align: "right" },
  { label: "NETO IVA", width: 66, align: "right" },
  { label: "CLI.", width: 35, align: "right" },
];

function buildExecutiveKpiCards(report: AnnualFinancialReportData): KpiCardSpec[] {
  const marginText = report.kpis.marginPct !== null ? `${report.kpis.marginPct.toFixed(1)}%` : "—";
  const vatRefund = report.vat.netVatPayableEur < 0;

  return [
    {
      label: "INGRESOS TOTALES",
      value: formatAnnualEur(report.kpis.totalRevenueEur),
      sub: `vs ${report.previousYear}: ${formatDeltaPct(report.kpis.revenueYoYPct)}`,
      accent: PDF_COLORS.brand,
    },
    {
      label: "GASTOS BBVA",
      value: formatAnnualEur(report.kpis.totalExpensesEur),
      sub: `${report.categories.length} categorías activas`,
      accent: "#e11d48",
    },
    {
      label: "BENEFICIO NETO",
      value: formatAnnualEur(report.kpis.netResultEur),
      sub: `Margen: ${marginText}`,
      accent: report.kpis.netResultEur >= 0 ? PDF_COLORS.brandDark : "#dc2626",
    },
    {
      label: vatRefund ? "IVA A COMPENSAR" : "IVA ANUAL (MOD. 303)",
      value: formatAnnualEur(Math.abs(report.vat.netVatPayableEur)),
      sub: `${report.vat.coveragePct.toFixed(0)}% gastos verificados`,
      accent: vatRefund ? "#0284c7" : PDF_COLORS.ink,
    },
  ];
}

export function drawExecutiveKpiCards(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const { doc, fonts } = canvas;
  const gap = 10;
  const cardW = (CONTENT_WIDTH - gap * 3) / 4;
  const cardH = 62;
  const cards = buildExecutiveKpiCards(report);

  cards.forEach((card, idx) => {
    const x = PAGE_MARGIN + idx * (cardW + gap);
    doc.roundedRect(x, y, cardW, cardH, 6).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);
    doc.rect(x, y, cardW, 3).fill(card.accent);

    doc
      .font(fonts.bold)
      .fontSize(7)
      .fillColor(PDF_COLORS.muted)
      .text(card.label, x + 9, y + 10, { width: cardW - 18, lineBreak: false });

    doc
      .font(fonts.bold)
      .fontSize(12.5)
      .fillColor(PDF_COLORS.ink)
      .text(card.value, x + 9, y + 24, { width: cardW - 18, lineBreak: false });

    doc
      .font(fonts.regular)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.muted)
      .text(card.sub, x + 9, y + 44, { width: cardW - 18, lineBreak: false });
  });

  return y + cardH + 18;
}

function drawMonthlyChartLegend(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): void {
  const { doc, fonts } = canvas;
  doc.rect(PAGE_MARGIN + 14, y + 9, 8, 8).fill(PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.ink)
    .text(`Ingresos ${report.year}`, PAGE_MARGIN + 26, y + 9, { lineBreak: false });

  doc.rect(PAGE_MARGIN + 106, y + 9, 8, 8).fill("#e11d48");
  doc.text(`Gastos BBVA ${report.year}`, PAGE_MARGIN + 118, y + 9, { lineBreak: false });

  doc.rect(PAGE_MARGIN + 220, y + 12, 10, 2).fill("#9ca3af");
  doc
    .font(fonts.regular)
    .fillColor(PDF_COLORS.muted)
    .text(`Ingresos ${report.previousYear}`, PAGE_MARGIN + 234, y + 9, { lineBreak: false });
}

function computeChartCeiling(months: readonly AnnualReportMonthRow[]): number {
  let maxVal = 1000;
  for (const month of months) {
    maxVal = Math.max(maxVal, month.revenueEur, month.expensesEur, month.previousYearRevenueEur);
  }
  // Round ceiling up to a clean half-decade grid step
  const step = Math.pow(10, Math.floor(Math.log10(maxVal))) / 2;
  return Math.ceil(maxVal / step) * step;
}

function drawMonthlyChartGrid(
  canvas: AnnualReportCanvas,
  plot: MonthlyChartPlotArea,
  niceMax: number,
): void {
  const { doc, fonts } = canvas;
  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const gridY = plot.plotY + plot.plotH - ratio * plot.plotH;
    doc
      .strokeColor("#e5e7eb")
      .lineWidth(0.6)
      .moveTo(plot.plotX, gridY)
      .lineTo(plot.plotX + plot.plotW, gridY)
      .stroke();

    doc
      .font(fonts.regular)
      .fontSize(7)
      .fillColor(PDF_COLORS.muted)
      .text(formatCompactEur(niceMax * ratio), PAGE_MARGIN + 4, gridY - 4, {
        width: plot.leftPad - 10,
        align: "right",
        lineBreak: false,
      });
  }
}

function drawMonthlyChartBars(
  canvas: AnnualReportCanvas,
  plot: MonthlyChartPlotArea,
  months: readonly AnnualReportMonthRow[],
  niceMax: number,
): TrendPoint[] {
  const { doc, fonts } = canvas;
  const slotW = plot.plotW / 12;
  const barW = Math.min(13, (slotW - 10) / 2);
  const prevPoints: TrendPoint[] = [];

  months.forEach((month, idx) => {
    const centerX = plot.plotX + idx * slotW + slotW / 2;
    const revH = niceMax > 0 ? (month.revenueEur / niceMax) * plot.plotH : 0;
    const expH = niceMax > 0 ? (month.expensesEur / niceMax) * plot.plotH : 0;

    if (revH > 0) {
      doc
        .roundedRect(centerX - barW - 1, plot.plotY + plot.plotH - revH, barW, revH, 2)
        .fill(PDF_COLORS.brand);
    }
    if (expH > 0) {
      doc.roundedRect(centerX + 1, plot.plotY + plot.plotH - expH, barW, expH, 2).fill("#e11d48");
    }

    const prevH = niceMax > 0 ? (month.previousYearRevenueEur / niceMax) * plot.plotH : 0;
    prevPoints.push({ x: centerX, y: plot.plotY + plot.plotH - prevH });

    doc
      .font(fonts.bold)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.ink)
      .text(month.label, plot.plotX + idx * slotW, plot.plotY + plot.plotH + 6, {
        width: slotW,
        align: "center",
        lineBreak: false,
      });
  });

  return prevPoints;
}

function drawPreviousYearTrendLine(
  canvas: AnnualReportCanvas,
  prevPoints: readonly TrendPoint[],
): void {
  const firstPoint = prevPoints[0];
  if (!firstPoint || prevPoints.length < 2) return;

  const { doc } = canvas;
  doc.save();
  doc.strokeColor("#6b7280").lineWidth(1.25);
  doc.moveTo(firstPoint.x, firstPoint.y);
  for (const point of prevPoints.slice(1)) {
    doc.lineTo(point.x, point.y);
  }
  doc.stroke();
  for (const point of prevPoints) {
    doc.circle(point.x, point.y, 2).fill("#6b7280");
  }
  doc.restore();
}

/** Draws a crisp 12-month vector grouped bar chart (Ingresos vs Gastos BBVA). */
export function drawMonthlyBarChart(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const chartH = 160;
  const leftPad = 48;
  const rightPad = 10;
  const topPad = 24;
  const bottomPad = 26;
  const boxH = chartH + topPad + bottomPad;

  canvas.doc
    .roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, boxH, 8)
    .fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  drawMonthlyChartLegend(canvas, report, y);

  const plot: MonthlyChartPlotArea = {
    plotX: PAGE_MARGIN + leftPad,
    plotY: y + topPad,
    plotW: CONTENT_WIDTH - leftPad - rightPad,
    plotH: chartH,
    leftPad,
  };
  const niceMax = computeChartCeiling(report.months);

  drawMonthlyChartGrid(canvas, plot, niceMax);
  const prevPoints = drawMonthlyChartBars(canvas, plot, report.months, niceMax);

  if (report.kpis.previousYearRevenueEur > 0) {
    drawPreviousYearTrendLine(canvas, prevPoints);
  }

  return y + boxH + 18;
}

function drawQuarterRow(
  canvas: AnnualReportCanvas,
  quarter: AnnualReportQuarterRow,
  rowIndex: number,
  y: number,
): number {
  const { doc, fonts } = canvas;
  if (rowIndex % 2 === 1) {
    doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 20).fill("#fafaf9");
  }

  const values = [
    quarter.label,
    formatAnnualEur(quarter.revenueEur),
    formatAnnualEur(quarter.expensesEur),
    formatAnnualEur(quarter.netEur),
    formatAnnualEur(quarter.vatRepercutidoEur),
    formatAnnualEur(quarter.vatSoportadoEur),
    formatAnnualEur(quarter.vatNetEur),
    String(quarter.newClientsCount),
  ];

  let cursorX = PAGE_MARGIN + 6;
  doc.font(fonts.regular).fontSize(8).fillColor(PDF_COLORS.ink);
  QUARTERLY_COLUMNS.forEach((col, colIdx) => {
    doc.font(colIdx === 0 ? fonts.bold : fonts.regular);
    doc.text(values[colIdx] ?? "", cursorX, y + 6, {
      width: col.width - 6,
      align: col.align,
      lineBreak: false,
    });
    cursorX += col.width;
  });

  doc.rect(PAGE_MARGIN, y + 20, CONTENT_WIDTH, 0.5).fill(PDF_COLORS.borderLight);
  return y + 20;
}

function drawQuarterlyTotalsRow(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const { doc, fonts } = canvas;
  doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 24).fill("#eef7e8");

  const totals = [
    "TOTAL",
    formatAnnualEur(report.kpis.totalRevenueEur),
    formatAnnualEur(report.kpis.totalExpensesEur),
    formatAnnualEur(report.kpis.netResultEur),
    formatAnnualEur(report.vat.repercutidoVatEur),
    formatAnnualEur(report.vat.soportadoVatEur),
    formatAnnualEur(report.vat.netVatPayableEur),
    String(report.kpis.newClientsCount),
  ];

  let cursorX = PAGE_MARGIN + 6;
  doc.font(fonts.bold).fontSize(8.2).fillColor(PDF_COLORS.ink);
  QUARTERLY_COLUMNS.forEach((col, colIdx) => {
    doc.text(totals[colIdx] ?? "", cursorX, y + 7, {
      width: col.width - 6,
      align: col.align,
      lineBreak: false,
    });
    cursorX += col.width;
  });

  return y + 32;
}

export function drawQuarterlyTable(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  let cursorY = drawTableHeaderRow(canvas, { columns: QUARTERLY_COLUMNS, y });
  report.quarters.forEach((quarter, idx) => {
    cursorY = drawQuarterRow(canvas, quarter, idx, cursorY);
  });
  return drawQuarterlyTotalsRow(canvas, report, cursorY);
}
