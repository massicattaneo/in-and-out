import { formatEur, roundCurrency, type DesktopBillInfo } from "@in-and-out/domain";
import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  drawPdfPill,
  PDF_COLORS,
  type PdfFontSet,
} from "../pdfTheme.js";

export interface BillPdfLineItem {
  description: string;
  amountEur: number;
}

export interface CreateBillPdfInput {
  billNumber: string;
  dateStr: string;
  billInfo: DesktopBillInfo;
  items: readonly BillPdfLineItem[];
}

export interface BillVatSplit {
  baseEur: number;
  ivaEur: number;
  totalEur: number;
}

export const BILL_IVA_RATE = 0.21;

export const COMPANY_FISCAL_IDENTITY = {
  name: "HIDIME BELLEZA S.L.",
  address: "Calle Salitre 11, 29002 Málaga",
  nif: "NIF: B93140986",
  footer:
    "HIDIME BELLEZA S.L. · NIF B93140986 · Calle Salitre 11, 29002 Málaga · www.inandoutbelleza.es",
} as const;

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
export const PAGE_MARGIN = 36;
export const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
export const HEADER_HEIGHT = 136;
export const FOOTER_HEIGHT = 56;
export const MAX_BODY_Y = A4_HEIGHT - FOOTER_HEIGHT - 16;

export const BILL_TABLE_COLUMNS = {
  conceptX: PAGE_MARGIN + 12,
  baseX: PAGE_MARGIN + 275,
  ivaX: PAGE_MARGIN + 360,
  totalX: PAGE_MARGIN + 435,
} as const;

/** Splits a VAT-inclusive Euro total into Base Imponible and 21% IVA without rounding drift. */
export function splitVatAmount(totalEur: number): BillVatSplit {
  const total = roundCurrency(totalEur);
  const base = roundCurrency(total / (1 + BILL_IVA_RATE));
  const iva = roundCurrency(total - base);
  return { baseEur: base, ivaEur: iva, totalEur: total };
}

export function formatBillEuro(amount: number): string {
  return formatEur(amount, { decimals: 2 });
}

export function formatBillDateEs(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function drawCanvasBackground(doc: PDFKit.PDFDocument): void {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
}

export function drawBillHeader(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateBillPdfInput,
): void {
  doc.save();
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).clip();
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.canvasSage);
  doc
    .circle(A4_WIDTH - 40, 18, 86)
    .fillOpacity(0.55)
    .fill(PDF_COLORS.sageWash);
  doc.fillOpacity(1);
  drawPdfAppleWatermark(doc, { x: 295, y: 24, width: 92, opacity: 0.08 });
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);
  doc.restore();
  doc.rect(0, HEADER_HEIGHT - 1, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);

  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "dark" });

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(COMPANY_FISCAL_IDENTITY.name, PAGE_MARGIN, 66, { width: 270 });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#474d44")
    .text(COMPANY_FISCAL_IDENTITY.address, PAGE_MARGIN, 81, { width: 270 })
    .text(COMPANY_FISCAL_IDENTITY.nif, PAGE_MARGIN, 95, { width: 270 });

  const rightColX = A4_WIDTH - PAGE_MARGIN - 200;

  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 78,
    y: 26,
    text: "FACTURA",
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8.5,
    padX: 12,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(17)
    .fillColor(PDF_COLORS.ink)
    .text(`Nº ${input.billNumber}`, rightColX, 60, {
      width: 200,
      align: "right",
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.muted)
    .text(`Fecha: ${formatBillDateEs(input.dateStr)}`, rightColX, 86, {
      width: 200,
      align: "right",
    });
}

export function drawBillFooter(doc: PDFKit.PDFDocument, fonts: PdfFontSet): void {
  const footerY = A4_HEIGHT - FOOTER_HEIGHT;
  doc.rect(PAGE_MARGIN, footerY, CONTENT_WIDTH, 0.75).fill(PDF_COLORS.borderLight);

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.muted)
    .text(COMPANY_FISCAL_IDENTITY.footer, PAGE_MARGIN, footerY + 14, {
      width: CONTENT_WIDTH,
      align: "center",
    });
}

export function drawTableHeader(doc: PDFKit.PDFDocument, fonts: PdfFontSet, y: number): number {
  const headerH = 26;
  doc
    .roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, headerH, 6)
    .lineWidth(0.75)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.borderSage);

  doc.font(fonts.bold).fontSize(8).fillColor(PDF_COLORS.brandDark);
  doc.text("CONCEPTO", BILL_TABLE_COLUMNS.conceptX, y + 9, { width: 255, lineBreak: false });
  doc.text("BASE IMP.", BILL_TABLE_COLUMNS.baseX, y + 9, {
    width: 78,
    align: "right",
    lineBreak: false,
  });
  doc.text("IVA 21%", BILL_TABLE_COLUMNS.ivaX, y + 9, {
    width: 68,
    align: "right",
    lineBreak: false,
  });
  doc.text("TOTAL", BILL_TABLE_COLUMNS.totalX, y + 9, {
    width: 76,
    align: "right",
    lineBreak: false,
  });

  return y + headerH + 6;
}

export function startContinuationPage(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateBillPdfInput,
): number {
  doc.addPage();
  drawCanvasBackground(doc);
  doc.rect(0, 0, A4_WIDTH, 46).fill(PDF_COLORS.canvasSage);
  doc.rect(0, 0, 5, 46).fill(PDF_COLORS.brand);
  doc.rect(0, 45, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(
      `HIDIME BELLEZA S.L. · Factura Nº ${input.billNumber} · ${formatBillDateEs(input.dateStr)}`,
      PAGE_MARGIN,
      17,
      { width: CONTENT_WIDTH },
    );
  drawBillFooter(doc, fonts);
  return drawTableHeader(doc, fonts, 64);
}
