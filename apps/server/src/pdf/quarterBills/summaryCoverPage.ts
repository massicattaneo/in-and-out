import type { QuarterBillPdfSummaryCenter } from "../../repositories/adminFinance.js";
import { splitVatAmount } from "../createBillPdf.js";
import { drawPdfPill, PDF_COLORS } from "../pdfTheme.js";
import {
  A4_HEIGHT,
  A4_WIDTH,
  COMPANY_LEGAL_DETAILS,
  CONTENT_WIDTH,
  drawPageFooter,
  drawPageShell,
  formatEuro,
  formatMonthYearEs,
  HEADER_HEIGHT,
  PAGE_MARGIN,
  startContinuationPage,
  type QuarterBillsCanvas,
} from "./quarterBillsLayout.js";

const CENTER_CARD_HEIGHT = 88;
const CENTER_CARD_GAP = 14;

export interface SummaryCoverParams {
  summary: readonly QuarterBillPdfSummaryCenter[];
  totalBillsCount: number;
  periodLabel?: string;
}

function drawSummaryCoverHeader(
  canvas: QuarterBillsCanvas,
  totalBillsCount: number,
  periodLabel?: string,
): void {
  const { doc, fonts } = canvas;
  drawPageShell(canvas);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(COMPANY_LEGAL_DETAILS.name, PAGE_MARGIN, 64, { width: 270 });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#474d44")
    .text(`${COMPANY_LEGAL_DETAILS.address} · ${COMPANY_LEGAL_DETAILS.nif}`, PAGE_MARGIN, 80, {
      width: 290,
    });

  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - PAGE_MARGIN - 122,
    y: 26,
    text: "RESUMEN TRIMESTRAL",
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(14)
    .fillColor(PDF_COLORS.ink)
    .text(`${totalBillsCount} facturas`, A4_WIDTH - PAGE_MARGIN - 200, 58, {
      width: 200,
      align: "right",
    });

  if (periodLabel) {
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.muted)
      .text(periodLabel, A4_WIDTH - PAGE_MARGIN - 200, 82, {
        width: 200,
        align: "right",
      });
  }
}

function drawCenterSummaryCard(
  { doc, fonts }: QuarterBillsCanvas,
  center: QuarterBillPdfSummaryCenter,
  cursorY: number,
): number {
  doc
    .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, CENTER_CARD_HEIGHT, 10)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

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
  const columns: ReadonlyArray<{ label: string; value: string; x: number }> = [
    { label: "TARJETAS", value: formatEuro(center.cardEur), x: PAGE_MARGIN + 16 },
    { label: "EFECTIVO", value: formatEuro(center.cashEur), x: PAGE_MARGIN + 146 },
    { label: "ONLINE", value: formatEuro(center.onlineEur), x: PAGE_MARGIN + 276 },
    { label: "TOTAL", value: formatEuro(center.totalEur), x: PAGE_MARGIN + 406 },
  ];

  for (const column of columns) {
    doc
      .font(fonts.bold)
      .fontSize(7.5)
      .fillColor("#666666")
      .text(column.label, column.x, rowY, { width: 110, lineBreak: false });
    doc
      .font(fonts.bold)
      .fontSize(11)
      .fillColor(PDF_COLORS.ink)
      .text(column.value, column.x, rowY + 13, { width: 110, lineBreak: false });
  }

  return cursorY + CENTER_CARD_HEIGHT + CENTER_CARD_GAP;
}

function drawGrandTotalBanner(
  { doc, fonts }: QuarterBillsCanvas,
  grandTotal: number,
  cursorY: number,
): void {
  const totalSplit = splitVatAmount(grandTotal);
  doc
    .roundedRect(PAGE_MARGIN, cursorY + 4, CONTENT_WIDTH, 52, 10)
    .lineWidth(1.1)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.brand);

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.brandDark)
    .text("TOTAL FACTURADO", PAGE_MARGIN + 18, cursorY + 16, { width: 180, lineBreak: false });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#474d44")
    .text(
      `Base: ${formatEuro(totalSplit.baseEur)} · IVA (21%): ${formatEuro(totalSplit.ivaEur)}`,
      PAGE_MARGIN + 18,
      cursorY + 32,
      { width: 280, lineBreak: false },
    );
  doc
    .font(fonts.bold)
    .fontSize(16)
    .fillColor(PDF_COLORS.ink)
    .text(formatEuro(totalSplit.totalEur), A4_WIDTH - PAGE_MARGIN - 198, cursorY + 20, {
      width: 180,
      align: "right",
      lineBreak: false,
    });
}

export function drawSummaryCoverPage(canvas: QuarterBillsCanvas, params: SummaryCoverParams): void {
  drawSummaryCoverHeader(canvas, params.totalBillsCount, params.periodLabel);

  let cursorY = HEADER_HEIGHT + 28;
  let grandTotal = 0;

  for (const center of params.summary) {
    grandTotal += center.totalEur;
    if (cursorY + CENTER_CARD_HEIGHT > A4_HEIGHT - 80) {
      startContinuationPage(canvas);
      cursorY = PAGE_MARGIN;
    }
    cursorY = drawCenterSummaryCard(canvas, center, cursorY);
  }

  drawGrandTotalBanner(canvas, grandTotal, cursorY);
  drawPageFooter(canvas);
}
