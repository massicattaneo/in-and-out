import { formatEur } from "@in-and-out/domain";
import { drawPdfBrandWordmark, PDF_COLORS, type PdfFontSet } from "../pdfTheme.js";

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
    "HIDIME BELLEZA S.L. · NIF B93140986 · Calle Salitre 11, 29002 Málaga · inandoutbelleza.es",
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
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);
  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "light" });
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
