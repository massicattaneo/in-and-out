import type { AdminHourBookOutput } from "@in-and-out/domain";
import PDFDocument from "pdfkit";
import { PDF_COLORS, registerPdfFonts } from "./pdfTheme.js";
import {
  buildWorkerMonthPages,
  HOUR_BOOK_LEFT,
  HOUR_BOOK_ROW_HEIGHT,
  type HourBookCanvas,
  type MonthHourTotals,
  type WorkerMonthPage,
} from "./workerHourBook/hourBookLayout.js";
import {
  drawContinuationHeader,
  drawEmptyHourBookPage,
  drawEntriesTableHeader,
  drawEntryRow,
  drawFirstPageHeader,
  drawMonthSummaryBanner,
  drawSignatureBoxes,
} from "./workerHourBook/hourBookSections.js";

function renderPageEntries(
  canvas: HourBookCanvas,
  page: WorkerMonthPage,
  startY: number,
): { y: number; totals: MonthHourTotals } {
  if (page.entries.length === 0) {
    canvas.doc
      .font(canvas.fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.muted)
      .text("Sin registros de jornada en este periodo.", HOUR_BOOK_LEFT + 6, startY + 10);
    return { y: startY + 30, totals: { workedMonthHours: 0, pendingCount: 0 } };
  }

  let y = startY;
  let workedMonthHours = 0;
  let pendingCount = 0;

  for (let rowIndex = 0; rowIndex < page.entries.length; rowIndex += 1) {
    const entry = page.entries[rowIndex]!;
    if (y + HOUR_BOOK_ROW_HEIGHT > 720) {
      canvas.doc.addPage();
      drawContinuationHeader(canvas, page);
      y = drawEntriesTableHeader(canvas, 140);
    }

    if (entry.status === "worked") workedMonthHours += entry.hours;
    if (entry.status === "pending") pendingCount += 1;
    y = drawEntryRow(canvas, { entry, rowIndex, y });
  }

  return { y, totals: { workedMonthHours, pendingCount } };
}

function renderWorkerMonthPage(canvas: HourBookCanvas, page: WorkerMonthPage): void {
  canvas.doc.addPage();
  drawFirstPageHeader(canvas, page);

  const tableStartY = drawEntriesTableHeader(canvas, 140);
  const { y: afterEntriesY, totals } = renderPageEntries(canvas, page, tableStartY);

  let y = afterEntriesY;
  if (y + 110 > 800) {
    canvas.doc.addPage();
    drawContinuationHeader(canvas, page);
    y = 140;
  }

  y += 12;
  drawMonthSummaryBanner(canvas, page, totals, y);
  drawSignatureBoxes(canvas, page.workerLabel, y + 42);
}

/**
 * Generates a printable Spanish "Libro de Firmas / Registro de Jornada" PDF
 * paginated by worker and month, including daily rows, monthly totals, and signature boxes.
 */
export async function createWorkerHourBookPdf(hourBook: AdminHourBookOutput): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      autoFirstPage: false,
      info: {
        Title: `Libro de Firmas (${hourBook.fromDate} - ${hourBook.toDate})`,
        Author: "In&Out Belleza",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const canvas: HourBookCanvas = {
      doc,
      fonts: registerPdfFonts(doc),
      fromDate: hourBook.fromDate,
      toDate: hourBook.toDate,
    };

    const pages = buildWorkerMonthPages(hourBook);
    if (pages.length === 0) {
      drawEmptyHourBookPage(canvas);
      doc.end();
      return;
    }

    for (const page of pages) {
      renderWorkerMonthPage(canvas, page);
    }

    doc.end();
  });
}
