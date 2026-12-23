import type { AdminHourBookEntry, AdminHourBookOutput } from "@in-and-out/domain";
import type { PdfFontSet } from "../pdfTheme.js";

export const HOUR_BOOK_PAGE_WIDTH = 595.28;
export const HOUR_BOOK_LEFT = 40;
export const HOUR_BOOK_CONTENT_WIDTH = HOUR_BOOK_PAGE_WIDTH - HOUR_BOOK_LEFT * 2;
export const HOUR_BOOK_ROW_HEIGHT = 18;

export const HOUR_BOOK_COLUMNS = {
  date: HOUR_BOOK_LEFT + 6,
  center: HOUR_BOOK_LEFT + 74,
  from: HOUR_BOOK_LEFT + 178,
  to: HOUR_BOOK_LEFT + 228,
  hours: HOUR_BOOK_LEFT + 278,
  status: HOUR_BOOK_LEFT + 336,
  note: HOUR_BOOK_LEFT + 412,
} as const;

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

export const HOUR_BOOK_STATUS_LABELS: Record<AdminHourBookEntry["status"], string> = {
  worked: "Trabajado",
  pending: "Pendiente",
  holiday: "Vacaciones",
  exception: "Baja",
  bankHoliday: "Festivo",
  closure: "Cierre centro",
};

export interface WorkerMonthPage {
  workerLabel: string;
  workerFullName: string;
  workerIndex: number;
  yearMonth: string;
  entries: AdminHourBookEntry[];
}

export interface HourBookCanvas {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  fromDate: string;
  toDate: string;
}

export interface MonthHourTotals {
  workedMonthHours: number;
  pendingCount: number;
}

export function formatIsoToEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-");
  const monthIdx = Number(m) - 1;
  const monthName = MONTH_NAMES[monthIdx] ?? m ?? "";
  return `${monthName} ${y ?? ""}`.trim();
}

export function formatHours(hours: number): string {
  if (hours <= 0) return "—";
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded.toFixed(2).replace(/\.00$/, "")} h`;
}

function buildSingleWorkerPages(
  worker: AdminHourBookOutput["workers"][number],
  fallbackYearMonth: string,
): WorkerMonthPage[] {
  if (worker.entries.length === 0) {
    return [
      {
        workerLabel: worker.workerLabel,
        workerFullName: worker.workerFullName,
        workerIndex: worker.workerIndex,
        yearMonth: fallbackYearMonth,
        entries: [],
      },
    ];
  }

  const byMonth = new Map<string, AdminHourBookEntry[]>();
  for (const entry of worker.entries) {
    const ym = entry.date.slice(0, 7);
    const list = byMonth.get(ym) ?? [];
    list.push(entry);
    byMonth.set(ym, list);
  }

  return Array.from(byMonth.keys())
    .sort((a, b) => a.localeCompare(b))
    .map((ym) => ({
      workerLabel: worker.workerLabel,
      workerFullName: worker.workerFullName,
      workerIndex: worker.workerIndex,
      yearMonth: ym,
      entries: byMonth.get(ym) ?? [],
    }));
}

/** Groups each worker's entries chronologically by `YYYY-MM` for per-month PDF pagination. */
export function buildWorkerMonthPages(hourBook: AdminHourBookOutput): WorkerMonthPage[] {
  const fallbackYearMonth = hourBook.fromDate.slice(0, 7);
  return hourBook.workers.flatMap((worker) => buildSingleWorkerPages(worker, fallbackYearMonth));
}
