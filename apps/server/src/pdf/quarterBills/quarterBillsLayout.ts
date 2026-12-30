import { formatEur } from "@in-and-out/domain";
import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  PDF_COLORS,
  type PdfFontSet,
} from "../pdfTheme.js";

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
export const PAGE_MARGIN = 36;
export const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
export const HEADER_HEIGHT = 128;

export const COMPANY_LEGAL_DETAILS = {
  name: "HIDIME BELLEZA S.L.",
  address: "Calle Salitre 11, 29002 Málaga",
  nif: "NIF: B93140986",
  footer:
    "HIDIME BELLEZA S.L. · NIF B93140986 · Calle Salitre 11, 29002 Málaga · www.inandoutbelleza.es",
} as const;

export interface QuarterBillsCanvas {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
}

export function formatEuro(amount: number): string {
  return formatEur(amount, { decimals: 2 });
}

export function formatDateEs(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMonthYearEs(timestampMs: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    month: "short",
    year: "numeric",
  }).format(new Date(timestampMs));
}

export function drawPageShell({ doc, fonts }: QuarterBillsCanvas): void {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
  doc.save();
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).clip();
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.canvasSage);
  doc
    .circle(A4_WIDTH - 40, 18, 84)
    .fillOpacity(0.55)
    .fill(PDF_COLORS.sageWash);
  doc.fillOpacity(1);
  drawPdfAppleWatermark(doc, { x: 295, y: 20, width: 90, opacity: 0.08 });
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);
  doc.restore();
  doc.rect(0, HEADER_HEIGHT - 1, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);
  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "dark" });
}

export function drawPageFooter({ doc, fonts }: QuarterBillsCanvas): void {
  doc
    .moveTo(PAGE_MARGIN, A4_HEIGHT - 44)
    .lineTo(A4_WIDTH - PAGE_MARGIN, A4_HEIGHT - 44)
    .lineWidth(0.5)
    .strokeColor(PDF_COLORS.borderLight)
    .stroke();
  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor("#666666")
    .text(COMPANY_LEGAL_DETAILS.footer, PAGE_MARGIN, A4_HEIGHT - 34, {
      width: CONTENT_WIDTH,
      align: "center",
      lineBreak: false,
    });
}

export function startContinuationPage(canvas: QuarterBillsCanvas): void {
  drawPageFooter(canvas);
  canvas.doc.addPage();
  canvas.doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
}
