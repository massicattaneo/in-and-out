import type { AdminHourBookEntry } from "@in-and-out/domain";
import { drawPdfAppleWatermark, drawPdfBrandWordmark, PDF_COLORS } from "../pdfTheme.js";
import {
  formatHours,
  formatIsoToEs,
  formatMonthLabel,
  HOUR_BOOK_COLUMNS,
  HOUR_BOOK_CONTENT_WIDTH,
  HOUR_BOOK_LEFT,
  HOUR_BOOK_PAGE_WIDTH,
  HOUR_BOOK_ROW_HEIGHT,
  HOUR_BOOK_STATUS_LABELS,
  type HourBookCanvas,
  type MonthHourTotals,
  type WorkerMonthPage,
} from "./hourBookLayout.js";

export function drawEmptyHourBookPage(canvas: HourBookCanvas): void {
  const { doc, fonts, fromDate, toDate } = canvas;
  doc.addPage();
  drawPdfBrandWordmark(doc, fonts, { x: HOUR_BOOK_LEFT, y: 36, tone: "dark" });
  doc
    .font(fonts.bold)
    .fontSize(14)
    .fillColor(PDF_COLORS.ink)
    .text("Registro de Jornada · Libro de Firmas", HOUR_BOOK_LEFT, 86);
  doc
    .font(fonts.regular)
    .fontSize(10)
    .fillColor(PDF_COLORS.muted)
    .text(
      `Sin registros para el periodo ${formatIsoToEs(fromDate)} – ${formatIsoToEs(toDate)}.`,
      HOUR_BOOK_LEFT,
      112,
    );
}

function drawHeaderBanner(
  canvas: HourBookCanvas,
  page: WorkerMonthPage,
  monthSuffix: string,
): void {
  const { doc, fonts, fromDate, toDate } = canvas;
  doc.save();
  doc.rect(0, 0, HOUR_BOOK_PAGE_WIDTH, 76).clip();
  doc.rect(0, 0, HOUR_BOOK_PAGE_WIDTH, 76).fill(PDF_COLORS.canvasSage);
  doc
    .circle(HOUR_BOOK_PAGE_WIDTH - 40, 14, 68)
    .fillOpacity(0.55)
    .fill(PDF_COLORS.sageWash);
  doc.fillOpacity(1);
  drawPdfAppleWatermark(doc, { x: 246, y: 12, width: 58, opacity: 0.08 });
  doc.rect(0, 0, 5, 76).fill(PDF_COLORS.brand);
  doc.restore();
  doc.rect(0, 75, HOUR_BOOK_PAGE_WIDTH, 1).fill(PDF_COLORS.borderSage);

  doc.save();
  drawPdfBrandWordmark(doc, fonts, { x: HOUR_BOOK_LEFT, y: 22, tone: "dark" });

  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.ink)
    .text("REGISTRO DE JORNADA · LIBRO DE FIRMAS", HOUR_BOOK_LEFT, 22, {
      width: HOUR_BOOK_CONTENT_WIDTH,
      align: "right",
    });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(PDF_COLORS.muted)
    .text(
      `${formatMonthLabel(page.yearMonth)}${monthSuffix} · Periodo ${formatIsoToEs(fromDate)} – ${formatIsoToEs(toDate)}`,
      HOUR_BOOK_LEFT,
      42,
      { width: HOUR_BOOK_CONTENT_WIDTH, align: "right" },
    );
  doc.restore();
}

function drawWorkerMetadataCard(canvas: HourBookCanvas, page: WorkerMonthPage): void {
  const { doc, fonts } = canvas;
  doc.save();
  doc
    .roundedRect(HOUR_BOOK_LEFT, 90, HOUR_BOOK_CONTENT_WIDTH, 38, 6)
    .lineWidth(0.8)
    .fillAndStroke("#f8faf6", PDF_COLORS.borderSage);

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(`${page.workerFullName || page.workerLabel}`, HOUR_BOOK_LEFT + 12, 99, {
      width: HOUR_BOOK_CONTENT_WIDTH / 2,
    });
  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.muted)
    .text(
      `Nombre calendario: ${page.workerLabel} · #${page.workerIndex}`,
      HOUR_BOOK_LEFT + 12,
      113,
    );

  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(PDF_COLORS.brandDark)
    .text("In&Out Belleza Málaga", HOUR_BOOK_LEFT, 102, {
      width: HOUR_BOOK_CONTENT_WIDTH - 12,
      align: "right",
    });
  doc.restore();
}

export function drawFirstPageHeader(canvas: HourBookCanvas, page: WorkerMonthPage): void {
  drawHeaderBanner(canvas, page, "");
  drawWorkerMetadataCard(canvas, page);
}

export function drawContinuationHeader(canvas: HourBookCanvas, page: WorkerMonthPage): void {
  drawHeaderBanner(canvas, page, " (cont.)");
  drawWorkerMetadataCard(canvas, page);
}

export function drawEntriesTableHeader(canvas: HourBookCanvas, y: number): number {
  const { doc, fonts } = canvas;
  doc.save();
  doc
    .roundedRect(HOUR_BOOK_LEFT, y, HOUR_BOOK_CONTENT_WIDTH, 20, 4)
    .lineWidth(0.75)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.borderSage);
  doc.font(fonts.bold).fontSize(8).fillColor(PDF_COLORS.brandDark);
  doc.text("Fecha", HOUR_BOOK_COLUMNS.date, y + 6);
  doc.text("Centro", HOUR_BOOK_COLUMNS.center, y + 6);
  doc.text("Entrada", HOUR_BOOK_COLUMNS.from, y + 6);
  doc.text("Salida", HOUR_BOOK_COLUMNS.to, y + 6);
  doc.text("Horas", HOUR_BOOK_COLUMNS.hours, y + 6);
  doc.text("Estado", HOUR_BOOK_COLUMNS.status, y + 6);
  doc.text("Observaciones", HOUR_BOOK_COLUMNS.note, y + 6);
  doc.restore();
  return y + 20;
}

function resolveEntryRowBackground(overtime: boolean, rowIndex: number): string {
  if (overtime) return "#fef3c7";
  return rowIndex % 2 === 1 ? "#fafaf8" : PDF_COLORS.white;
}

function formatEntryNote(entry: AdminHourBookEntry): string {
  if (!entry.overtime) return entry.note ?? "";
  return `${entry.note ? `${entry.note} · ` : ""}> 8h`;
}

export function drawEntryRow(
  canvas: HourBookCanvas,
  params: { entry: AdminHourBookEntry; rowIndex: number; y: number },
): number {
  const { doc, fonts } = canvas;
  const { entry, rowIndex, y } = params;
  const rowBg = resolveEntryRowBackground(entry.overtime, rowIndex);

  doc.save();
  doc.rect(HOUR_BOOK_LEFT, y, HOUR_BOOK_CONTENT_WIDTH, HOUR_BOOK_ROW_HEIGHT).fill(rowBg);
  doc
    .moveTo(HOUR_BOOK_LEFT, y + HOUR_BOOK_ROW_HEIGHT)
    .lineTo(HOUR_BOOK_LEFT + HOUR_BOOK_CONTENT_WIDTH, y + HOUR_BOOK_ROW_HEIGHT)
    .lineWidth(0.4)
    .strokeColor(PDF_COLORS.borderLight)
    .stroke();

  doc.font(fonts.regular).fontSize(8).fillColor(PDF_COLORS.ink);
  doc.text(formatIsoToEs(entry.date), HOUR_BOOK_COLUMNS.date, y + 5, {
    width: 64,
    lineBreak: false,
  });
  doc.text(entry.centerLabel ?? "—", HOUR_BOOK_COLUMNS.center, y + 5, {
    width: 98,
    ellipsis: true,
    lineBreak: false,
  });
  doc.text(entry.fromLabel ?? "—", HOUR_BOOK_COLUMNS.from, y + 5, {
    width: 44,
    lineBreak: false,
  });
  doc.text(entry.toLabel ?? "—", HOUR_BOOK_COLUMNS.to, y + 5, {
    width: 44,
    lineBreak: false,
  });
  doc
    .font(entry.overtime ? fonts.bold : fonts.regular)
    .fillColor(entry.overtime ? "#b45309" : PDF_COLORS.ink)
    .text(formatHours(entry.hours), HOUR_BOOK_COLUMNS.hours, y + 5, {
      width: 52,
      lineBreak: false,
    });
  doc
    .font(fonts.regular)
    .fillColor(entry.status === "pending" ? "#b45309" : PDF_COLORS.inkSoft)
    .text(HOUR_BOOK_STATUS_LABELS[entry.status], HOUR_BOOK_COLUMNS.status, y + 5, {
      width: 72,
      lineBreak: false,
    });

  doc.fillColor(PDF_COLORS.muted).text(formatEntryNote(entry), HOUR_BOOK_COLUMNS.note, y + 5, {
    width: HOUR_BOOK_CONTENT_WIDTH - (HOUR_BOOK_COLUMNS.note - HOUR_BOOK_LEFT) - 6,
    ellipsis: true,
    lineBreak: false,
  });
  doc.restore();

  return y + HOUR_BOOK_ROW_HEIGHT;
}

export function drawMonthSummaryBanner(
  canvas: HourBookCanvas,
  page: WorkerMonthPage,
  totals: MonthHourTotals,
  y: number,
): void {
  const { doc, fonts } = canvas;
  doc.save();
  doc
    .roundedRect(HOUR_BOOK_LEFT, y, HOUR_BOOK_CONTENT_WIDTH, 28, 6)
    .fillAndStroke("#f5f9f2", PDF_COLORS.brandSoft);
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.brandDark)
    .text(
      `Total horas trabajadas (${formatMonthLabel(page.yearMonth)}): ${formatHours(totals.workedMonthHours)}`,
      HOUR_BOOK_LEFT + 12,
      y + 9,
    );
  if (totals.pendingCount > 0) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#b45309")
      .text(`Días pendientes de firma: ${totals.pendingCount}`, HOUR_BOOK_LEFT, y + 9, {
        width: HOUR_BOOK_CONTENT_WIDTH - 12,
        align: "right",
      });
  }
  doc.restore();
}

export function drawSignatureBoxes(canvas: HourBookCanvas, workerLabel: string, y: number): void {
  const { doc, fonts } = canvas;
  const boxWidth = (HOUR_BOOK_CONTENT_WIDTH - 24) / 2;
  const boxHeight = 54;
  const rightX = HOUR_BOOK_LEFT + boxWidth + 24;

  doc.save();
  doc
    .roundedRect(HOUR_BOOK_LEFT, y, boxWidth, boxHeight, 6)
    .lineWidth(0.75)
    .strokeColor(PDF_COLORS.stoneLight)
    .stroke();
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.muted)
    .text("Firma de la empresa / In&Out Belleza", HOUR_BOOK_LEFT + 10, y + 8);

  doc
    .roundedRect(rightX, y, boxWidth, boxHeight, 6)
    .lineWidth(0.75)
    .strokeColor(PDF_COLORS.stoneLight)
    .stroke();
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.muted)
    .text(`Firma de la trabajadora (${workerLabel})`, rightX + 10, y + 8);
  doc.restore();
}
