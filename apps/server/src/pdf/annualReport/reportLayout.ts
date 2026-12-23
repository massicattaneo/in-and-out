import { formatEur, type BbvaExpenseCategory } from "@in-and-out/domain";
import type { AnnualFinancialReportData } from "../../repositories/adminAnnualReport.js";
import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  drawPdfPill,
  PDF_COLORS,
  type PdfFontSet,
} from "../pdfTheme.js";

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
export const PAGE_MARGIN = 34;
export const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
export const FOOTER_Y = A4_HEIGHT - 36;

export interface AnnualReportCanvas {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
}

export interface AnnualReportHeaderSpec {
  subtitle: string;
  pageNumber: number;
  totalPages: number;
}

export interface AnnualReportTableColumn {
  label: string;
  width: number;
  align: "left" | "right";
}

export interface TableHeaderRowSpec {
  columns: readonly AnnualReportTableColumn[];
  y: number;
  fontSize?: number;
  cellRightInset?: number;
}

export const EXPENSE_CATEGORY_STYLES: Record<
  BbvaExpenseCategory,
  { label: string; color: string }
> = {
  personal: { label: "Personal y Nóminas", color: "#d97706" },
  alquiler: { label: "Alquiler y Locales", color: "#7c3aed" },
  proveedores_estetica: { label: "Productos y Cosmética", color: "#10b981" },
  suministros: { label: "Suministros (Luz, Agua, Tel.)", color: "#0284c7" },
  marketing: { label: "Marketing y Publicidad", color: "#ec4899" },
  software_it: { label: "Software y Tecnología", color: "#4f46e5" },
  asesoria_servicios: { label: "Asesoría y Servicios", color: "#0d9488" },
  seguros_banca: { label: "Seguros y Banca", color: "#64748b" },
  prestamos: { label: "Préstamos y Financiación", color: "#475569" },
  impuestos: { label: "Impuestos y Tributos", color: "#e11d48" },
  equipamiento: { label: "Equipamiento y Local", color: "#0891b2" },
  viajes_personal: { label: "Viajes, Ocio y Tarjeta", color: "#f97316" },
  otros: { label: "Otros / Sin clasificar", color: "#78716c" },
};

export function formatAnnualEur(value: number): string {
  return formatEur(value, { decimals: 2 });
}

export function formatCompactEur(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return `${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}k €`;
  }
  return `${Math.round(value)} €`;
}

export function formatDeltaPct(value: number | null): string {
  if (value === null) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

export function formatSpanishDate(ms: number): string {
  const date = new Date(ms);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()}`;
}

export function drawReportPageHeader(
  canvas: AnnualReportCanvas,
  report: AnnualFinancialReportData,
  header: AnnualReportHeaderSpec,
): number {
  const { doc, fonts } = canvas;
  const { subtitle, pageNumber, totalPages } = header;
  const headerH = pageNumber === 1 ? 86 : 68;
  const subtitleY = pageNumber === 1 ? 56 : 44;

  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
  doc.save();
  doc.rect(0, 0, A4_WIDTH, headerH).clip();
  doc.rect(0, 0, A4_WIDTH, headerH).fill(PDF_COLORS.canvasSage);
  doc
    .circle(A4_WIDTH - 44, 14, 72)
    .fillOpacity(0.55)
    .fill(PDF_COLORS.sageWash);
  doc.fillOpacity(1);
  drawPdfAppleWatermark(doc, { x: 280, y: 12, width: 64, opacity: 0.08 });
  doc.rect(0, 0, 5, headerH).fill(PDF_COLORS.brand);
  doc.restore();
  doc.rect(0, headerH - 1, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);

  drawPdfBrandWordmark(doc, fonts, {
    x: PAGE_MARGIN,
    y: pageNumber === 1 ? 18 : 14,
    tone: "dark",
  });

  const pillText = report.isCurrentYear
    ? `INFORME ANUAL ${report.year} (EN CURSO)`
    : `INFORME ANUAL ${report.year}`;
  doc.font(fonts.bold).fontSize(8);
  const pillW = doc.widthOfString(pillText) + 20;
  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - pillW,
    y: 18,
    text: pillText,
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#474d44")
    .text(subtitle, PAGE_MARGIN, subtitleY, { width: 350, lineBreak: false });

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(PDF_COLORS.muted)
    .text(
      `Generado: ${formatSpanishDate(report.generatedAtMs)} · Pág. ${pageNumber}/${totalPages}`,
      A4_WIDTH - PAGE_MARGIN - 180,
      subtitleY,
      { width: 180, align: "right", lineBreak: false },
    );

  drawReportPageFooter(canvas, report.year, pageNumber, totalPages);
  return headerH + 18;
}

function drawReportPageFooter(
  canvas: AnnualReportCanvas,
  year: number,
  pageNumber: number,
  totalPages: number,
): void {
  const { doc, fonts } = canvas;
  doc.rect(PAGE_MARGIN, FOOTER_Y - 6, CONTENT_WIDTH, 0.75).fill(PDF_COLORS.borderLight);
  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.muted)
    .text(
      `HIDIME BELLEZA S.L. · NIF B93140986 · Informe Financiero Anual ${year} · Página ${pageNumber} de ${totalPages}`,
      PAGE_MARGIN,
      FOOTER_Y + 2,
      { width: CONTENT_WIDTH, align: "center", lineBreak: false },
    );
}

export function drawReportSectionTitle(
  canvas: AnnualReportCanvas,
  title: string,
  y: number,
): number {
  const { doc, fonts } = canvas;
  doc.rect(PAGE_MARGIN, y + 2, 3, 12).fill(PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(title, PAGE_MARGIN + 9, y, { lineBreak: false });
  return y + 20;
}

export function drawTableHeaderRow(canvas: AnnualReportCanvas, spec: TableHeaderRowSpec): number {
  const { doc, fonts } = canvas;
  const fontSize = spec.fontSize ?? 7.2;
  const rightInset = spec.cellRightInset ?? 6;

  doc
    .roundedRect(PAGE_MARGIN, spec.y, CONTENT_WIDTH, 22, 4)
    .lineWidth(0.75)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.borderSage);
  let cursorX = PAGE_MARGIN + 6;
  doc.font(fonts.bold).fontSize(fontSize).fillColor(PDF_COLORS.brandDark);
  for (const col of spec.columns) {
    doc.text(col.label, cursorX, spec.y + 7, {
      width: col.width - rightInset,
      align: col.align,
      lineBreak: false,
    });
    cursorX += col.width;
  }
  return spec.y + 24;
}
