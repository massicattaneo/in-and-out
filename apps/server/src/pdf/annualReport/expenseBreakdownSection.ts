import type {
  AnnualFinancialReportData,
  AnnualReportCategoryRow,
  AnnualReportSupplierRow,
} from "../../repositories/adminAnnualReport.js";
import { PDF_COLORS, truncatePdfTextAtWord } from "../pdfTheme.js";
import {
  CONTENT_WIDTH,
  drawTableHeaderRow,
  EXPENSE_CATEGORY_STYLES,
  formatAnnualEur,
  PAGE_MARGIN,
  type AnnualReportCanvas,
  type AnnualReportTableColumn,
} from "./reportLayout.js";

interface CategoryBarRowSpec {
  row: AnnualReportCategoryRow;
  y: number;
  labelW: number;
  barX: number;
  barMaxW: number;
  maxEur: number;
}

const TOP_SUPPLIERS_COLUMNS: readonly AnnualReportTableColumn[] = [
  { label: "#", width: 24, align: "left" },
  { label: "PROVEEDOR / DESTINO", width: 205, align: "left" },
  { label: "CATEGORÍA", width: 122, align: "left" },
  { label: "PAGOS", width: 46, align: "right" },
  { label: "TOTAL", width: 78, align: "right" },
  { label: "% GASTO", width: 52, align: "right" },
];

function drawCategoryBarRow(canvas: AnnualReportCanvas, spec: CategoryBarRowSpec): void {
  const { doc, fonts } = canvas;
  const { row, y, labelW, barX, barMaxW, maxEur } = spec;
  const style = EXPENSE_CATEGORY_STYLES[row.category];
  const barW = Math.max(3, (row.totalEur / maxEur) * barMaxW);

  doc.circle(PAGE_MARGIN + 12, y + 7, 3.5).fill(style.color);
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.ink)
    .text(truncatePdfTextAtWord(style.label, 26), PAGE_MARGIN + 20, y + 3, {
      width: labelW - 16,
      lineBreak: false,
    });

  doc.roundedRect(barX, y + 3, barMaxW, 9, 4).fill("#e7e5e4");
  doc.roundedRect(barX, y + 3, barW, 9, 4).fill(style.color);

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.ink)
    .text(formatAnnualEur(row.totalEur), barX + barMaxW + 8, y + 3, {
      width: 68,
      align: "right",
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.muted)
    .text(`${row.pct.toFixed(1)}%`, barX + barMaxW + 78, y + 3.5, {
      width: 34,
      align: "right",
      lineBreak: false,
    });
}

/** Draws a vector horizontal bar chart for expense categories ("¿Dónde va el dinero?"). */
export function drawExpenseCategoriesChart(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const { doc, fonts } = canvas;
  const rows = report.categories;
  const topCategory = rows[0];

  if (!topCategory) {
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.muted)
      .text("No hay gastos BBVA registrados en este año.", PAGE_MARGIN, y + 8);
    return y + 32;
  }

  const rowH = 22;
  const boxH = rows.length * rowH + 18;
  doc
    .roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, boxH, 8)
    .fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  const labelW = 152;
  const barX = PAGE_MARGIN + labelW + 8;
  const rightAmountW = 118;
  const barMaxW = CONTENT_WIDTH - labelW - rightAmountW - 22;
  const maxEur = Math.max(1, topCategory.totalEur);

  let rowY = y + 10;
  for (const row of rows) {
    drawCategoryBarRow(canvas, { row, y: rowY, labelW, barX, barMaxW, maxEur });
    rowY += rowH;
  }

  return y + boxH + 18;
}

function drawSupplierRow(
  canvas: AnnualReportCanvas,
  supplier: AnnualReportSupplierRow,
  rowIndex: number,
  y: number,
): number {
  const { doc, fonts } = canvas;
  if (rowIndex % 2 === 1) {
    doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 20).fill("#fafaf9");
  }

  const values = [
    String(rowIndex + 1),
    truncatePdfTextAtWord(supplier.name, 34),
    truncatePdfTextAtWord(EXPENSE_CATEGORY_STYLES[supplier.category].label, 22),
    String(supplier.count),
    formatAnnualEur(supplier.totalEur),
    `${supplier.pct.toFixed(1)}%`,
  ];

  let cursorX = PAGE_MARGIN + 6;
  TOP_SUPPLIERS_COLUMNS.forEach((col, colIdx) => {
    const isBoldCell = colIdx === 1 || colIdx === 4;
    const isMutedCell = colIdx === 0 || colIdx === 2;
    doc
      .font(isBoldCell ? fonts.bold : fonts.regular)
      .fontSize(8)
      .fillColor(isMutedCell ? PDF_COLORS.muted : PDF_COLORS.ink)
      .text(values[colIdx] ?? "", cursorX, y + 6, {
        width: col.width - 6,
        align: col.align,
        lineBreak: false,
      });
    cursorX += col.width;
  });

  doc.rect(PAGE_MARGIN, y + 20, CONTENT_WIDTH, 0.5).fill(PDF_COLORS.borderLight);
  return y + 20;
}

export function drawTopSuppliersTable(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  let cursorY = drawTableHeaderRow(canvas, { columns: TOP_SUPPLIERS_COLUMNS, y });
  report.topSuppliers.forEach((supplier, idx) => {
    cursorY = drawSupplierRow(canvas, supplier, idx, cursorY);
  });
  return cursorY + 16;
}
