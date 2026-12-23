import type { QuarterBillPdfGroup } from "../../repositories/adminFinance.js";
import { splitVatAmount } from "../createBillPdf.js";
import { drawPdfPill, PDF_COLORS, truncatePdfTextAtWord } from "../pdfTheme.js";
import {
  A4_HEIGHT,
  A4_WIDTH,
  COMPANY_LEGAL_DETAILS,
  CONTENT_WIDTH,
  drawPageFooter,
  drawPageShell,
  formatDateEs,
  formatEuro,
  HEADER_HEIGHT,
  PAGE_MARGIN,
  startContinuationPage,
  type QuarterBillsCanvas,
} from "./quarterBillsLayout.js";

const BILL_TABLE_COLUMNS = {
  indexX: PAGE_MARGIN + 10,
  descriptionX: PAGE_MARGIN + 38,
  baseX: PAGE_MARGIN + 310,
  vatX: PAGE_MARGIN + 388,
  totalX: PAGE_MARGIN + 438,
} as const;

const BILL_ITEM_ROW_HEIGHT = 26;

function drawBillHeader(canvas: QuarterBillsCanvas, bill: QuarterBillPdfGroup): void {
  const { doc, fonts } = canvas;
  drawPageShell(canvas);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(COMPANY_LEGAL_DETAILS.name, PAGE_MARGIN, 64, { width: 260 });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#474d44")
    .text(COMPANY_LEGAL_DETAILS.address, PAGE_MARGIN, 79, { width: 260 })
    .text(COMPANY_LEGAL_DETAILS.nif, PAGE_MARGIN, 93, { width: 260 });

  const rightX = A4_WIDTH - PAGE_MARGIN - 200;
  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 78,
    y: 24,
    text: "FACTURA",
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8.5,
    padX: 12,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(16)
    .fillColor(PDF_COLORS.ink)
    .text(`Nº ${bill.billNumber}`, rightX, 58, { width: 200, align: "right" });
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.muted)
    .text(`Fecha: ${formatDateEs(bill.dateStr)}`, rightX, 82, { width: 200, align: "right" });
}

function formatClientAddressLine(billInfo: QuarterBillPdfGroup["billInfo"]): string {
  return [
    billInfo.nif ? `NIF: ${billInfo.nif}` : "",
    billInfo.address,
    [billInfo.cap, billInfo.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(" · ");
}

function drawBillClientCard(
  { doc, fonts }: QuarterBillsCanvas,
  bill: QuarterBillPdfGroup,
  cursorY: number,
): number {
  doc
    .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 62, 10)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.brandDark)
    .text("CLIENTE", PAGE_MARGIN + 14, cursorY + 12, { width: 200, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(bill.billInfo.name || "Sin contacto", PAGE_MARGIN + 14, cursorY + 26, {
      width: 300,
      lineBreak: false,
    });

  const extraClientLine = formatClientAddressLine(bill.billInfo);
  if (extraClientLine) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#666666")
      .text(truncatePdfTextAtWord(extraClientLine, 90), PAGE_MARGIN + 14, cursorY + 42, {
        width: CONTENT_WIDTH - 28,
        lineBreak: false,
      });
  }

  return cursorY + 78;
}

function drawBillItemsHeader({ doc, fonts }: QuarterBillsCanvas, cursorY: number): number {
  doc
    .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 24, 6)
    .lineWidth(0.75)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.borderSage);
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandDark)
    .text("#", BILL_TABLE_COLUMNS.indexX, cursorY + 8, { width: 22, lineBreak: false })
    .text("DESCRIPCIÓN", BILL_TABLE_COLUMNS.descriptionX, cursorY + 8, {
      width: 260,
      lineBreak: false,
    })
    .text("BASE IMP.", BILL_TABLE_COLUMNS.baseX, cursorY + 8, {
      width: 70,
      align: "right",
      lineBreak: false,
    })
    .text("IVA", BILL_TABLE_COLUMNS.vatX, cursorY + 8, {
      width: 42,
      align: "right",
      lineBreak: false,
    })
    .text("IMPORTE", BILL_TABLE_COLUMNS.totalX, cursorY + 8, {
      width: 76,
      align: "right",
      lineBreak: false,
    });

  return cursorY + 30;
}

function drawBillItemRow(
  { doc, fonts }: QuarterBillsCanvas,
  item: QuarterBillPdfGroup["items"][number],
  index: number,
  cursorY: number,
): number {
  const split = splitVatAmount(item.amountEur);
  if (index % 2 === 1) {
    doc.roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, BILL_ITEM_ROW_HEIGHT, 4).fill("#f8faf6");
  }

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(String(index + 1), BILL_TABLE_COLUMNS.indexX, cursorY + 7, {
      width: 22,
      lineBreak: false,
    })
    .text(
      truncatePdfTextAtWord(item.description, 52),
      BILL_TABLE_COLUMNS.descriptionX,
      cursorY + 7,
      {
        width: 260,
        lineBreak: false,
      },
    )
    .text(formatEuro(split.baseEur), BILL_TABLE_COLUMNS.baseX, cursorY + 7, {
      width: 70,
      align: "right",
      lineBreak: false,
    })
    .text("21%", BILL_TABLE_COLUMNS.vatX, cursorY + 7, {
      width: 42,
      align: "right",
      lineBreak: false,
    })
    .font(fonts.bold)
    .text(formatEuro(split.totalEur), BILL_TABLE_COLUMNS.totalX, cursorY + 7, {
      width: 76,
      align: "right",
      lineBreak: false,
    });

  return cursorY + BILL_ITEM_ROW_HEIGHT + 2;
}

function drawBillItemsTable(
  canvas: QuarterBillsCanvas,
  items: QuarterBillPdfGroup["items"],
  startY: number,
): { cursorY: number; grandTotal: number } {
  let cursorY = drawBillItemsHeader(canvas, startY);
  let grandTotal = 0;

  items.forEach((item, index) => {
    if (cursorY > A4_HEIGHT - 170) {
      startContinuationPage(canvas);
      cursorY = PAGE_MARGIN + 12;
    }
    grandTotal += item.amountEur;
    cursorY = drawBillItemRow(canvas, item, index, cursorY);
  });

  return { cursorY, grandTotal };
}

function drawSummaryAmountRow(
  { doc, fonts }: QuarterBillsCanvas,
  params: { label: string; amount: string; x: number; y: number },
): void {
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#444444")
    .text(params.label, params.x + 14, params.y, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(params.amount, params.x + 134, params.y, {
      width: 100,
      align: "right",
      lineBreak: false,
    });
}

function drawBillTotalsSummary(
  canvas: QuarterBillsCanvas,
  grandTotal: number,
  cursorY: number,
): void {
  const { doc, fonts } = canvas;
  const summaryW = 248;
  const summaryX = A4_WIDTH - PAGE_MARGIN - summaryW;
  const summaryH = 92;
  const boxY = Math.min(Math.max(cursorY + 14, A4_HEIGHT - 160), A4_HEIGHT - 150);
  const grandSplit = splitVatAmount(grandTotal);

  doc
    .roundedRect(summaryX, boxY, summaryW, summaryH, 10)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

  drawSummaryAmountRow(canvas, {
    label: "Base Imponible",
    amount: formatEuro(grandSplit.baseEur),
    x: summaryX,
    y: boxY + 12,
  });
  drawSummaryAmountRow(canvas, {
    label: "IVA (21%)",
    amount: formatEuro(grandSplit.ivaEur),
    x: summaryX,
    y: boxY + 30,
  });

  doc
    .roundedRect(summaryX + 8, boxY + 52, summaryW - 16, 32, 8)
    .lineWidth(1)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.brandDark)
    .text("TOTAL", summaryX + 18, boxY + 63, { width: 90, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.ink)
    .text(formatEuro(grandSplit.totalEur), summaryX + 108, boxY + 61, {
      width: 122,
      align: "right",
      lineBreak: false,
    });
}

export function drawBillPage(canvas: QuarterBillsCanvas, bill: QuarterBillPdfGroup): void {
  drawBillHeader(canvas, bill);
  const tableStartY = drawBillClientCard(canvas, bill, HEADER_HEIGHT + 20);
  const { cursorY, grandTotal } = drawBillItemsTable(canvas, bill.items, tableStartY);
  drawBillTotalsSummary(canvas, grandTotal, cursorY);
  drawPageFooter(canvas);
}
