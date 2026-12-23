import { centsToEur, eurToCents, type DesktopBillInfo } from "@in-and-out/domain";
import { PDF_COLORS, truncatePdfTextAtWord, type PdfFontSet } from "../pdfTheme.js";
import {
  A4_WIDTH,
  BILL_TABLE_COLUMNS,
  CONTENT_WIDTH,
  drawTableHeader,
  formatBillEuro,
  MAX_BODY_Y,
  PAGE_MARGIN,
  splitVatAmount,
  startContinuationPage,
  type BillPdfLineItem,
  type BillVatSplit,
  type CreateBillPdfInput,
} from "./billLayout.js";

export function drawClientFiscalBox(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  billInfo: DesktopBillInfo,
  startY: number,
): number {
  const clientBoxH = 86;
  doc
    .roundedRect(PAGE_MARGIN, startY, CONTENT_WIDTH, clientBoxH, 10)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandDark)
    .text("DATOS DE FACTURACIÓN DEL CLIENTE", PAGE_MARGIN + 14, startY + 12, {
      width: CONTENT_WIDTH - 28,
    });

  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(truncatePdfTextAtWord(billInfo.name, 72), PAGE_MARGIN + 14, startY + 27, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#333333")
    .text(`NIF / CIF: ${billInfo.nif}`, PAGE_MARGIN + 14, startY + 45, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  const locationLine = [billInfo.address, [billInfo.cap, billInfo.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#444444")
    .text(truncatePdfTextAtWord(locationLine, 92), PAGE_MARGIN + 14, startY + 60, {
      width: CONTENT_WIDTH - 28,
      lineBreak: false,
    });

  return startY + clientBoxH + 22;
}

function drawBillLineItemRow(params: {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  item: BillPdfLineItem;
  split: BillVatSplit;
  rowY: number;
  rowHeight: number;
  shaded: boolean;
}): void {
  const { doc, fonts, item, split, rowY, rowHeight, shaded } = params;
  if (shaded) {
    doc.roundedRect(PAGE_MARGIN, rowY, CONTENT_WIDTH, rowHeight, 4).fill("#f8faf6");
  }

  const label = item.description.trim() || "Servicios de estética";
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(truncatePdfTextAtWord(label, 52), BILL_TABLE_COLUMNS.conceptX, rowY + 8, {
      width: 255,
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#333333")
    .text(formatBillEuro(split.baseEur), BILL_TABLE_COLUMNS.baseX, rowY + 8, {
      width: 78,
      align: "right",
      lineBreak: false,
    })
    .text(formatBillEuro(split.ivaEur), BILL_TABLE_COLUMNS.ivaX, rowY + 8, {
      width: 68,
      align: "right",
      lineBreak: false,
    });

  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(formatBillEuro(split.totalEur), BILL_TABLE_COLUMNS.totalX, rowY + 8, {
      width: 76,
      align: "right",
      lineBreak: false,
    });
}

export function drawBillLineItemsTable(params: {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  input: CreateBillPdfInput;
  startY: number;
}): { cursorY: number; grandSplit: BillVatSplit } {
  const { doc, fonts, input } = params;
  let cursorY = drawTableHeader(doc, fonts, params.startY);
  const rowHeight = 26;

  let grandBaseCents = 0;
  let grandIvaCents = 0;
  let grandTotalCents = 0;

  input.items.forEach((item, index) => {
    if (cursorY + rowHeight > MAX_BODY_Y) {
      cursorY = startContinuationPage(doc, fonts, input);
    }

    const split = splitVatAmount(item.amountEur);
    grandBaseCents += eurToCents(split.baseEur);
    grandIvaCents += eurToCents(split.ivaEur);
    grandTotalCents += eurToCents(split.totalEur);

    drawBillLineItemRow({
      doc,
      fonts,
      item,
      split,
      rowY: cursorY,
      rowHeight,
      shaded: index % 2 === 1,
    });

    cursorY += rowHeight + 2;
  });

  // Sum per-line splits in integer cents so the totals box matches both the printed rows and Modelo 303.
  return {
    cursorY,
    grandSplit: {
      baseEur: centsToEur(grandBaseCents),
      ivaEur: centsToEur(grandIvaCents),
      totalEur: centsToEur(grandTotalCents),
    },
  };
}

function drawSummaryMetricRow(params: {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  label: string;
  formattedAmount: string;
  summaryX: number;
  rowY: number;
}): void {
  const { doc, fonts, label, formattedAmount, summaryX, rowY } = params;
  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#444444")
    .text(label, summaryX + 14, rowY, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(formattedAmount, summaryX + 134, rowY, {
      width: 100,
      align: "right",
      lineBreak: false,
    });
}

export function drawBillTotalsSummaryBox(params: {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  input: CreateBillPdfInput;
  grandSplit: BillVatSplit;
  cursorY: number;
}): void {
  const { doc, fonts, input, grandSplit } = params;
  const summaryH = 96;
  const summaryY =
    params.cursorY + summaryH + 16 > MAX_BODY_Y
      ? startContinuationPage(doc, fonts, input)
      : params.cursorY + 16;

  const summaryW = 248;
  const summaryX = A4_WIDTH - PAGE_MARGIN - summaryW;

  doc
    .roundedRect(summaryX, summaryY, summaryW, summaryH, 10)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

  drawSummaryMetricRow({
    doc,
    fonts,
    label: "Base Imponible",
    formattedAmount: formatBillEuro(grandSplit.baseEur),
    summaryX,
    rowY: summaryY + 14,
  });
  drawSummaryMetricRow({
    doc,
    fonts,
    label: "IVA (21%)",
    formattedAmount: formatBillEuro(grandSplit.ivaEur),
    summaryX,
    rowY: summaryY + 34,
  });

  doc
    .roundedRect(summaryX + 8, summaryY + 56, summaryW - 16, 32, 8)
    .lineWidth(1)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.brand);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.brandDark)
    .text("TOTAL", summaryX + 18, summaryY + 67, { width: 90, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.ink)
    .text(formatBillEuro(grandSplit.totalEur), summaryX + 108, summaryY + 65, {
      width: 122,
      align: "right",
      lineBreak: false,
    });
}
