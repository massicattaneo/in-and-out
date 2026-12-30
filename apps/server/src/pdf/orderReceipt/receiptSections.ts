import { canonicalizePublicWebOrigin } from "@in-and-out/domain";
import {
  drawPdfPill,
  drawPdfRightArrow,
  formatPdfEuro,
  PDF_COLORS,
  truncatePdfTextAtWord,
} from "../pdfTheme.js";
import {
  A4_WIDTH,
  CONTENT_WIDTH,
  ensureReceiptSpace,
  getCategoryBadgeLabel,
  MAX_BODY_Y,
  PAGE_MARGIN,
  startContinuationPage,
  type OrderPdfGiftItem,
  type OrderPdfLineItem,
  type OrderPdfShippingAddress,
  type OrderReceiptContext,
} from "./receiptLayout.js";

const SERVICE_HEADER_HEIGHT = 42;
const SERVICE_ROW_HEIGHT = 34;
const GIFT_HEADER_HEIGHT = 26;
const GIFT_ROW_HEIGHT = 44;
const PRODUCT_ROW_HEIGHT = 34;
const SHIPPING_BOX_HEIGHT = 58;

function resolveServiceStatusLabel(item: OrderPdfLineItem, locale: "es" | "en"): string {
  const isEn = locale === "en";
  if (item.used) {
    return isEn ? "REDEEMED" : "CANJEADO";
  }
  return isEn ? "READY" : "DISPONIBLE";
}

function resolveProductStatusLabel(item: OrderPdfLineItem, locale: "es" | "en"): string {
  const isEn = locale === "en";
  if (item.used) {
    return isEn ? "DISPATCHED" : "ENVIADO";
  }
  return isEn ? "PREPARING" : "EN PREPARACIÓN";
}

function drawServicesSectionHeader(ctx: OrderReceiptContext): void {
  const { doc, fonts, input } = ctx;
  const isEn = input.locale === "en";

  drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: ctx.cursorY,
    text: isEn ? "TREATMENTS & BONUS PACKS" : "TRATAMIENTOS Y BONOS",
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.muted)
    .text(
      isEn
        ? "Book your appointment online or show this QR at reception."
        : "Reserva tu cita online o presenta este QR en recepción.",
      PAGE_MARGIN,
      ctx.cursorY + 22,
      { width: CONTENT_WIDTH },
    );

  ctx.cursorY += SERVICE_HEADER_HEIGHT;
}

function drawServiceRow(ctx: OrderReceiptContext, item: OrderPdfLineItem): void {
  const { doc, fonts, input } = ctx;

  doc
    .roundedRect(PAGE_MARGIN, ctx.cursorY, CONTENT_WIDTH, SERVICE_ROW_HEIGHT - 6, 10)
    .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

  const badgeW = drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN + 10,
    y: ctx.cursorY + 7,
    text: getCategoryBadgeLabel(item.category, input.locale),
    bgColor: PDF_COLORS.sageTint,
    textColor: PDF_COLORS.brandDark,
    fontSize: 6.8,
    padX: 7,
    padY: 3,
  });

  const titleX = PAGE_MARGIN + 18 + badgeW;
  const statusText = resolveServiceStatusLabel(item, input.locale);

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(`${item.quantity} × ${truncatePdfTextAtWord(item.title, 48)}`, titleX, ctx.cursorY + 9, {
      width: CONTENT_WIDTH - badgeW - 96,
      lineBreak: false,
    });

  doc
    .font(fonts.bold)
    .fontSize(7.2)
    .fillColor(item.used ? PDF_COLORS.muted : PDF_COLORS.brandDark)
    .text(statusText, A4_WIDTH - PAGE_MARGIN - 82, ctx.cursorY + 10, {
      width: 72,
      align: "right",
      lineBreak: false,
    });

  ctx.cursorY += SERVICE_ROW_HEIGHT;
}

export function drawServicesSection(
  ctx: OrderReceiptContext,
  serviceItems: readonly OrderPdfLineItem[],
): void {
  if (serviceItems.length === 0) return;

  const needed = SERVICE_HEADER_HEIGHT + serviceItems.length * SERVICE_ROW_HEIGHT + 14;
  ensureReceiptSpace(ctx, Math.min(needed, SERVICE_HEADER_HEIGHT + SERVICE_ROW_HEIGHT * 2));
  drawServicesSectionHeader(ctx);

  for (const item of serviceItems) {
    if (ctx.cursorY + SERVICE_ROW_HEIGHT > MAX_BODY_Y) {
      ctx.cursorY = startContinuationPage(ctx);
      drawServicesSectionHeader(ctx);
    }
    drawServiceRow(ctx, item);
  }

  ctx.cursorY += 10;
}

function buildGiftDetailsLine(gift: OrderPdfGiftItem, locale: "es" | "en"): string {
  const isEn = locale === "en";
  const parts: string[] = [formatPdfEuro(gift.amountEur)];

  if (gift.treatmentsCount > 0) {
    parts.push(
      isEn ? `${gift.treatmentsCount} treatments` : `${gift.treatmentsCount} tratamientos`,
    );
  }
  if (gift.creditEur > 0) {
    parts.push(
      isEn ? `${formatPdfEuro(gift.creditEur)} credit` : `Cheque ${formatPdfEuro(gift.creditEur)}`,
    );
  }

  return parts.join(" · ");
}

function drawGiftCardRow(
  ctx: OrderReceiptContext,
  gift: OrderPdfGiftItem,
  cleanOrigin: string,
): void {
  const { doc, fonts, input } = ctx;
  const isEn = input.locale === "en";

  doc
    .roundedRect(PAGE_MARGIN, ctx.cursorY, CONTENT_WIDTH, GIFT_ROW_HEIGHT - 6, 10)
    .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

  const giftPath = isEn ? "/en/my-gift-card/" : "/es/mi-tarjeta-regalo/";
  const giftUrl = `${cleanOrigin}${giftPath}${encodeURIComponent(gift.id)}`;

  doc
    .font(fonts.bold)
    .fontSize(10.5)
    .fillColor(PDF_COLORS.ink)
    .text(
      isEn
        ? `Gift for ${truncatePdfTextAtWord(gift.name, 34)}`
        : `Regalo para ${truncatePdfTextAtWord(gift.name, 34)}`,
      PAGE_MARGIN + 12,
      ctx.cursorY + 7,
      { width: 320, lineBreak: false },
    );

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(PDF_COLORS.muted)
    .text(buildGiftDetailsLine(gift, input.locale), PAGE_MARGIN + 12, ctx.cursorY + 21, {
      width: 320,
      lineBreak: false,
    });

  const giftCtaLabel = isEn ? "OPEN GIFT CARD" : "VER TARJETA";
  doc.font(fonts.bold).fontSize(8.2).fillColor(PDF_COLORS.brandDark);
  const giftCtaW = doc.widthOfString(giftCtaLabel);
  const giftCtaX = A4_WIDTH - PAGE_MARGIN - 20 - giftCtaW;
  doc.text(giftCtaLabel, giftCtaX, ctx.cursorY + 14, {
    lineBreak: false,
    underline: true,
    link: giftUrl,
  });
  drawPdfRightArrow(doc, {
    x: A4_WIDTH - PAGE_MARGIN - 15,
    y: ctx.cursorY + 18,
    size: 6,
    color: PDF_COLORS.brandDark,
  });

  ctx.cursorY += GIFT_ROW_HEIGHT;
}

export function drawGiftCardsSection(ctx: OrderReceiptContext): void {
  const { doc, fonts, input } = ctx;
  if (input.gifts.length === 0) return;

  ensureReceiptSpace(ctx, GIFT_HEADER_HEIGHT + GIFT_ROW_HEIGHT + 10);

  drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: ctx.cursorY,
    text: input.locale === "en" ? "GIFT CARDS" : "TARJETAS REGALO",
    bgColor: PDF_COLORS.brandSoft,
    textColor: PDF_COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });
  ctx.cursorY += GIFT_HEADER_HEIGHT;

  const cleanOrigin = canonicalizePublicWebOrigin(input.siteOrigin);
  for (const gift of input.gifts) {
    ensureReceiptSpace(ctx, GIFT_ROW_HEIGHT);
    drawGiftCardRow(ctx, gift, cleanOrigin);
  }

  ctx.cursorY += 10;
}

function drawProductRow(ctx: OrderReceiptContext, item: OrderPdfLineItem): void {
  const { doc, fonts, input } = ctx;

  doc
    .roundedRect(PAGE_MARGIN, ctx.cursorY, CONTENT_WIDTH, 28, 10)
    .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.ink)
    .text(
      `${item.quantity} × ${truncatePdfTextAtWord(item.title, 56)}`,
      PAGE_MARGIN + 12,
      ctx.cursorY + 9,
      { width: CONTENT_WIDTH - 104, lineBreak: false },
    );

  doc
    .font(fonts.bold)
    .fontSize(7.2)
    .fillColor(item.used ? PDF_COLORS.brandDark : PDF_COLORS.muted)
    .text(
      resolveProductStatusLabel(item, input.locale),
      A4_WIDTH - PAGE_MARGIN - 92,
      ctx.cursorY + 10,
      {
        width: 80,
        align: "right",
        lineBreak: false,
      },
    );

  ctx.cursorY += PRODUCT_ROW_HEIGHT;
}

function drawShippingDestinationBox(
  ctx: OrderReceiptContext,
  sendTo: OrderPdfShippingAddress,
): void {
  const { doc, fonts, input } = ctx;
  ensureReceiptSpace(ctx, SHIPPING_BOX_HEIGHT);

  doc
    .roundedRect(PAGE_MARGIN, ctx.cursorY, CONTENT_WIDTH, 52, 10)
    .fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.ink)
    .text(
      input.locale === "en" ? "SHIPPING DESTINATION" : "DIRECCIÓN DE ENVÍO",
      PAGE_MARGIN + 12,
      ctx.cursorY + 8,
    );

  const addrLine = [
    sendTo.name,
    sendTo.address,
    `${sendTo.cap ?? ""} ${sendTo.city ?? ""}`.trim(),
    sendTo.tel ? `Tel: ${sendTo.tel}` : "",
  ]
    .filter(Boolean)
    .join("  ·  ");

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#444444")
    .text(truncatePdfTextAtWord(addrLine, 96), PAGE_MARGIN + 12, ctx.cursorY + 23, {
      width: CONTENT_WIDTH - 24,
    });

  ctx.cursorY += 60;
}

export function drawProductsAndShippingSection(
  ctx: OrderReceiptContext,
  productItems: readonly OrderPdfLineItem[],
): void {
  const { doc, fonts, input } = ctx;
  const hasShipping = Boolean(input.sendTo?.address && input.sendTo?.city);
  if (productItems.length === 0 && !hasShipping) return;

  const shippingBoxH = hasShipping ? SHIPPING_BOX_HEIGHT : 0;
  ensureReceiptSpace(ctx, 32 + (productItems.length > 0 ? PRODUCT_ROW_HEIGHT : 0) + shippingBoxH);

  drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: ctx.cursorY,
    text: input.locale === "en" ? "SKINCARE & SHIPPING" : "COSMÉTICA Y ENVÍO",
    bgColor: "#e7e5e4",
    textColor: PDF_COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });
  ctx.cursorY += 26;

  for (const item of productItems) {
    ensureReceiptSpace(ctx, PRODUCT_ROW_HEIGHT);
    drawProductRow(ctx, item);
  }

  if (hasShipping && input.sendTo) {
    drawShippingDestinationBox(ctx, input.sendTo);
  }
}

export function drawTotalPaidSummary(ctx: OrderReceiptContext): void {
  const { doc, fonts, input } = ctx;
  ensureReceiptSpace(ctx, 48);

  doc
    .roundedRect(PAGE_MARGIN, ctx.cursorY + 4, CONTENT_WIDTH, 40, 12)
    .lineWidth(1.1)
    .fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.brand);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.brandDark)
    .text(
      input.locale === "en" ? "TOTAL PAID" : "TOTAL PAGADO",
      PAGE_MARGIN + 16,
      ctx.cursorY + 18,
      {
        lineBreak: false,
      },
    );

  doc
    .font(fonts.bold)
    .fontSize(15)
    .fillColor(PDF_COLORS.ink)
    .text(formatPdfEuro(input.totalEur), A4_WIDTH - PAGE_MARGIN - 160, ctx.cursorY + 15, {
      width: 144,
      align: "right",
      lineBreak: false,
    });
}
