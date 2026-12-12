import { formatEur } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import type {
  QuarterBillPdfGroup,
  QuarterBillPdfSummaryCenter,
} from "../repositories/adminFinance.js";
import { splitVatAmount } from "./createBillPdf.js";
import {
  drawPdfBrandWordmark,
  drawPdfPill,
  PDF_COLORS,
  registerPdfFonts,
  truncatePdfTextAtWord,
  type PdfFontSet,
} from "./pdfTheme.js";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 36;
const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
const HEADER_HEIGHT = 128;

const COMPANY_INFO = {
  name: "HIDIME BELLEZA S.L.",
  address: "Calle Salitre 11, 29002 Málaga",
  nif: "NIF: B93140986",
  footer:
    "HIDIME BELLEZA S.L. · NIF B93140986 · Calle Salitre 11, 29002 Málaga · inandoutbelleza.es",
} as const;

function formatEuro(amount: number): string {
  return formatEur(amount, { decimals: 2 });
}

function formatDateEs(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatMonthYearEs(timestampMs: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    month: "short",
    year: "numeric",
  }).format(new Date(timestampMs));
}

function drawFooter(doc: PDFKit.PDFDocument, fonts: PdfFontSet) {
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
    .text(COMPANY_INFO.footer, PAGE_MARGIN, A4_HEIGHT - 34, {
      width: CONTENT_WIDTH,
      align: "center",
      lineBreak: false,
    });
}

function drawSummaryCoverPage(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  summary: readonly QuarterBillPdfSummaryCenter[],
  totalBillsCount: number,
  periodLabel?: string,
) {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);

  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "light" });

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.white)
    .text(COMPANY_INFO.name, PAGE_MARGIN, 64, { width: 270 });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(`${COMPANY_INFO.address} · ${COMPANY_INFO.nif}`, PAGE_MARGIN, 80, { width: 290 });

  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 122,
    y: 26,
    text: "RESUMEN TRIMESTRAL",
    bgColor: PDF_COLORS.lime,
    textColor: PDF_COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(14)
    .fillColor(PDF_COLORS.white)
    .text(`${totalBillsCount} facturas`, A4_WIDTH - PAGE_MARGIN - 200, 58, {
      width: 200,
      align: "right",
    });

  if (periodLabel) {
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.stoneLight)
      .text(periodLabel, A4_WIDTH - PAGE_MARGIN - 200, 82, {
        width: 200,
        align: "right",
      });
  }

  let cursorY = HEADER_HEIGHT + 28;
  let grandTotal = 0;

  for (const center of summary) {
    grandTotal += center.totalEur;
    const cardH = 88;
    if (cursorY + cardH > A4_HEIGHT - 80) {
      drawFooter(doc, fonts);
      doc.addPage();
      doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
      cursorY = PAGE_MARGIN;
    }

    doc
      .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, cardH, 10)
      .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

    doc
      .font(fonts.bold)
      .fontSize(13)
      .fillColor(PDF_COLORS.ink)
      .text(center.label, PAGE_MARGIN + 16, cursorY + 14, { width: 240, lineBreak: false });

    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#666666")
      .text(
        `${formatMonthYearEs(center.fromMs)} – ${formatMonthYearEs(center.toMs)}`,
        A4_WIDTH - PAGE_MARGIN - 196,
        cursorY + 16,
        { width: 180, align: "right", lineBreak: false },
      );

    const rowY = cursorY + 42;
    const cols: Array<{ label: string; value: string; x: number }> = [
      { label: "TARJETAS", value: formatEuro(center.cardEur), x: PAGE_MARGIN + 16 },
      { label: "EFECTIVO", value: formatEuro(center.cashEur), x: PAGE_MARGIN + 146 },
      { label: "ONLINE", value: formatEuro(center.onlineEur), x: PAGE_MARGIN + 276 },
      { label: "TOTAL", value: formatEuro(center.totalEur), x: PAGE_MARGIN + 406 },
    ];

    for (const col of cols) {
      doc
        .font(fonts.bold)
        .fontSize(7.5)
        .fillColor("#666666")
        .text(col.label, col.x, rowY, { width: 110, lineBreak: false });
      doc
        .font(fonts.bold)
        .fontSize(11)
        .fillColor(PDF_COLORS.ink)
        .text(col.value, col.x, rowY + 13, { width: 110, lineBreak: false });
    }

    cursorY += cardH + 14;
  }

  // Grand total strip
  const totalSplit = splitVatAmount(grandTotal);
  doc.roundedRect(PAGE_MARGIN, cursorY + 4, CONTENT_WIDTH, 52, 10).fill(PDF_COLORS.ink);

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.stoneLight)
    .text("TOTAL FACTURADO", PAGE_MARGIN + 18, cursorY + 16, { width: 180, lineBreak: false });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(
      `Base: ${formatEuro(totalSplit.baseEur)} · IVA (21%): ${formatEuro(totalSplit.ivaEur)}`,
      PAGE_MARGIN + 18,
      cursorY + 32,
      { width: 280, lineBreak: false },
    );
  doc
    .font(fonts.bold)
    .fontSize(16)
    .fillColor(PDF_COLORS.lime)
    .text(formatEuro(totalSplit.totalEur), A4_WIDTH - PAGE_MARGIN - 198, cursorY + 20, {
      width: 180,
      align: "right",
      lineBreak: false,
    });

  drawFooter(doc, fonts);
}

function drawBillPage(doc: PDFKit.PDFDocument, fonts: PdfFontSet, bill: QuarterBillPdfGroup) {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
  doc.rect(0, 0, A4_WIDTH, HEADER_HEIGHT).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, HEADER_HEIGHT).fill(PDF_COLORS.brand);

  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "light" });

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.white)
    .text(COMPANY_INFO.name, PAGE_MARGIN, 64, { width: 260 });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(COMPANY_INFO.address, PAGE_MARGIN, 79, { width: 260 })
    .text(COMPANY_INFO.nif, PAGE_MARGIN, 93, { width: 260 });

  const rightX = A4_WIDTH - PAGE_MARGIN - 200;
  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 78,
    y: 24,
    text: "FACTURA",
    bgColor: PDF_COLORS.lime,
    textColor: PDF_COLORS.ink,
    fontSize: 8.5,
    padX: 12,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(16)
    .fillColor(PDF_COLORS.white)
    .text(`Nº ${bill.billNumber}`, rightX, 58, { width: 200, align: "right" });
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.stoneLight)
    .text(`Fecha: ${formatDateEs(bill.dateStr)}`, rightX, 82, { width: 200, align: "right" });

  // Client box
  let cursorY = HEADER_HEIGHT + 20;
  doc
    .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 62, 10)
    .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor("#666666")
    .text("CLIENTE", PAGE_MARGIN + 14, cursorY + 12, { width: 200, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(bill.billInfo.name || "Sin contacto", PAGE_MARGIN + 14, cursorY + 26, {
      width: 300,
      lineBreak: false,
    });

  const extraClientLine = [
    bill.billInfo.nif ? `NIF: ${bill.billInfo.nif}` : "",
    bill.billInfo.address,
    [bill.billInfo.cap, bill.billInfo.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(" · ");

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

  cursorY += 78;

  // Table header
  doc.roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 24, 6).fill(PDF_COLORS.ink);
  const colIdxX = PAGE_MARGIN + 10;
  const colDescX = PAGE_MARGIN + 38;
  const colBaseX = PAGE_MARGIN + 310;
  const colVatX = PAGE_MARGIN + 388;
  const colTotalX = PAGE_MARGIN + 438;

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.white)
    .text("#", colIdxX, cursorY + 8, { width: 22, lineBreak: false })
    .text("DESCRIPCIÓN", colDescX, cursorY + 8, { width: 260, lineBreak: false })
    .text("BASE IMP.", colBaseX, cursorY + 8, { width: 70, align: "right", lineBreak: false })
    .text("IVA", colVatX, cursorY + 8, { width: 42, align: "right", lineBreak: false })
    .text("IMPORTE", colTotalX, cursorY + 8, { width: 76, align: "right", lineBreak: false });

  cursorY += 30;
  let grandTotal = 0;

  bill.items.forEach((item, index) => {
    if (cursorY > A4_HEIGHT - 170) {
      drawFooter(doc, fonts);
      doc.addPage();
      doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
      cursorY = PAGE_MARGIN + 12;
    }

    grandTotal += item.amountEur;
    const split = splitVatAmount(item.amountEur);
    const rowH = 26;

    if (index % 2 === 1) {
      doc.roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, rowH, 4).fill(PDF_COLORS.canvas);
    }

    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.ink)
      .text(String(index + 1), colIdxX, cursorY + 7, { width: 22, lineBreak: false })
      .text(truncatePdfTextAtWord(item.description, 52), colDescX, cursorY + 7, {
        width: 260,
        lineBreak: false,
      })
      .text(formatEuro(split.baseEur), colBaseX, cursorY + 7, {
        width: 70,
        align: "right",
        lineBreak: false,
      })
      .text("21%", colVatX, cursorY + 7, { width: 42, align: "right", lineBreak: false })
      .font(fonts.bold)
      .text(formatEuro(split.totalEur), colTotalX, cursorY + 7, {
        width: 76,
        align: "right",
        lineBreak: false,
      });

    cursorY += rowH + 2;
  });

  // Totals box
  const summaryW = 248;
  const summaryX = A4_WIDTH - PAGE_MARGIN - summaryW;
  const summaryH = 92;
  const boxY = Math.min(Math.max(cursorY + 14, A4_HEIGHT - 160), A4_HEIGHT - 150);
  const grandSplit = splitVatAmount(grandTotal);

  doc
    .roundedRect(summaryX, boxY, summaryW, summaryH, 10)
    .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#444444")
    .text("Base Imponible", summaryX + 14, boxY + 12, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(formatEuro(grandSplit.baseEur), summaryX + 134, boxY + 12, {
      width: 100,
      align: "right",
      lineBreak: false,
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#444444")
    .text("IVA (21%)", summaryX + 14, boxY + 30, { width: 120, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(formatEuro(grandSplit.ivaEur), summaryX + 134, boxY + 30, {
      width: 100,
      align: "right",
      lineBreak: false,
    });

  doc.roundedRect(summaryX + 8, boxY + 52, summaryW - 16, 32, 8).fill(PDF_COLORS.ink);
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text("TOTAL", summaryX + 18, boxY + 63, { width: 90, lineBreak: false });
  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.lime)
    .text(formatEuro(grandSplit.totalEur), summaryX + 108, boxY + 61, {
      width: 122,
      align: "right",
      lineBreak: false,
    });

  drawFooter(doc, fonts);
}

/** Generates a multi-page quarterly bills PDF (summary cover + one page per bill). */
export function createQuarterBillsPdfBuffer(input: {
  bills: readonly QuarterBillPdfGroup[];
  summary: readonly QuarterBillPdfSummaryCenter[];
  periodLabel?: string;
}): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PdfDocument({ size: "A4", margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = registerPdfFonts(doc);

    if (input.summary.length > 0) {
      drawSummaryCoverPage(doc, fonts, input.summary, input.bills.length, input.periodLabel);
      if (input.bills.length > 0) {
        doc.addPage();
      }
    }

    input.bills.forEach((bill, idx) => {
      drawBillPage(doc, fonts, bill);
      if (idx < input.bills.length - 1) {
        doc.addPage();
      }
    });

    doc.end();
  });
}
