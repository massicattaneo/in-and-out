import type { DesktopBillInfo } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import {
  drawPdfBrandWordmark,
  drawPdfPill,
  PDF_COLORS,
  registerPdfFonts,
  truncatePdfTextAtWord,
  type PdfFontSet,
} from "./pdfTheme.js";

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

export const BILL_IVA_RATE = 0.21;

const COMPANY_INFO = {
  name: "HIDIME BELLEZA S.L.",
  address: "Calle Salitre 11, 29002 Málaga",
  nif: "NIF: B93140986",
  footer: "HIDIME BELLEZA S.L. · NIF B93140986 · Calle Salitre 11, 29002 Málaga · inandoutbelleza.es",
} as const;

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 36;
const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
const HEADER_HEIGHT = 136;
const FOOTER_HEIGHT = 56;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Splits a VAT-inclusive Euro total into Base Imponible and 21% IVA without rounding drift. */
export function splitVatAmount(totalEur: number): {
  baseEur: number;
  ivaEur: number;
  totalEur: number;
} {
  const total = roundCurrency(totalEur);
  const base = roundCurrency(total / (1 + BILL_IVA_RATE));
  const iva = roundCurrency(total - base);
  return { baseEur: base, ivaEur: iva, totalEur: total };
}

function formatBillEuro(amount: number): string {
  return `${amount.toFixed(2).replace(".", ",")} €`;
}

function formatBillDateEs(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function drawCanvasBackground(doc: PDFKit.PDFDocument) {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
}

function drawBillHeader(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateBillPdfInput,
) {
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);

  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 26, tone: "light" });

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.white)
    .text(COMPANY_INFO.name, PAGE_MARGIN, 66, { width: 270 });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(COMPANY_INFO.address, PAGE_MARGIN, 81, { width: 270 })
    .text(COMPANY_INFO.nif, PAGE_MARGIN, 95, { width: 270 });

  const rightColX = A4_WIDTH - PAGE_MARGIN - 200;

  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 78,
    y: 26,
    text: "FACTURA",
    bgColor: PDF_COLORS.lime,
    textColor: PDF_COLORS.ink,
    fontSize: 8.5,
    padX: 12,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(17)
    .fillColor(PDF_COLORS.white)
    .text(`Nº ${input.billNumber}`, rightColX, 60, {
      width: 200,
      align: "right",
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.stoneLight)
    .text(`Fecha: ${formatBillDateEs(input.dateStr)}`, rightColX, 86, {
      width: 200,
      align: "right",
    });
}

function drawBillFooter(doc: PDFKit.PDFDocument, fonts: PdfFontSet) {
  const footerY = A4_HEIGHT - FOOTER_HEIGHT;
  doc.rect(PAGE_MARGIN, footerY, CONTENT_WIDTH, 0.75).fill(PDF_COLORS.borderLight);

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.muted)
    .text(COMPANY_INFO.footer, PAGE_MARGIN, footerY + 14, {
      width: CONTENT_WIDTH,
      align: "center",
    });
}

function drawTableHeader(doc: PDFKit.PDFDocument, fonts: PdfFontSet, y: number): number {
  const headerH = 26;
  doc.roundedRect(PAGE_MARGIN, y, CONTENT_WIDTH, headerH, 6).fill(PDF_COLORS.ink);

  const colConceptX = PAGE_MARGIN + 12;
  const colBaseX = PAGE_MARGIN + 275;
  const colIvaX = PAGE_MARGIN + 360;
  const colTotalX = PAGE_MARGIN + 435;

  doc.font(fonts.bold).fontSize(8).fillColor(PDF_COLORS.white);
  doc.text("CONCEPTO", colConceptX, y + 9, { width: 255, lineBreak: false });
  doc.text("BASE IMP.", colBaseX, y + 9, { width: 78, align: "right", lineBreak: false });
  doc.text("IVA 21%", colIvaX, y + 9, { width: 68, align: "right", lineBreak: false });
  doc.text("TOTAL", colTotalX, y + 9, { width: 76, align: "right", lineBreak: false });

  return y + headerH + 6;
}

function startContinuationPage(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateBillPdfInput,
): number {
  doc.addPage();
  drawCanvasBackground(doc);
  doc.rect(0, 0, A4_WIDTH, 46).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, 46).fill(PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.white)
    .text(
      `HIDIME BELLEZA S.L. · Factura Nº ${input.billNumber} · ${formatBillDateEs(input.dateStr)}`,
      PAGE_MARGIN,
      17,
      { width: CONTENT_WIDTH },
    );
  drawBillFooter(doc, fonts);
  return drawTableHeader(doc, fonts, 64);
}

/** Generates an A4 fiscal invoice PDF for a client's billable day. */
export async function createBillPdfBuffer(input: CreateBillPdfInput): Promise<Buffer> {
  const doc = new PdfDocument({
    size: [A4_WIDTH, A4_HEIGHT],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title: `Factura ${input.billNumber} - In&Out Belleza`,
      Author: COMPANY_INFO.name,
    },
  });

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const fonts = registerPdfFonts(doc);

  drawCanvasBackground(doc);
  drawBillHeader(doc, fonts, input);
  drawBillFooter(doc, fonts);

  let cursorY = HEADER_HEIGHT + 22;
  const maxBodyY = A4_HEIGHT - FOOTER_HEIGHT - 16;

  // Client fiscal details box
  const clientBoxH = 86;
  doc
    .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, clientBoxH, 10)
    .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandDark)
    .text("DATOS DE FACTURACIÓN DEL CLIENTE", PAGE_MARGIN + 14, cursorY + 12, {
      width: CONTENT_WIDTH - 28,
    });

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(truncatePdfTextAtWord(input.billInfo.name, 72), PAGE_MARGIN + 14, cursorY + 27, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#333333")
    .text(`NIF / CIF: ${input.billInfo.nif}`, PAGE_MARGIN + 14, cursorY + 45, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  const locationLine = [
    input.billInfo.address,
    [input.billInfo.cap, input.billInfo.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(" · ");

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#444444")
    .text(truncatePdfTextAtWord(locationLine, 92), PAGE_MARGIN + 14, cursorY + 60, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  cursorY += clientBoxH + 22;

  // Line items table
  cursorY = drawTableHeader(doc, fonts, cursorY);

  const colConceptX = PAGE_MARGIN + 12;
  const colBaseX = PAGE_MARGIN + 275;
  const colIvaX = PAGE_MARGIN + 360;
  const colTotalX = PAGE_MARGIN + 435;
  const rowH = 26;

  let grandTotal = 0;

  input.items.forEach((item, index) => {
    if (cursorY + rowH > maxBodyY) {
      cursorY = startContinuationPage(doc, fonts, input);
    }

    const split = splitVatAmount(item.amountEur);
    grandTotal = roundCurrency(grandTotal + split.totalEur);

    if (index % 2 === 1) {
      doc.roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, rowH, 4).fill(PDF_COLORS.canvas);
    }

    const label = item.description.trim() || "Servicios de estética";

    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.ink)
      .text(truncatePdfTextAtWord(label, 52), colConceptX, cursorY + 8, {
        width: 255,
        lineBreak: false,
      });

    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor("#333333")
      .text(formatBillEuro(split.baseEur), colBaseX, cursorY + 8, {
        width: 78,
        align: "right",
        lineBreak: false,
      })
      .text(formatBillEuro(split.ivaEur), colIvaX, cursorY + 8, {
        width: 68,
        align: "right",
        lineBreak: false,
      });

    doc
      .font(fonts.bold)
      .fontSize(9)
      .fillColor(PDF_COLORS.ink)
      .text(formatBillEuro(split.totalEur), colTotalX, cursorY + 8, {
        width: 76,
        align: "right",
        lineBreak: false,
      });

    cursorY += rowH + 2;
  });

  // Totals summary box
  const summaryH = 96;
  if (cursorY + summaryH + 16 > maxBodyY) {
    cursorY = startContinuationPage(doc, fonts, input);
  } else {
    cursorY += 16;
  }

  const grandSplit = splitVatAmount(grandTotal);
  const summaryW = 248;
  const summaryX = A4_WIDTH - PAGE_MARGIN - summaryW;

  doc
    .roundedRect(summaryX, cursorY, summaryW, summaryH, 10)
    .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#444444")
    .text("Base Imponible", summaryX + 14, cursorY + 14, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(formatBillEuro(grandSplit.baseEur), summaryX + 134, cursorY + 14, {
      width: 100,
      align: "right",
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#444444")
    .text("IVA (21%)", summaryX + 14, cursorY + 34, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(formatBillEuro(grandSplit.ivaEur), summaryX + 134, cursorY + 34, {
      width: 100,
      align: "right",
      lineBreak: false,
    });

  doc.roundedRect(summaryX + 8, cursorY + 56, summaryW - 16, 32, 8).fill(PDF_COLORS.ink);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text("TOTAL", summaryX + 18, cursorY + 67, { width: 90, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.lime)
    .text(formatBillEuro(grandSplit.totalEur), summaryX + 108, cursorY + 65, {
      width: 122,
      align: "right",
      lineBreak: false,
    });

  doc.end();
  return done;
}
