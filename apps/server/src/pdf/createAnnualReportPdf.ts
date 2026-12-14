import { formatEur, type BbvaExpenseCategory } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import type { AnnualFinancialReportData } from "../repositories/adminAnnualReport.js";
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
const MARGIN = 34;
const CONTENT_W = A4_WIDTH - MARGIN * 2;
const FOOTER_Y = A4_HEIGHT - 36;

const CATEGORY_META: Record<BbvaExpenseCategory, { label: string; color: string }> = {
  personal: { label: "Personal y Nóminas", color: "#d97706" },
  alquiler: { label: "Alquiler y Locales", color: "#7c3aed" },
  proveedores_estetica: { label: "Productos y Cosmética", color: "#10b981" },
  suministros: { label: "Suministros (Luz, Agua, Tel.)", color: "#0284c7" },
  marketing: { label: "Marketing y Publicidad", color: "#ec4899" },
  software_it: { label: "Software y Tecnología", color: "#4f46e5" },
  asesoria_servicios: { label: "Asesoría y Servicios", color: "#0d9488" },
  seguros_banca: { label: "Seguros y Banca", color: "#64748b" },
  prestamos: { label: "Préstamos y Financiación", color: "#475569" },
  impuestos: { label: "Impuestos y Tributos", color: "#e11d48" },
  equipamiento: { label: "Equipamiento y Local", color: "#0891b2" },
  viajes_personal: { label: "Viajes, Ocio y Tarjeta", color: "#f97316" },
  otros: { label: "Otros / Sin clasificar", color: "#78716c" },
};

function eur(value: number): string {
  return formatEur(value, { decimals: 2 });
}

function eurCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return `${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}k €`;
  }
  return `${Math.round(value)} €`;
}

function pctText(value: number | null): string {
  if (value === null) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function formatDateEs(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function drawPageHeader(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  subtitle: string,
  pageNumber: number,
  totalPages: number,
) {
  const headerH = pageNumber === 1 ? 86 : 68;
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
  doc.rect(0, 0, A4_WIDTH, headerH).fill(PDF_COLORS.ink);
  doc.rect(0, 0, 5, headerH).fill(PDF_COLORS.brand);

  drawPdfBrandWordmark(doc, fonts, { x: MARGIN, y: pageNumber === 1 ? 18 : 16, tone: "light" });

  const pillText = data.isCurrentYear
    ? `INFORME ANUAL ${data.year} (EN CURSO)`
    : `INFORME ANUAL ${data.year}`;
  doc.font(fonts.bold).fontSize(8);
  const pillW = doc.widthOfString(pillText) + 20;
  drawPdfPill(doc, fonts, {
    x: A4_WIDTH - MARGIN - pillW,
    y: 18,
    text: pillText,
    bgColor: PDF_COLORS.lime,
    textColor: PDF_COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(subtitle, MARGIN, pageNumber === 1 ? 56 : 44, { width: 350, lineBreak: false });

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor("#a3a3a3")
    .text(
      `Generado: ${formatDateEs(data.generatedAtMs)} · Pág. ${pageNumber}/${totalPages}`,
      A4_WIDTH - MARGIN - 180,
      pageNumber === 1 ? 56 : 44,
      { width: 180, align: "right", lineBreak: false },
    );

  // Footer
  doc.rect(MARGIN, FOOTER_Y - 6, CONTENT_W, 0.75).fill(PDF_COLORS.borderLight);
  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.muted)
    .text(
      `HIDIME BELLEZA S.L. · NIF B93140986 · Informe Financiero Anual ${data.year} · Página ${pageNumber} de ${totalPages}`,
      MARGIN,
      FOOTER_Y + 2,
      { width: CONTENT_W, align: "center", lineBreak: false },
    );

  return headerH + 18;
}

function drawSectionTitle(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  title: string,
  y: number,
): number {
  doc.rect(MARGIN, y + 2, 3, 12).fill(PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(PDF_COLORS.ink)
    .text(title, MARGIN + 9, y, { lineBreak: false });
  return y + 20;
}

function drawKpiCards(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const gap = 10;
  const cardW = (CONTENT_W - gap * 3) / 4;
  const cardH = 62;

  const cards = [
    {
      label: "INGRESOS TOTALES",
      value: eur(data.kpis.totalRevenueEur),
      sub: `vs ${data.previousYear}: ${pctText(data.kpis.revenueYoYPct)}`,
      accent: PDF_COLORS.brand,
    },
    {
      label: "GASTOS BBVA",
      value: eur(data.kpis.totalExpensesEur),
      sub: `${data.categories.length} categorías activas`,
      accent: "#e11d48",
    },
    {
      label: "BENEFICIO NETO",
      value: eur(data.kpis.netResultEur),
      sub: `Margen: ${data.kpis.marginPct !== null ? `${data.kpis.marginPct.toFixed(1)}%` : "—"}`,
      accent: data.kpis.netResultEur >= 0 ? PDF_COLORS.brandDark : "#dc2626",
    },
    {
      label: data.vat.netVatPayableEur < 0 ? "IVA A COMPENSAR" : "IVA ANUAL (MOD. 303)",
      value: eur(Math.abs(data.vat.netVatPayableEur)),
      sub: `${data.vat.coveragePct.toFixed(0)}% gastos verificados`,
      accent: data.vat.netVatPayableEur < 0 ? "#0284c7" : PDF_COLORS.ink,
    },
  ];

  cards.forEach((card, idx) => {
    const x = MARGIN + idx * (cardW + gap);
    doc.roundedRect(x, y, cardW, cardH, 6).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);
    doc.rect(x, y, cardW, 3).fill(card.accent);

    doc
      .font(fonts.bold)
      .fontSize(7)
      .fillColor(PDF_COLORS.muted)
      .text(card.label, x + 9, y + 10, { width: cardW - 18, lineBreak: false });

    doc
      .font(fonts.bold)
      .fontSize(12.5)
      .fillColor(PDF_COLORS.ink)
      .text(card.value, x + 9, y + 24, { width: cardW - 18, lineBreak: false });

    doc
      .font(fonts.regular)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.muted)
      .text(card.sub, x + 9, y + 44, { width: cardW - 18, lineBreak: false });
  });

  return y + cardH + 18;
}

/** Draws a crisp 12-month vector grouped bar chart (Ingresos vs Gastos BBVA). */
function drawMonthlyBarChart(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const chartH = 160;
  const leftPad = 48;
  const rightPad = 10;
  const topPad = 24;
  const bottomPad = 26;
  const boxH = chartH + topPad + bottomPad;

  doc.roundedRect(MARGIN, y, CONTENT_W, boxH, 8).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  // Legend
  doc.rect(MARGIN + 14, y + 9, 8, 8).fill(PDF_COLORS.brand);
  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.ink)
    .text(`Ingresos ${data.year}`, MARGIN + 26, y + 9, { lineBreak: false });

  doc.rect(MARGIN + 106, y + 9, 8, 8).fill("#e11d48");
  doc.text(`Gastos BBVA ${data.year}`, MARGIN + 118, y + 9, { lineBreak: false });

  doc.rect(MARGIN + 220, y + 12, 10, 2).fill("#9ca3af");
  doc
    .font(fonts.regular)
    .fillColor(PDF_COLORS.muted)
    .text(`Ingresos ${data.previousYear}`, MARGIN + 234, y + 9, { lineBreak: false });

  const plotX = MARGIN + leftPad;
  const plotY = y + topPad;
  const plotW = CONTENT_W - leftPad - rightPad;
  const plotH = chartH;

  let maxVal = 1000;
  for (const m of data.months) {
    if (m.revenueEur > maxVal) maxVal = m.revenueEur;
    if (m.expensesEur > maxVal) maxVal = m.expensesEur;
    if (m.previousYearRevenueEur > maxVal) maxVal = m.previousYearRevenueEur;
  }
  // Round ceiling up to a clean grid step
  const step = Math.pow(10, Math.floor(Math.log10(maxVal))) / 2;
  const niceMax = Math.ceil(maxVal / step) * step;

  // Horizontal gridlines (4 ticks)
  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const gy = plotY + plotH - ratio * plotH;
    doc
      .strokeColor("#e5e7eb")
      .lineWidth(0.6)
      .moveTo(plotX, gy)
      .lineTo(plotX + plotW, gy)
      .stroke();

    doc
      .font(fonts.regular)
      .fontSize(7)
      .fillColor(PDF_COLORS.muted)
      .text(eurCompact(niceMax * ratio), MARGIN + 4, gy - 4, {
        width: leftPad - 10,
        align: "right",
        lineBreak: false,
      });
  }

  // Bars per month
  const slotW = plotW / 12;
  const barW = Math.min(13, (slotW - 10) / 2);

  const prevPoints: Array<{ x: number; y: number }> = [];

  data.months.forEach((m, idx) => {
    const cx = plotX + idx * slotW + slotW / 2;
    const revH = niceMax > 0 ? (m.revenueEur / niceMax) * plotH : 0;
    const expH = niceMax > 0 ? (m.expensesEur / niceMax) * plotH : 0;

    if (revH > 0) {
      doc.roundedRect(cx - barW - 1, plotY + plotH - revH, barW, revH, 2).fill(PDF_COLORS.brand);
    }
    if (expH > 0) {
      doc.roundedRect(cx + 1, plotY + plotH - expH, barW, expH, 2).fill("#e11d48");
    }

    const prevH = niceMax > 0 ? (m.previousYearRevenueEur / niceMax) * plotH : 0;
    prevPoints.push({ x: cx, y: plotY + plotH - prevH });

    doc
      .font(fonts.bold)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.ink)
      .text(m.label, plotX + idx * slotW, plotY + plotH + 6, {
        width: slotW,
        align: "center",
        lineBreak: false,
      });
  });

  // Previous year revenue trend line overlay
  if (data.kpis.previousYearRevenueEur > 0 && prevPoints.length > 1) {
    doc.save();
    doc.strokeColor("#6b7280").lineWidth(1.25);
    doc.moveTo(prevPoints[0]!.x, prevPoints[0]!.y);
    for (let i = 1; i < prevPoints.length; i++) {
      doc.lineTo(prevPoints[i]!.x, prevPoints[i]!.y);
    }
    doc.stroke();
    for (const pt of prevPoints) {
      doc.circle(pt.x, pt.y, 2).fill("#6b7280");
    }
    doc.restore();
  }

  return y + boxH + 18;
}

function drawQuarterlyTable(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const cols = [
    { label: "TRIM.", w: 52, align: "left" as const },
    { label: "INGRESOS", w: 74, align: "right" as const },
    { label: "GASTOS BBVA", w: 78, align: "right" as const },
    { label: "BENEFICIO", w: 74, align: "right" as const },
    { label: "IVA REPERC.", w: 74, align: "right" as const },
    { label: "IVA SOPORT.", w: 74, align: "right" as const },
    { label: "NETO IVA", w: 66, align: "right" as const },
    { label: "CLI.", w: 35, align: "right" as const },
  ];

  // Header
  doc.roundedRect(MARGIN, y, CONTENT_W, 22, 4).fill(PDF_COLORS.ink);
  let cx = MARGIN + 6;
  doc.font(fonts.bold).fontSize(7.2).fillColor(PDF_COLORS.white);
  for (const col of cols) {
    doc.text(col.label, cx, y + 7, { width: col.w - 6, align: col.align, lineBreak: false });
    cx += col.w;
  }
  y += 24;

  // Rows
  data.quarters.forEach((q, idx) => {
    if (idx % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_W, 20).fill("#fafaf9");
    }
    const vals = [
      q.label,
      eur(q.revenueEur),
      eur(q.expensesEur),
      eur(q.netEur),
      eur(q.vatRepercutidoEur),
      eur(q.vatSoportadoEur),
      eur(q.vatNetEur),
      String(q.newClientsCount),
    ];
    cx = MARGIN + 6;
    doc.font(fonts.regular).fontSize(8).fillColor(PDF_COLORS.ink);
    cols.forEach((col, cIdx) => {
      if (cIdx === 0) doc.font(fonts.bold);
      else doc.font(fonts.regular);
      doc.text(vals[cIdx]!, cx, y + 6, { width: col.w - 6, align: col.align, lineBreak: false });
      cx += col.w;
    });
    doc.rect(MARGIN, y + 20, CONTENT_W, 0.5).fill(PDF_COLORS.borderLight);
    y += 20;
  });

  // Total row
  doc.rect(MARGIN, y, CONTENT_W, 24).fill("#eef7e8");
  const totals = [
    "TOTAL",
    eur(data.kpis.totalRevenueEur),
    eur(data.kpis.totalExpensesEur),
    eur(data.kpis.netResultEur),
    eur(data.vat.repercutidoVatEur),
    eur(data.vat.soportadoVatEur),
    eur(data.vat.netVatPayableEur),
    String(data.kpis.newClientsCount),
  ];
  cx = MARGIN + 6;
  doc.font(fonts.bold).fontSize(8.2).fillColor(PDF_COLORS.ink);
  cols.forEach((col, cIdx) => {
    doc.text(totals[cIdx]!, cx, y + 7, { width: col.w - 6, align: col.align, lineBreak: false });
    cx += col.w;
  });

  return y + 32;
}

/** Draws a vector horizontal bar chart for expense categories ("¿Dónde va el dinero?"). */
function drawCategoryHorizontalChart(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const rows = data.categories;
  if (rows.length === 0) {
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(PDF_COLORS.muted)
      .text("No hay gastos BBVA registrados en este año.", MARGIN, y + 8);
    return y + 32;
  }

  const rowH = 22;
  const boxH = rows.length * rowH + 18;
  doc.roundedRect(MARGIN, y, CONTENT_W, boxH, 8).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  const labelW = 152;
  const barX = MARGIN + labelW + 8;
  const rightInfoW = 118;
  const barMaxW = CONTENT_W - labelW - rightInfoW - 22;
  const maxEur = Math.max(1, rows[0]!.totalEur);

  let ry = y + 10;
  for (const row of rows) {
    const meta = CATEGORY_META[row.category];
    const barW = Math.max(3, (row.totalEur / maxEur) * barMaxW);

    doc.circle(MARGIN + 12, ry + 7, 3.5).fill(meta.color);
    doc
      .font(fonts.bold)
      .fontSize(8)
      .fillColor(PDF_COLORS.ink)
      .text(truncatePdfTextAtWord(meta.label, 26), MARGIN + 20, ry + 3, {
        width: labelW - 16,
        lineBreak: false,
      });

    doc.roundedRect(barX, ry + 3, barMaxW, 9, 4).fill("#e7e5e4");
    doc.roundedRect(barX, ry + 3, barW, 9, 4).fill(meta.color);

    doc
      .font(fonts.bold)
      .fontSize(8)
      .fillColor(PDF_COLORS.ink)
      .text(eur(row.totalEur), barX + barMaxW + 8, ry + 3, {
        width: 68,
        align: "right",
        lineBreak: false,
      });

    doc
      .font(fonts.regular)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.muted)
      .text(`${row.pct.toFixed(1)}%`, barX + barMaxW + 78, ry + 3.5, {
        width: 34,
        align: "right",
        lineBreak: false,
      });

    ry += rowH;
  }

  return y + boxH + 18;
}

function drawTopSuppliersTable(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const cols = [
    { label: "#", w: 24, align: "left" as const },
    { label: "PROVEEDOR / DESTINO", w: 205, align: "left" as const },
    { label: "CATEGORÍA", w: 122, align: "left" as const },
    { label: "PAGOS", w: 46, align: "right" as const },
    { label: "TOTAL", w: 78, align: "right" as const },
    { label: "% GASTO", w: 52, align: "right" as const },
  ];

  doc.roundedRect(MARGIN, y, CONTENT_W, 22, 4).fill(PDF_COLORS.ink);
  let cx = MARGIN + 6;
  doc.font(fonts.bold).fontSize(7.2).fillColor(PDF_COLORS.white);
  for (const col of cols) {
    doc.text(col.label, cx, y + 7, { width: col.w - 6, align: col.align, lineBreak: false });
    cx += col.w;
  }
  y += 24;

  data.topSuppliers.forEach((sup, idx) => {
    if (idx % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_W, 20).fill("#fafaf9");
    }
    const vals = [
      String(idx + 1),
      truncatePdfTextAtWord(sup.name, 34),
      truncatePdfTextAtWord(CATEGORY_META[sup.category].label, 22),
      String(sup.count),
      eur(sup.totalEur),
      `${sup.pct.toFixed(1)}%`,
    ];
    cx = MARGIN + 6;
    cols.forEach((col, cIdx) => {
      doc
        .font(cIdx === 1 || cIdx === 4 ? fonts.bold : fonts.regular)
        .fontSize(8)
        .fillColor(cIdx === 0 || cIdx === 2 ? PDF_COLORS.muted : PDF_COLORS.ink)
        .text(vals[cIdx]!, cx, y + 6, { width: col.w - 6, align: col.align, lineBreak: false });
      cx += col.w;
    });
    doc.rect(MARGIN, y + 20, CONTENT_W, 0.5).fill(PDF_COLORS.borderLight);
    y += 20;
  });

  return y + 16;
}

function drawCentersTable(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const cols = [
    { label: "CENTRO", w: 92, align: "left" as const },
    { label: `INGRESOS ${data.year}`, w: 78, align: "right" as const },
    { label: `AÑO ${data.previousYear}`, w: 72, align: "right" as const },
    { label: "Δ YoY", w: 48, align: "right" as const },
    { label: "ONLINE ASIG.", w: 72, align: "right" as const },
    { label: "GASTOS ASIG.", w: 76, align: "right" as const },
    { label: "BENEFICIO", w: 66, align: "right" as const },
    { label: "CLI.", w: 23, align: "right" as const },
  ];

  doc.roundedRect(MARGIN, y, CONTENT_W, 22, 4).fill(PDF_COLORS.ink);
  let cx = MARGIN + 6;
  doc.font(fonts.bold).fontSize(7).fillColor(PDF_COLORS.white);
  for (const col of cols) {
    doc.text(col.label, cx, y + 7, { width: col.w - 4, align: col.align, lineBreak: false });
    cx += col.w;
  }
  y += 24;

  data.centers.forEach((row, idx) => {
    if (idx % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_W, 22).fill("#fafaf9");
    }
    const vals = [
      row.label,
      eur(row.currentRevenueEur),
      eur(row.previousRevenueEur),
      pctText(row.deltaPct),
      eur(row.allocatedOnlineEur),
      eur(row.allocatedExpensesEur),
      eur(row.netProfitEur),
      String(row.newClientsCount),
    ];
    cx = MARGIN + 6;
    cols.forEach((col, cIdx) => {
      const color =
        cIdx === 3 && row.deltaPct !== null
          ? row.deltaPct >= 0
            ? PDF_COLORS.brandDark
            : "#dc2626"
          : cIdx === 6
            ? row.netProfitEur >= 0
              ? PDF_COLORS.brandDark
              : "#dc2626"
            : PDF_COLORS.ink;
      doc
        .font(cIdx === 0 || cIdx === 6 ? fonts.bold : fonts.regular)
        .fontSize(7.8)
        .fillColor(color)
        .text(vals[cIdx]!, cx, y + 7, { width: col.w - 4, align: col.align, lineBreak: false });
      cx += col.w;
    });
    doc.rect(MARGIN, y + 22, CONTENT_W, 0.5).fill(PDF_COLORS.borderLight);
    y += 22;
  });

  return y + 20;
}

function drawAnnualFiscalSummary(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  data: AnnualFinancialReportData,
  y: number,
): number {
  const gap = 14;
  const colW = (CONTENT_W - gap) / 2;
  const boxH = 196;

  // Left box: IVA Modelo 390 / 303
  doc.roundedRect(MARGIN, y, colW, boxH, 8).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text("Liquidación IVA Anual (Mod. 303 / 390)", MARGIN + 12, y + 12);

  const leftRows: Array<[string, string, boolean?]> = [
    ["Base imponible repercutida (21%)", eur(data.vat.repercutidoBaseEur)],
    ["IVA Repercutido (Entradas)", `+${eur(data.vat.repercutidoVatEur)}`],
    ["Base imponible soportada", eur(data.vat.soportadoBaseEur)],
    ["IVA Soportado deducible", `−${eur(data.vat.soportadoVatEur)}`],
    [
      "ISP Intracomunitario (neto 0 €)",
      `${eur(data.vat.intraEuIspBaseEur)} (IVA ${eur(data.vat.intraEuIspVatEur)})`,
    ],
    ["A compensar trimestres ant.", `−${eur(data.vat.carryOverCreditEur)}`],
    [
      data.vat.netVatPayableEur < 0 ? "RESULTADO: A COMPENSAR" : "RESULTADO: A INGRESAR",
      eur(data.vat.netVatPayableEur),
      true,
    ],
  ];

  let ly = y + 34;
  for (const [label, val, bold] of leftRows) {
    if (bold) {
      doc.rect(MARGIN + 10, ly - 3, colW - 20, 22).fill("#eef7e8");
    }
    doc
      .font(bold ? fonts.bold : fonts.regular)
      .fontSize(bold ? 8.5 : 8)
      .fillColor(bold ? PDF_COLORS.brandDark : PDF_COLORS.ink)
      .text(label, MARGIN + 12, ly + 2, { width: colW - 110, lineBreak: false })
      .text(val, MARGIN + colW - 102, ly + 2, { width: 90, align: "right", lineBreak: false });
    ly += bold ? 24 : 21;
  }

  // Right box: Non-VAT & IRPF withholdings
  const rx = MARGIN + colW + gap;
  doc.roundedRect(rx, y, colW, boxH, 8).fillAndStroke("#fafaf9", PDF_COLORS.borderLight);
  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text("Costes Exentos IVA y Retenciones IRPF", rx + 12, y + 12);

  const rightRows: Array<[string, string, boolean?]> = [
    ["Salarios / Nóminas (0% IVA)", eur(data.vat.salariesEur)],
    ["Seguridad Social / TGSS (0% IVA)", eur(data.vat.socialSecurityEur)],
    ["Tributos e Impuestos (0% IVA)", eur(data.vat.taxesEur)],
    ["IRPF Alquileres estimado (Mod. 115)", eur(data.vat.rentIrpf115Eur)],
    ["IRPF Profesionales estimado (Mod. 111)", eur(data.vat.professionalIrpf111Eur)],
    ["Ingresos declarados (Facturas)", eur(data.kpis.declaredRevenueEur)],
    ["Cobertura fiscal verificada", `${data.vat.coveragePct.toFixed(1)}%`, true],
  ];

  let ry = y + 34;
  for (const [label, val, bold] of rightRows) {
    if (bold) {
      doc.rect(rx + 10, ry - 3, colW - 20, 22).fill("#f5f5f4");
    }
    doc
      .font(bold ? fonts.bold : fonts.regular)
      .fontSize(bold ? 8.5 : 8)
      .fillColor(PDF_COLORS.ink)
      .text(label, rx + 12, ry + 2, { width: colW - 102, lineBreak: false })
      .text(val, rx + colW - 94, ry + 2, { width: 82, align: "right", lineBreak: false });
    ry += bold ? 24 : 21;
  }

  return y + boxH + 16;
}

/** Generates a 3-page executive A4 PDF financial report for a full year (or YTD). */
export function createAnnualReportPdfBuffer(data: AnnualFinancialReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PdfDocument({ size: "A4", margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = registerPdfFonts(doc);
    const totalPages = 3;

    // === PAGE 1: Executive Summary, Monthly Bar Chart & Quarterly Table ===
    let y = drawPageHeader(
      doc,
      fonts,
      data,
      "Resumen Ejecutivo · Evolución Mensual e IVA Trimestral",
      1,
      totalPages,
    );
    y = drawKpiCards(doc, fonts, data, y);
    y = drawSectionTitle(
      doc,
      fonts,
      `Evolución mensual: Ingresos vs Gastos BBVA (${data.year} vs ${data.previousYear})`,
      y,
    );
    y = drawMonthlyBarChart(doc, fonts, data, y);
    y = drawSectionTitle(doc, fonts, `Resumen por trimestres (${data.year})`, y);
    drawQuarterlyTable(doc, fonts, data, y);

    // === PAGE 2: Where the Money Goes (Categories Bar Chart & Top Suppliers) ===
    doc.addPage();
    y = drawPageHeader(
      doc,
      fonts,
      data,
      "¿Dónde va el dinero? · Distribución de Gastos y Principales Proveedores",
      2,
      totalPages,
    );
    y = drawSectionTitle(doc, fonts, `Distribución de gastos por tipo (${data.year})`, y);
    y = drawCategoryHorizontalChart(doc, fonts, data, y);
    y = drawSectionTitle(doc, fonts, "Principales proveedores y destinos de pago (Top 12)", y);
    drawTopSuppliersTable(doc, fonts, data, y);

    // === PAGE 3: Center Profitability & Annual Fiscal Summary ===
    doc.addPage();
    y = drawPageHeader(
      doc,
      fonts,
      data,
      "Rentabilidad por Centro y Liquidación Fiscal Anual (Modelo 303 / 390)",
      3,
      totalPages,
    );
    y = drawSectionTitle(
      doc,
      fonts,
      `Rentabilidad por centro y comparativa YoY (${data.year} vs ${data.previousYear})`,
      y,
    );
    y = drawCentersTable(doc, fonts, data, y);
    y = drawSectionTitle(doc, fonts, `Resumen fiscal anual (${data.year})`, y);
    drawAnnualFiscalSummary(doc, fonts, data, y);

    doc.end();
  });
}
