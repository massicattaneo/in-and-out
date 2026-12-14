import type { AdminHourBookEntry, AdminHourBookOutput } from "@in-and-out/domain";
import PDFDocument from "pdfkit";
import { drawPdfBrandWordmark, PDF_COLORS, registerPdfFonts } from "./pdfTheme.js";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const STATUS_LABELS: Record<AdminHourBookEntry["status"], string> = {
  worked: "Trabajado",
  pending: "Pendiente",
  holiday: "Vacaciones",
  exception: "Baja",
  bankHoliday: "Festivo",
  closure: "Cierre centro",
};

function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-");
  const monthIdx = Number(m) - 1;
  const monthName = MONTH_NAMES[monthIdx] ?? m ?? "";
  return `${monthName} ${y ?? ""}`.trim();
}

function formatHours(hours: number): string {
  if (hours <= 0) return "—";
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded.toFixed(2).replace(/\.00$/, "")} h`;
}

/**
 * Generates a printable Spanish "Libro de Firmas / Registro de Jornada" PDF
 * paginated by worker and month, including daily rows, monthly totals, and signature boxes.
 */
export async function createWorkerHourBookPdf(data: AdminHourBookOutput): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 40,
      autoFirstPage: false,
      info: {
        Title: `Libro de Firmas (${data.fromDate} - ${data.toDate})`,
        Author: "In&Out Belleza",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = registerPdfFonts(doc);

    // Group each worker's entries by YYYY-MM
    interface WorkerMonthPage {
      workerLabel: string;
      workerFullName: string;
      workerIndex: number;
      yearMonth: string;
      entries: AdminHourBookEntry[];
    }

    const pages: WorkerMonthPage[] = [];
    for (const worker of data.workers) {
      if (worker.entries.length === 0) {
        pages.push({
          workerLabel: worker.workerLabel,
          workerFullName: worker.workerFullName,
          workerIndex: worker.workerIndex,
          yearMonth: data.fromDate.slice(0, 7),
          entries: [],
        });
        continue;
      }

      const byMonth = new Map<string, AdminHourBookEntry[]>();
      for (const entry of worker.entries) {
        const ym = entry.date.slice(0, 7);
        const list = byMonth.get(ym) ?? [];
        list.push(entry);
        byMonth.set(ym, list);
      }

      const sortedMonths = Array.from(byMonth.keys()).sort((a, b) => a.localeCompare(b));
      for (const ym of sortedMonths) {
        pages.push({
          workerLabel: worker.workerLabel,
          workerFullName: worker.workerFullName,
          workerIndex: worker.workerIndex,
          yearMonth: ym,
          entries: byMonth.get(ym) ?? [],
        });
      }
    }

    if (pages.length === 0) {
      doc.addPage();
      drawPdfBrandWordmark(doc, fonts, { x: 40, y: 36, tone: "dark" });
      doc
        .font(fonts.bold)
        .fontSize(14)
        .fillColor(PDF_COLORS.ink)
        .text("Registro de Jornada · Libro de Firmas", 40, 86);
      doc
        .font(fonts.regular)
        .fontSize(10)
        .fillColor(PDF_COLORS.muted)
        .text(
          `Sin registros para el periodo ${formatIsoToEs(data.fromDate)} – ${formatIsoToEs(data.toDate)}.`,
          40,
          112,
        );
      doc.end();
      return;
    }

    const PAGE_WIDTH = 595.28;
    const LEFT = 40;
    const CONTENT_W = PAGE_WIDTH - LEFT * 2;
    const ROW_H = 18;

    const COL = {
      date: LEFT + 6,
      center: LEFT + 74,
      from: LEFT + 178,
      to: LEFT + 228,
      hours: LEFT + 278,
      status: LEFT + 336,
      note: LEFT + 412,
    };

    const drawHeader = (page: WorkerMonthPage, continued = false) => {
      doc.save();
      doc.rect(0, 0, PAGE_WIDTH, 76).fill(PDF_COLORS.ink);
      drawPdfBrandWordmark(doc, fonts, { x: LEFT, y: 22, tone: "light" });

      doc
        .font(fonts.bold)
        .fontSize(13)
        .fillColor(PDF_COLORS.white)
        .text("REGISTRO DE JORNADA · LIBRO DE FIRMAS", LEFT, 22, {
          width: CONTENT_W,
          align: "right",
        });

      doc
        .font(fonts.regular)
        .fontSize(9)
        .fillColor("#d4d4d4")
        .text(
          `${formatMonthLabel(page.yearMonth)}${continued ? " (cont.)" : ""} · Periodo ${formatIsoToEs(data.fromDate)} – ${formatIsoToEs(data.toDate)}`,
          LEFT,
          42,
          { width: CONTENT_W, align: "right" },
        );
      doc.restore();

      // Worker metadata card
      doc.save();
      doc
        .roundedRect(LEFT, 90, CONTENT_W, 38, 6)
        .fillAndStroke(PDF_COLORS.canvas, PDF_COLORS.borderLight);

      doc
        .font(fonts.bold)
        .fontSize(10)
        .fillColor(PDF_COLORS.ink)
        .text(`${page.workerFullName || page.workerLabel}`, LEFT + 12, 99, {
          width: CONTENT_W / 2,
        });
      doc
        .font(fonts.regular)
        .fontSize(8.5)
        .fillColor(PDF_COLORS.muted)
        .text(`Nombre calendario: ${page.workerLabel} · #${page.workerIndex}`, LEFT + 12, 113);

      doc
        .font(fonts.bold)
        .fontSize(9)
        .fillColor(PDF_COLORS.brandDark)
        .text("In&Out Belleza Málaga", LEFT, 102, {
          width: CONTENT_W - 12,
          align: "right",
        });
      doc.restore();
    };

    const drawTableHeader = (y: number): number => {
      doc.save();
      doc.rect(LEFT, y, CONTENT_W, 20).fill("#ecece8");
      doc.font(fonts.bold).fontSize(8).fillColor(PDF_COLORS.inkSoft);
      doc.text("Fecha", COL.date, y + 6);
      doc.text("Centro", COL.center, y + 6);
      doc.text("Entrada", COL.from, y + 6);
      doc.text("Salida", COL.to, y + 6);
      doc.text("Horas", COL.hours, y + 6);
      doc.text("Estado", COL.status, y + 6);
      doc.text("Observaciones", COL.note, y + 6);
      doc.restore();
      return y + 20;
    };

    for (const page of pages) {
      doc.addPage();
      drawHeader(page, false);

      let y = drawTableHeader(140);
      let workedMonthHours = 0;
      let pendingCount = 0;

      if (page.entries.length === 0) {
        doc
          .font(fonts.regular)
          .fontSize(9)
          .fillColor(PDF_COLORS.muted)
          .text("Sin registros de jornada en este periodo.", LEFT + 6, y + 10);
        y += 30;
      } else {
        for (let i = 0; i < page.entries.length; i += 1) {
          const entry = page.entries[i]!;
          if (y + ROW_H > 720) {
            doc.addPage();
            drawHeader(page, true);
            y = drawTableHeader(140);
          }

          if (entry.status === "worked") workedMonthHours += entry.hours;
          if (entry.status === "pending") pendingCount += 1;

          const rowBg = entry.overtime ? "#fef3c7" : i % 2 === 1 ? "#fafaf8" : PDF_COLORS.white;

          doc.save();
          doc.rect(LEFT, y, CONTENT_W, ROW_H).fill(rowBg);
          doc
            .moveTo(LEFT, y + ROW_H)
            .lineTo(LEFT + CONTENT_W, y + ROW_H)
            .lineWidth(0.4)
            .strokeColor(PDF_COLORS.borderLight)
            .stroke();

          doc.font(fonts.regular).fontSize(8).fillColor(PDF_COLORS.ink);
          doc.text(formatIsoToEs(entry.date), COL.date, y + 5, { width: 64, lineBreak: false });
          doc.text(entry.centerLabel ?? "—", COL.center, y + 5, {
            width: 98,
            ellipsis: true,
            lineBreak: false,
          });
          doc.text(entry.fromLabel ?? "—", COL.from, y + 5, { width: 44, lineBreak: false });
          doc.text(entry.toLabel ?? "—", COL.to, y + 5, { width: 44, lineBreak: false });
          doc
            .font(entry.overtime ? fonts.bold : fonts.regular)
            .fillColor(entry.overtime ? "#b45309" : PDF_COLORS.ink)
            .text(formatHours(entry.hours), COL.hours, y + 5, { width: 52, lineBreak: false });
          doc
            .font(fonts.regular)
            .fillColor(entry.status === "pending" ? "#b45309" : PDF_COLORS.inkSoft)
            .text(STATUS_LABELS[entry.status], COL.status, y + 5, { width: 72, lineBreak: false });

          const noteText = entry.overtime
            ? `${entry.note ? `${entry.note} · ` : ""}> 8h`
            : (entry.note ?? "");
          doc.fillColor(PDF_COLORS.muted).text(noteText, COL.note, y + 5, {
            width: CONTENT_W - (COL.note - LEFT) - 6,
            ellipsis: true,
            lineBreak: false,
          });
          doc.restore();

          y += ROW_H;
        }
      }

      // Ensure space for summary + signatures
      if (y + 110 > 800) {
        doc.addPage();
        drawHeader(page, true);
        y = 140;
      }

      y += 12;
      doc.save();
      doc.roundedRect(LEFT, y, CONTENT_W, 28, 6).fillAndStroke("#f5f9f2", PDF_COLORS.brandSoft);
      doc
        .font(fonts.bold)
        .fontSize(9.5)
        .fillColor(PDF_COLORS.brandDark)
        .text(
          `Total horas trabajadas (${formatMonthLabel(page.yearMonth)}): ${formatHours(workedMonthHours)}`,
          LEFT + 12,
          y + 9,
        );
      if (pendingCount > 0) {
        doc
          .font(fonts.regular)
          .fontSize(8.5)
          .fillColor("#b45309")
          .text(`Días pendientes de firma: ${pendingCount}`, LEFT, y + 9, {
            width: CONTENT_W - 12,
            align: "right",
          });
      }
      doc.restore();

      // Signature boxes
      y += 42;
      const boxW = (CONTENT_W - 24) / 2;
      const boxH = 54;
      doc.save();
      doc
        .roundedRect(LEFT, y, boxW, boxH, 6)
        .lineWidth(0.75)
        .strokeColor(PDF_COLORS.stoneLight)
        .stroke();
      doc
        .font(fonts.bold)
        .fontSize(8)
        .fillColor(PDF_COLORS.muted)
        .text("Firma de la empresa / In&Out Belleza", LEFT + 10, y + 8);

      const rightX = LEFT + boxW + 24;
      doc
        .roundedRect(rightX, y, boxW, boxH, 6)
        .lineWidth(0.75)
        .strokeColor(PDF_COLORS.stoneLight)
        .stroke();
      doc
        .font(fonts.bold)
        .fontSize(8)
        .fillColor(PDF_COLORS.muted)
        .text(`Firma de la trabajadora (${page.workerLabel})`, rightX + 10, y + 8);
      doc.restore();
    }

    doc.end();
  });
}
