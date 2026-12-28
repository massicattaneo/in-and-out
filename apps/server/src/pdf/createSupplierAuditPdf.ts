import {
  formatEur,
  type AdminSupplierAnnualAuditResponse,
  type SupplierAuditItem,
  type SupplierAuditStatus,
} from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import {
  drawPdfBrandWordmark,
  PDF_COLORS,
  registerPdfFonts,
  type PdfFontSet,
} from "./pdfTheme.js";

const PAGE_MARGIN = 40;
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 48;

const STATUS_STYLE: Record<SupplierAuditStatus, { label: string; bg: string; fg: string }> = {
  missing_invoices: { label: "Faltan facturas", bg: "#fff1f2", fg: "#be123c" },
  possible_overpayment: { label: "Posible sobrepago", bg: "#fffbeb", fg: "#b45309" },
  invoices_without_payment: { label: "Facturas sin pago", bg: "#f0f9ff", fg: "#0369a1" },
  balanced: { label: "Cuadrado", bg: "#ecfdf5", fg: "#15803d" },
};

interface PdfCursor {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  y: number;
}

function formatDateShort(ms: number): string {
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function ensureSpace(cursor: PdfCursor, neededHeight: number): void {
  if (cursor.y + neededHeight <= BOTTOM_LIMIT) return;
  cursor.doc.addPage();
  cursor.y = PAGE_MARGIN;
}

function drawHeader(cursor: PdfCursor, year: number): void {
  const { doc, fonts } = cursor;
  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: PAGE_MARGIN, tone: "dark" });

  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(PDF_COLORS.ink)
    .text(`Informe Anual por Proveedor (IA) · ${year}`, PAGE_MARGIN + 180, PAGE_MARGIN + 2, {
      width: CONTENT_WIDTH - 180,
      align: "right",
    });
  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(PDF_COLORS.muted)
    .text(`Generado el ${formatDateShort(Date.now())}`, PAGE_MARGIN + 180, PAGE_MARGIN + 18, {
      width: CONTENT_WIDTH - 180,
      align: "right",
    });

  cursor.y = PAGE_MARGIN + 42;
  doc
    .moveTo(PAGE_MARGIN, cursor.y)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN, cursor.y)
    .strokeColor(PDF_COLORS.borderLight)
    .lineWidth(1)
    .stroke();
  cursor.y += 14;
}

function drawKpiBoxes(cursor: PdfCursor, report: AdminSupplierAnnualAuditResponse): void {
  const { doc, fonts } = cursor;
  const s = report.summary;
  const gap = 10;
  const boxW = (CONTENT_WIDTH - gap * 2) / 3;
  const boxH = 44;
  const boxes = [
    {
      label: "Faltan facturas",
      value: `${s.missingInvoicesSuppliers} prov. · ${formatEur(s.missingInvoicesEur)}`,
      bg: "#fff1f2",
      border: "#fecdd3",
      fg: "#be123c",
    },
    {
      label: "Posible sobrepago",
      value: `${s.possibleOverpaymentSuppliers} prov. · ${formatEur(s.possibleOverpaymentEur)}`,
      bg: "#fffbeb",
      border: "#fde68a",
      fg: "#b45309",
    },
    {
      label: "Facturas sin salida BBVA",
      value: `${s.invoicesWithoutPaymentSuppliers} prov. · ${formatEur(s.invoicesWithoutPaymentEur)}`,
      bg: "#f0f9ff",
      border: "#bae6fd",
      fg: "#0369a1",
    },
  ];

  boxes.forEach((box, idx) => {
    const x = PAGE_MARGIN + idx * (boxW + gap);
    doc.roundedRect(x, cursor.y, boxW, boxH, 8).fillAndStroke(box.bg, box.border);
    doc
      .font(fonts.bold)
      .fontSize(8)
      .fillColor(box.fg)
      .text(box.label, x + 10, cursor.y + 8, { width: boxW - 20 });
    doc
      .font(fonts.bold)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.ink)
      .text(box.value, x + 10, cursor.y + 22, { width: boxW - 20 });
  });

  cursor.y += boxH + 14;
}

function drawAiSummarySection(cursor: PdfCursor, report: AdminSupplierAnnualAuditResponse): void {
  if (!report.aiSummary && report.aiPriorityActions.length === 0) return;
  const { doc, fonts } = cursor;
  const textWidth = CONTENT_WIDTH - 24;

  let blockHeight = 26;
  if (report.aiSummary) {
    doc.font(fonts.regular).fontSize(9);
    blockHeight += doc.heightOfString(report.aiSummary, { width: textWidth }) + 8;
  }
  for (const action of report.aiPriorityActions) {
    doc.font(fonts.regular).fontSize(8.5);
    blockHeight += doc.heightOfString(`• ${action}`, { width: textWidth }) + 3;
  }

  ensureSpace(cursor, blockHeight + 10);
  doc
    .roundedRect(PAGE_MARGIN, cursor.y, CONTENT_WIDTH, blockHeight, 8)
    .fillAndStroke("#eef2ff", "#c7d2fe");

  let innerY = cursor.y + 10;
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor("#312e81")
    .text(`Resumen IA (${report.year})`, PAGE_MARGIN + 12, innerY);
  innerY += 15;

  if (report.aiSummary) {
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor("#1e1b4b")
      .text(report.aiSummary, PAGE_MARGIN + 12, innerY, { width: textWidth });
    innerY = doc.y + 6;
  }

  for (const action of report.aiPriorityActions) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#312e81")
      .text(`• ${action}`, PAGE_MARGIN + 12, innerY, { width: textWidth });
    innerY = doc.y + 3;
  }

  cursor.y += blockHeight + 14;
}

function drawSupplierDetailLines(cursor: PdfCursor, item: SupplierAuditItem): void {
  const { doc, fonts } = cursor;
  const lineWidth = CONTENT_WIDTH - 20;

  if (item.aiInsight) {
    doc
      .font(fonts.regular)
      .fontSize(8.2)
      .fillColor("#4338ca")
      .text(item.aiInsight, PAGE_MARGIN + 10, cursor.y, { width: lineWidth });
    cursor.y = doc.y + 4;
  }

  for (const b of item.unmatchedBbva.slice(0, 12)) {
    ensureSpace(cursor, 14);
    const partialText =
      b.partialMissingEur !== null ? ` (falta ${formatEur(b.partialMissingEur)})` : "";
    doc
      .font(fonts.regular)
      .fontSize(8)
      .fillColor("#9f1239")
      .text(
        `  BBVA sin factura: ${formatDateShort(b.date)} · ${b.description} · ${formatEur(b.amountEur)}${partialText}`,
        PAGE_MARGIN + 10,
        cursor.y,
        { width: lineWidth },
      );
    cursor.y = doc.y + 2;
  }

  for (const inv of item.unlinkedInvoices.slice(0, 12)) {
    ensureSpace(cursor, 14);
    const numText = inv.invoiceNumber ? ` · Nº ${inv.invoiceNumber}` : "";
    doc
      .font(fonts.regular)
      .fontSize(8)
      .fillColor("#075985")
      .text(
        `  Factura sin BBVA: ${formatDateShort(inv.date)}${numText} · ${formatEur(inv.totalEur)}`,
        PAGE_MARGIN + 10,
        cursor.y,
        { width: lineWidth },
      );
    cursor.y = doc.y + 2;
  }
}

function drawSupplierBlock(cursor: PdfCursor, item: SupplierAuditItem): void {
  ensureSpace(cursor, 58);
  const { doc, fonts } = cursor;
  const style = STATUS_STYLE[item.status];
  const sign = item.deltaEur > 0 ? "+" : "";
  const nifSuffix = item.supplierNif ? ` (${item.supplierNif})` : "";

  doc
    .moveTo(PAGE_MARGIN, cursor.y)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN, cursor.y)
    .strokeColor(PDF_COLORS.borderLight)
    .lineWidth(0.75)
    .stroke();
  cursor.y += 7;

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(`${item.supplierName}${nifSuffix}`, PAGE_MARGIN, cursor.y, {
      width: CONTENT_WIDTH - 115,
    });
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(style.fg)
    .text(style.label, PAGE_MARGIN + CONTENT_WIDTH - 110, cursor.y + 1, {
      width: 110,
      align: "right",
    });
  cursor.y = Math.max(doc.y, cursor.y + 13) + 2;

  doc
    .font(fonts.regular)
    .fontSize(8.2)
    .fillColor(PDF_COLORS.muted)
    .text(
      `BBVA (${item.bbvaCount}): ${formatEur(item.bbvaTotalEur)}   |   Facturas (${item.invoicesCount}): ${formatEur(item.invoicesTotalEur)}   |   Diferencia: ${sign}${formatEur(item.deltaEur)}`,
      PAGE_MARGIN,
      cursor.y,
      { width: CONTENT_WIDTH },
    );
  cursor.y = doc.y + 4;

  drawSupplierDetailLines(cursor, item);
  cursor.y += 6;
}

/** Renders a clean multi-page branded PDF for the annual supplier reconciliation AI audit. */
export async function createSupplierAuditPdfBuffer(
  report: AdminSupplierAnnualAuditResponse,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PdfDocument({ size: "A4", margin: PAGE_MARGIN, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const fonts = registerPdfFonts(doc);
    const cursor: PdfCursor = { doc, fonts, y: PAGE_MARGIN };

    drawHeader(cursor, report.year);
    drawKpiBoxes(cursor, report);
    drawAiSummarySection(cursor, report);

    const withIssues = report.suppliers.filter((s) => s.status !== "balanced");
    const listToRender = withIssues.length > 0 ? withIssues : report.suppliers;

    ensureSpace(cursor, 28);
    doc
      .font(fonts.bold)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.ink)
      .text(
        withIssues.length > 0
          ? `Proveedores con incidencias (${withIssues.length})`
          : `Proveedores (${listToRender.length})`,
        PAGE_MARGIN,
        cursor.y,
      );
    cursor.y = doc.y + 8;

    for (const item of listToRender) {
      drawSupplierBlock(cursor, item);
    }

    doc.end();
  });
}
