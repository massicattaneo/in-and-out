import type {
  AnnualFinancialReportData,
  AnnualReportCenterRow,
} from "../../repositories/adminAnnualReport.js";
import { PDF_COLORS } from "../pdfTheme.js";
import {
  CONTENT_WIDTH,
  drawTableHeaderRow,
  formatAnnualEur,
  formatDeltaPct,
  PAGE_MARGIN,
  type AnnualReportCanvas,
  type AnnualReportTableColumn,
} from "./reportLayout.js";

interface CenterRowDrawSpec {
  columns: readonly AnnualReportTableColumn[];
  center: AnnualReportCenterRow;
  rowIndex: number;
  y: number;
}

interface FiscalSummaryRow {
  label: string;
  value: string;
  highlighted?: boolean;
}

interface FiscalSummaryBoxSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  valueColumnWidth: number;
  highlightFill: string;
  highlightTextColor: string;
  rows: readonly FiscalSummaryRow[];
}

function buildCenterTableColumns(report: AnnualFinancialReportData): AnnualReportTableColumn[] {
  return [
    { label: "CENTRO", width: 92, align: "left" },
    { label: `INGRESOS ${report.year}`, width: 78, align: "right" },
    { label: `AÑO ${report.previousYear}`, width: 72, align: "right" },
    { label: "Δ YoY", width: 48, align: "right" },
    { label: "ONLINE ASIG.", width: 72, align: "right" },
    { label: "GASTOS ASIG.", width: 76, align: "right" },
    { label: "BENEFICIO", width: 66, align: "right" },
    { label: "CLI.", width: 23, align: "right" },
  ];
}

function resolveCenterCellColor(columnIndex: number, center: AnnualReportCenterRow): string {
  if (columnIndex === 3 && center.deltaPct !== null) {
    return center.deltaPct >= 0 ? PDF_COLORS.brandDark : "#dc2626";
  }
  if (columnIndex === 6) {
    return center.netProfitEur >= 0 ? PDF_COLORS.brandDark : "#dc2626";
  }
  return PDF_COLORS.ink;
}

function drawCenterRow(canvas: AnnualReportCanvas, spec: CenterRowDrawSpec): number {
  const { doc, fonts } = canvas;
  const { columns, center, rowIndex, y } = spec;

  if (rowIndex % 2 === 1) {
    doc.rect(PAGE_MARGIN, y, CONTENT_WIDTH, 22).fill("#fafaf9");
  }

  const values = [
    center.label,
    formatAnnualEur(center.currentRevenueEur),
    formatAnnualEur(center.previousRevenueEur),
    formatDeltaPct(center.deltaPct),
    formatAnnualEur(center.allocatedOnlineEur),
    formatAnnualEur(center.allocatedExpensesEur),
    formatAnnualEur(center.netProfitEur),
    String(center.newClientsCount),
  ];

  let cursorX = PAGE_MARGIN + 6;
  columns.forEach((col, colIdx) => {
    const isBoldCell = colIdx === 0 || colIdx === 6;
    doc
      .font(isBoldCell ? fonts.bold : fonts.regular)
      .fontSize(7.8)
      .fillColor(resolveCenterCellColor(colIdx, center))
      .text(values[colIdx] ?? "", cursorX, y + 7, {
        width: col.width - 4,
        align: col.align,
        lineBreak: false,
      });
    cursorX += col.width;
  });

  doc.rect(PAGE_MARGIN, y + 22, CONTENT_WIDTH, 0.5).fill(PDF_COLORS.borderLight);
  return y + 22;
}

export function drawCentersProfitabilityTable(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const columns = buildCenterTableColumns(report);
  let cursorY = drawTableHeaderRow(canvas, {
    columns,
    y,
    fontSize: 7,
    cellRightInset: 4,
  });

  report.centers.forEach((center, idx) => {
    cursorY = drawCenterRow(canvas, { columns, center, rowIndex: idx, y: cursorY });
  });

  return cursorY + 20;
}

function buildVatSummaryRows(report: AnnualFinancialReportData): FiscalSummaryRow[] {
  const { vat } = report;
  const resultLabel = vat.netVatPayableEur < 0 ? "RESULTADO: A COMPENSAR" : "RESULTADO: A INGRESAR";

  return [
    { label: "Base imponible repercutida (21%)", value: formatAnnualEur(vat.repercutidoBaseEur) },
    { label: "IVA Repercutido (Entradas)", value: `+${formatAnnualEur(vat.repercutidoVatEur)}` },
    { label: "Base imponible soportada", value: formatAnnualEur(vat.soportadoBaseEur) },
    { label: "IVA Soportado deducible", value: `−${formatAnnualEur(vat.soportadoVatEur)}` },
    {
      label: "ISP Intracomunitario (neto 0 €)",
      value: `${formatAnnualEur(vat.intraEuIspBaseEur)} (IVA ${formatAnnualEur(vat.intraEuIspVatEur)})`,
    },
    { label: "A compensar trimestres ant.", value: `−${formatAnnualEur(vat.carryOverCreditEur)}` },
    { label: resultLabel, value: formatAnnualEur(vat.netVatPayableEur), highlighted: true },
  ];
}

function buildExemptAndIrpfRows(report: AnnualFinancialReportData): FiscalSummaryRow[] {
  const { vat, kpis } = report;
  return [
    { label: "Salarios / Nóminas (0% IVA)", value: formatAnnualEur(vat.salariesEur) },
    { label: "Seguridad Social / TGSS (0% IVA)", value: formatAnnualEur(vat.socialSecurityEur) },
    { label: "Tributos e Impuestos (0% IVA)", value: formatAnnualEur(vat.taxesEur) },
    { label: "IRPF Alquileres estimado (Mod. 115)", value: formatAnnualEur(vat.rentIrpf115Eur) },
    {
      label: "IRPF Profesionales estimado (Mod. 111)",
      value: formatAnnualEur(vat.professionalIrpf111Eur),
    },
    { label: "Ingresos declarados (Facturas)", value: formatAnnualEur(kpis.declaredRevenueEur) },
    {
      label: "Cobertura fiscal verificada",
      value: `${vat.coveragePct.toFixed(1)}%`,
      highlighted: true,
    },
  ];
}

function drawFiscalSummaryBox(canvas: AnnualReportCanvas, box: FiscalSummaryBoxSpec): void {
  const { doc, fonts } = canvas;
  doc
    .roundedRect(box.x, box.y, box.width, box.height, 8)
    .fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(box.title, box.x + 12, box.y + 12);

  const labelWidth = box.width - box.valueColumnWidth - 20;
  const valueX = box.x + box.width - box.valueColumnWidth - 12;
  let rowY = box.y + 34;

  for (const row of box.rows) {
    if (row.highlighted) {
      doc.rect(box.x + 10, rowY - 3, box.width - 20, 22).fill(box.highlightFill);
    }
    const textColor = row.highlighted ? box.highlightTextColor : PDF_COLORS.ink;
    doc
      .font(row.highlighted ? fonts.bold : fonts.regular)
      .fontSize(row.highlighted ? 8.5 : 8)
      .fillColor(textColor)
      .text(row.label, box.x + 12, rowY + 2, { width: labelWidth, lineBreak: false })
      .text(row.value, valueX, rowY + 2, {
        width: box.valueColumnWidth,
        align: "right",
        lineBreak: false,
      });
    rowY += row.highlighted ? 24 : 21;
  }
}

export function drawAnnualFiscalSummary(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  y: number,
): number {
  const gap = 14;
  const colW = (CONTENT_WIDTH - gap) / 2;
  const boxH = 196;

  drawFiscalSummaryBox(canvas, {
    x: PAGE_MARGIN,
    y,
    width: colW,
    height: boxH,
    title: "Liquidación IVA Anual (Mod. 303 / 390)",
    valueColumnWidth: 90,
    highlightFill: "#eef7e8",
    highlightTextColor: PDF_COLORS.brandDark,
    rows: buildVatSummaryRows(report),
  });

  drawFiscalSummaryBox(canvas, {
    x: PAGE_MARGIN + colW + gap,
    y,
    width: colW,
    height: boxH,
    title: "Costes Exentos IVA y Retenciones IRPF",
    valueColumnWidth: 82,
    highlightFill: "#f5f5f4",
    highlightTextColor: PDF_COLORS.ink,
    rows: buildExemptAndIrpfRows(report),
  });

  return y + boxH + 16;
}
