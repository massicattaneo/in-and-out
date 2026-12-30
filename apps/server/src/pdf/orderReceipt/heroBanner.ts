import { canonicalizePublicWebOrigin } from "@in-and-out/domain";
import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  drawPdfPill,
  drawPdfRightArrow,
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
  doc.save();
  doc.rect(0, 0, A4_WIDTH, HERO_HEIGHT).clip();
  doc.rect(0, 0, A4_WIDTH, HERO_HEIGHT).fill(PDF_COLORS.canvasSage);

  // Soft botanical washes and subtle green apple watermark
  doc
    .circle(A4_WIDTH - 48, 30, 96)
    .fillOpacity(0.55)
    .fill(PDF_COLORS.sageWash);
  doc
    .circle(150, HERO_HEIGHT + 16, 86)
    .fillOpacity(0.45)
    .fill(PDF_COLORS.sageTint);
  doc.fillOpacity(1);

  drawPdfAppleWatermark(doc, { x: 274, y: 74, width: 118, opacity: 0.09 });
  doc.rect(0, 0, 5, HERO_HEIGHT).fill(PDF_COLORS.brand);
  doc.restore();

  doc.rect(0, HERO_HEIGHT - 1, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);
}

function drawHeroStatusRow(ctx: OrderReceiptContext): void {
  const { doc, fonts, input, shortId } = ctx;
  const statusBadge = resolveStatusBadgeLabel(input);

  const pillW = drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: 70,
    text: statusBadge,
    bgColor: input.payed ? PDF_COLORS.brandSoft : "#fef3c7",
    textColor: input.payed ? PDF_COLORS.brandDark : "#92400e",
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandDark)
    .text(`#${shortId}`, PAGE_MARGIN + pillW + 10, 74, { lineBreak: false });
}

function drawHeroOrderDetails(ctx: OrderReceiptContext): void {
  const { doc, fonts, input, shortId } = ctx;
  const isEn = input.locale === "en";
  const cleanOrigin = canonicalizePublicWebOrigin(input.siteOrigin);

  doc
    .font(fonts.bold)
    .fontSize(26)
    .fillColor(PDF_COLORS.ink)
    .text(isEn ? `Order #${shortId}` : `Pedido #${shortId}`, PAGE_MARGIN, 96, {
      width: 340,
    });

  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#474d44")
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
      .fillColor(PDF_COLORS.muted)
      .text(truncatePdfTextAtWord(input.email, 48), PAGE_MARGIN, 147, { width: 340 });
  }

  const portalLabel = isEn ? "Open your portal" : "Gestionar en Mi Cuenta";
  const portalUrl = `${cleanOrigin}${isEn ? "/en/account" : "/es/mi-cuenta"}`;
  doc.font(fonts.bold).fontSize(8.5).fillColor(PDF_COLORS.brandDark);
  const labelWidth = doc.widthOfString(portalLabel);
  doc.text(portalLabel, PAGE_MARGIN, 170, {
    lineBreak: false,
    link: portalUrl,
    underline: true,
  });
  drawPdfRightArrow(doc, {
    x: PAGE_MARGIN + labelWidth + 5,
    y: 174.5,
    size: 6.5,
    color: PDF_COLORS.brandDark,
  });
}

function drawHeroQrPassCard(ctx: OrderReceiptContext, qrBuffer: Buffer): void {
  const { doc, fonts, input, shortId } = ctx;
  const isEn = input.locale === "en";
  const qrCardW = 148;
  const qrCardH = 160;
  const qrCardX = A4_WIDTH - PAGE_MARGIN - qrCardW;
  const qrCardY = 21;

  doc
    .roundedRect(qrCardX, qrCardY, qrCardW, qrCardH, 14)
    .lineWidth(0.9)
    .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderSage);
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

/** Draws the light botanical hero header with status badge, order metadata, and QR check-in pass. */
export function drawOrderHero(ctx: OrderReceiptContext, qrBuffer: Buffer): void {
  drawHeroBackdrop(ctx.doc);
  drawPdfBrandWordmark(ctx.doc, ctx.fonts, { x: PAGE_MARGIN, y: 24, tone: "dark" });
  drawHeroStatusRow(ctx);
  drawHeroOrderDetails(ctx);
  drawHeroQrPassCard(ctx, qrBuffer);
}
