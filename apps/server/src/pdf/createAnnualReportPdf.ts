import PdfDocument from "pdfkit";
import type { AnnualFinancialReportData } from "../repositories/adminAnnualReport.js";
import {
  drawAnnualFiscalSummary,
  drawCentersProfitabilityTable,
} from "./annualReport/centersAndFiscalSection.js";
import {
  drawExecutiveKpiCards,
  drawMonthlyBarChart,
  drawQuarterlyTable,
} from "./annualReport/executiveSummarySection.js";
import {
  drawExpenseCategoriesChart,
  drawTopSuppliersTable,
} from "./annualReport/expenseBreakdownSection.js";
import {
  drawReportPageHeader,
  drawReportSectionTitle,
  type AnnualReportCanvas,
} from "./annualReport/reportLayout.js";
import { registerPdfFonts } from "./pdfTheme.js";

const TOTAL_REPORT_PAGES = 3;

function renderExecutiveSummaryPage(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
): void {
  let y = drawReportPageHeader(canvas, report, {
    subtitle: "Resumen Ejecutivo · Evolución Mensual e IVA Trimestral",
    pageNumber: 1,
    totalPages: TOTAL_REPORT_PAGES,
  });
  y = drawExecutiveKpiCards(canvas, report, y);
  y = drawReportSectionTitle(
    canvas,
    `Evolución mensual: Ingresos vs Gastos BBVA (${report.year} vs ${report.previousYear})`,
    y,
  );
  y = drawMonthlyBarChart(canvas, report, y);
  y = drawReportSectionTitle(canvas, `Resumen por trimestres (${report.year})`, y);
  drawQuarterlyTable(canvas, report, y);
}

function renderExpenseBreakdownPage(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
): void {
  canvas.doc.addPage();
  let y = drawReportPageHeader(canvas, report, {
    subtitle: "¿Dónde va el dinero? · Distribución de Gastos y Principales Proveedores",
    pageNumber: 2,
    totalPages: TOTAL_REPORT_PAGES,
  });
  y = drawReportSectionTitle(canvas, `Distribución de gastos por tipo (${report.year})`, y);
  y = drawExpenseCategoriesChart(canvas, report, y);
  y = drawReportSectionTitle(canvas, "Principales proveedores y destinos de pago (Top 12)", y);
  drawTopSuppliersTable(canvas, report, y);
}

function renderCentersAndFiscalPage(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
): void {
  canvas.doc.addPage();
  let y = drawReportPageHeader(canvas, report, {
    subtitle: "Rentabilidad por Centro y Liquidación Fiscal Anual (Modelo 303 / 390)",
    pageNumber: 3,
    totalPages: TOTAL_REPORT_PAGES,
  });
  y = drawReportSectionTitle(
    canvas,
    `Rentabilidad por centro y comparativa YoY (${report.year} vs ${report.previousYear})`,
    y,
  );
  y = drawCentersProfitabilityTable(canvas, report, y);
  y = drawReportSectionTitle(canvas, `Resumen fiscal anual (${report.year})`, y);
  drawAnnualFiscalSummary(canvas, report, y);
}

/** Generates a 3-page executive A4 PDF financial report for a full year (or YTD). */
export function createAnnualReportPdfBuffer(report: AnnualFinancialReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PdfDocument({ size: "A4", margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const canvas: AnnualReportCanvas = { doc, fonts: registerPdfFonts(doc) };
    renderExecutiveSummaryPage(canvas, report);
    renderExpenseBreakdownPage(canvas, report);
    renderCentersAndFiscalPage(canvas, report);

    doc.end();
  });
}
