import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  drawPdfBrandWordmark,
  drawPdfPill,
  formatPdfEuro,
  PDF_COLORS,
  truncatePdfTextAtWord,
} from "../pdfTheme.js";
import {
  A4_WIDTH,
  formatOrderDate,
  HERO_HEIGHT,
  PAGE_MARGIN,
  type CreateOrderPdfInput,
  type OrderReceiptContext,
} from "./receiptLayout.js";

function resolveStatusBadgeLabel(input: Pick<CreateOrderPdfInput, "payed" | "locale">): string {
  const isEn = input.locale === "en";
  if (input.payed) {
    return isEn ? "CONFIRMED RECEIPT" : "RECIBO CONFIRMADO";
  }
  return isEn ? "PENDING PAYMENT" : "PAGO PENDIENTE";
}

function drawHeroBackdrop(doc: PDFKit.PDFDocument): void {
  doc.rect(0, 0, A4_WIDTH, HERO_HEIGHT).fill(PDF_COLORS.ink);

  // Ambient emerald & blush accents matching the digital site aesthetic
  doc.save();
  doc
    .circle(A4_WIDTH - 40, 28, 96)
    .fillOpacity(0.14)
    .fill(PDF_COLORS.brand);
  doc
    .circle(150, HERO_HEIGHT + 12, 85)
    .fillOpacity(0.08)
    .fill(PDF_COLORS.blush);
  doc.restore();

  doc.rect(0, 0, 5, HERO_HEIGHT).fill(PDF_COLORS.brand);
}

function drawHeroStatusRow(ctx: OrderReceiptContext): void {
  const { doc, fonts, input, shortId } = ctx;
  const statusBadge = resolveStatusBadgeLabel(input);

  const pillW = drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: 70,
    text: statusBadge,
    bgColor: input.payed ? PDF_COLORS.lime : "#fde68a",
    textColor: PDF_COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandSoft)
    .text(`#${shortId}`, PAGE_MARGIN + pillW + 10, 74, { lineBreak: false });
}

function drawHeroOrderDetails(ctx: OrderReceiptContext): void {
  const { doc, fonts, input, shortId } = ctx;
  const isEn = input.locale === "en";
  const cleanOrigin = stripTrailingSlashes(input.siteOrigin);

  doc
    .font(fonts.bold)
    .fontSize(26)
    .fillColor(PDF_COLORS.white)
    .text(isEn ? `Order #${shortId}` : `Pedido #${shortId}`, PAGE_MARGIN, 96, {
      width: 340,
    });

  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(
      `${formatOrderDate(input.timestamp, input.locale)}  ·  ${formatPdfEuro(input.totalEur)}`,
      PAGE_MARGIN,
      130,
      { width: 340 },
    );

  if (input.email) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#a3a3a3")
      .text(truncatePdfTextAtWord(input.email, 48), PAGE_MARGIN, 147, { width: 340 });
  }

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(PDF_COLORS.brand)
    .text(isEn ? "Open your portal →" : "Gestionar en Mi Cuenta →", PAGE_MARGIN, 170, {
      width: 240,
      link: `${cleanOrigin}${isEn ? "/en/account" : "/es/mi-cuenta"}`,
      underline: true,
    });
}

function drawHeroQrPassCard(ctx: OrderReceiptContext, qrBuffer: Buffer): void {
  const { doc, fonts, input, shortId } = ctx;
  const isEn = input.locale === "en";
  const qrCardW = 148;
  const qrCardH = 160;
  const qrCardX = A4_WIDTH - PAGE_MARGIN - qrCardW;
  const qrCardY = 22;

  doc.roundedRect(qrCardX, qrCardY, qrCardW, qrCardH, 14).fill(PDF_COLORS.white);
  doc.image(qrBuffer, qrCardX + 19, qrCardY + 12, { width: 110, height: 110 });

  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.ink)
    .text(isEn ? "STUDIO CHECK-IN QR" : "QR DE PEDIDO EN CENTRO", qrCardX + 8, qrCardY + 126, {
      width: qrCardW - 16,
      align: "center",
    });

  doc
    .font(fonts.regular)
    .fontSize(7)
    .fillColor(PDF_COLORS.muted)
    .text(`#${shortId}`, qrCardX + 8, qrCardY + 139, {
      width: qrCardW - 16,
      align: "center",
    });
}

/** Draws the editorial dark hero header with status badge, order metadata, and QR check-in pass. */
export function drawOrderHero(ctx: OrderReceiptContext, qrBuffer: Buffer): void {
  drawHeroBackdrop(ctx.doc);
  drawPdfBrandWordmark(ctx.doc, ctx.fonts, { x: PAGE_MARGIN, y: 24, tone: "light" });
  drawHeroStatusRow(ctx);
  drawHeroOrderDetails(ctx);
  drawHeroQrPassCard(ctx, qrBuffer);
}
