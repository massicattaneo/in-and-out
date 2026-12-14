import { stripTrailingSlashes } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import QRCode from "qrcode";
import type { GiftPdfTreatmentItem } from "../repositories/gifts.js";
import {
  drawPdfBrandWordmark,
  drawPdfPill,
  formatPdfEuro,
  PDF_COLORS as COLORS,
  registerPdfFonts,
  truncatePdfTextAtWord as truncateAtWord,
  type PdfFontSet as FontSet,
} from "./pdfTheme.js";

export interface CreateGiftPdfInput {
  giftId: string;
  name: string;
  credit: number;
  items: readonly GiftPdfTreatmentItem[];
  locale: "es" | "en";
  siteOrigin: string;
  message?: string;
}

const PAGE_WIDTH = 640;
const PAGE_HEIGHT = 340;

function buildGiftSummaryLine(
  items: readonly GiftPdfTreatmentItem[],
  credit: number,
  locale: "es" | "en",
): string {
  const totalSessions = items.reduce((sum, item) => sum + item.quantity, 0);
  const parts: string[] = [];

  if (totalSessions > 0) {
    if (locale === "en") {
      parts.push(`${totalSessions} ${totalSessions === 1 ? "treatment" : "treatments"}`);
    } else {
      parts.push(`${totalSessions} ${totalSessions === 1 ? "tratamiento" : "tratamientos"}`);
    }
  }
  if (credit > 0) {
    parts.push(
      locale === "en" ? `${formatPdfEuro(credit)} gift credit` : `Cheque ${formatPdfEuro(credit)}`,
    );
  }

  if (parts.length === 0) {
    return locale === "en" ? "Personalized beauty gift" : "Regalo de belleza personalizado";
  }

  const prefix = locale === "en" ? "Includes: " : "Incluye: ";
  return `${prefix}${parts.join(" · ")}`;
}

function drawCoverPage(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  qrBuffer: Buffer,
  giftUrl: string,
) {
  const isEn = input.locale === "en";
  const recipient = input.name.trim() || (isEn ? "Someone Special" : "Alguien Especial");

  // Dark editorial backdrop
  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill(COLORS.ink);

  // Subtle ambient glow circles
  doc.save();
  doc
    .circle(PAGE_WIDTH - 45, 35, 110)
    .fillOpacity(0.14)
    .fill(COLORS.brand);
  doc
    .circle(130, PAGE_HEIGHT + 15, 95)
    .fillOpacity(0.08)
    .fill(COLORS.blush);
  doc.restore();

  // Left accent bar & inner hairline frame
  doc.rect(0, 0, 6, PAGE_HEIGHT).fill(COLORS.brand);
  doc
    .roundedRect(18, 16, PAGE_WIDTH - 36, PAGE_HEIGHT - 32, 14)
    .lineWidth(0.75)
    .strokeColor(COLORS.borderDark)
    .stroke();

  // Header row
  drawPdfBrandWordmark(doc, fonts, { x: 38, y: 32, tone: "light" });

  const badgeText = isEn ? "GIFT CARD" : "TARJETA REGALO";
  doc.font(fonts.bold).fontSize(8.5);
  const badgeWidth = doc.widthOfString(badgeText) + 22;
  drawPdfPill(doc, fonts, {
    x: PAGE_WIDTH - 38 - badgeWidth,
    y: 34,
    text: badgeText,
    bgColor: COLORS.lime,
    textColor: COLORS.ink,
    fontSize: 8.5,
    padX: 11,
    padY: 5,
  });

  // Main recipient typography (left column)
  const leftX = 38;
  const leftWidth = 360;

  doc
    .font(fonts.bold)
    .fontSize(8.5)
    .fillColor(COLORS.brand)
    .text(isEn ? "BEAUTY GIFT EXPERIENCE" : "REGALA BELLEZA EN MÁLAGA", leftX, 86, {
      width: leftWidth,
      characterSpacing: 1.2,
    });

  doc
    .font(fonts.cond)
    .fontSize(12)
    .fillColor("#a3a3a3")
    .text(isEn ? "FOR" : "PARA", leftX, 108, { width: leftWidth });

  const nameSize = recipient.length > 26 ? 20 : recipient.length > 18 ? 24 : 30;
  doc.font(fonts.bold).fontSize(nameSize).fillColor(COLORS.white).text(recipient, leftX, 126, {
    width: leftWidth,
    height: 44,
    ellipsis: true,
  });

  // Personal message or editorial tagline
  const dedication = input.message?.trim()
    ? truncateAtWord(input.message.trim(), 125)
    : isEn
      ? "A calm moment crafted exclusively for you in our Málaga studios."
      : "Un momento pensado exclusivamente para ti en nuestros centros de Málaga.";

  doc.rect(leftX, 178, 2.5, 28).fill(COLORS.brand);
  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor(COLORS.stoneLight)
    .text(dedication, leftX + 12, 179, {
      width: leftWidth - 16,
      height: 32,
      lineGap: 2,
    });

  // Summary + validity
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.brandSoft)
    .text(buildGiftSummaryLine(input.items, input.credit, input.locale), leftX, 224, {
      width: leftWidth,
    });

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor("#8c8c8c")
    .text(
      isEn
        ? "Valid for 1 year · Salitre · Buenaventura · Puertanueva"
        : "Válida 1 año · Salitre · Buenaventura · Puertanueva",
      leftX,
      241,
      { width: leftWidth },
    );

  // Interactive CTA link
  const ctaLabel = isEn ? "OPEN YOUR GIFT CARD →" : "DESCUBRE TU REGALO Y RESERVA →";
  doc.font(fonts.bold).fontSize(10.5).fillColor(COLORS.lime).text(ctaLabel, leftX, 282, {
    width: leftWidth,
    underline: true,
    link: giftUrl,
  });

  // Right column QR code container
  const qrBoxX = 426;
  const qrBoxY = 80;
  const qrBoxW = 176;
  const qrBoxH = 216;

  doc.roundedRect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 16).fill(COLORS.white);
  doc.image(qrBuffer, qrBoxX + 21, qrBoxY + 16, { width: 134, height: 134 });

  doc
    .font(fonts.bold)
    .fontSize(8.5)
    .fillColor(COLORS.ink)
    .text(isEn ? "SCAN TO REDEEM" : "ESCANEA PARA CANJEAR", qrBoxX + 10, qrBoxY + 158, {
      width: qrBoxW - 20,
      align: "center",
    });

  const codeLabel =
    input.giftId === "preview"
      ? isEn
        ? "DIGITAL PREVIEW"
        : "AVANCE DIGITAL"
      : input.giftId.toUpperCase();
  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(codeLabel, qrBoxX + 10, qrBoxY + 175, {
      width: qrBoxW - 20,
      align: "center",
    });

  doc
    .font(fonts.regular)
    .fontSize(7)
    .fillColor(COLORS.brandDark)
    .text("inandoutbelleza.es", qrBoxX + 10, qrBoxY + 192, {
      width: qrBoxW - 20,
      align: "center",
      link: giftUrl,
    });
}

function drawCreditPage(doc: PDFKit.PDFDocument, fonts: FontSet, input: CreateGiftPdfInput) {
  const isEn = input.locale === "en";
  const recipient = input.name.trim() || (isEn ? "Someone Special" : "Alguien Especial");

  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill(COLORS.canvas);
  doc
    .roundedRect(16, 16, PAGE_WIDTH - 32, PAGE_HEIGHT - 32, 14)
    .fillAndStroke(COLORS.white, COLORS.borderLight);

  // Dark left sidebar inside the card
  doc.save();
  doc.roundedRect(16, 16, 194, PAGE_HEIGHT - 32, 14).clip();
  doc.rect(16, 16, 194, PAGE_HEIGHT - 32).fill(COLORS.ink);
  doc.restore();

  drawPdfBrandWordmark(doc, fonts, { x: 34, y: 34, tone: "light" });

  drawPdfPill(doc, fonts, {
    x: 34,
    y: 120,
    text: isEn ? "GIFT CREDIT" : "CHEQUE REGALO",
    bgColor: COLORS.lime,
    textColor: COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4.5,
  });

  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#a3a3a3")
    .text(isEn ? "Recipient" : "Destinatario", 34, 240, { width: 158 });

  doc
    .font(fonts.bold)
    .fontSize(13)
    .fillColor(COLORS.white)
    .text(recipient, 34, 255, { width: 158, height: 36, ellipsis: true });

  // Right content area
  const contentX = 238;
  const contentW = 362;

  doc
    .font(fonts.bold)
    .fontSize(9)
    .fillColor(COLORS.brandDark)
    .text(isEn ? "FLEXIBLE STUDIO BALANCE" : "SALDO FLEXIBLE EN CENTROS", contentX, 46, {
      width: contentW,
      characterSpacing: 1.1,
    });

  doc
    .font(fonts.bold)
    .fontSize(50)
    .fillColor(COLORS.ink)
    .text(formatPdfEuro(input.credit), contentX, 74, { width: contentW });

  doc.rect(contentX, 142, 64, 3).fill(COLORS.brand);

  doc
    .font(fonts.regular)
    .fontSize(10.5)
    .fillColor("#444444")
    .text(
      isEn
        ? "Redeem this balance across treatments, packs, or clinical skincare products at any of our three Málaga centers."
        : "Canjea este importe en tratamientos, bonos o cosmética profesional en cualquiera de nuestros tres centros de Málaga.",
      contentX,
      162,
      { width: contentW, lineGap: 3 },
    );

  // Studio footer
  doc.rect(contentX, 258, contentW, 0.75).fill(COLORS.borderLight);
  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(COLORS.ink)
    .text("SALITRE · BUENAVENTURA · PUERTANUEVA", contentX, 272, { width: contentW });
  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text("C. Salitre 11 · C. Prta Buenaventura 4 · C. Puerta Nueva 10 — Málaga", contentX, 286, {
      width: contentW,
    });
}

function drawTreatmentPage(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  item: GiftPdfTreatmentItem,
) {
  const isEn = input.locale === "en";
  const recipient = input.name.trim() || (isEn ? "Someone Special" : "Alguien Especial");

  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT).fill(COLORS.canvas);
  doc
    .roundedRect(16, 16, PAGE_WIDTH - 32, PAGE_HEIGHT - 32, 14)
    .fillAndStroke(COLORS.white, COLORS.borderLight);

  // Dark left panel
  doc.save();
  doc.roundedRect(16, 16, 194, PAGE_HEIGHT - 32, 14).clip();
  doc.rect(16, 16, 194, PAGE_HEIGHT - 32).fill(COLORS.ink);
  doc.restore();

  drawPdfBrandWordmark(doc, fonts, { x: 34, y: 34, tone: "light" });

  const sessionsLabel = isEn
    ? `${item.quantity} ${item.quantity === 1 ? "SESSION" : "SESSIONS"}`
    : `${item.quantity} ${item.quantity === 1 ? "SESIÓN" : "SESIONES"}`;

  drawPdfPill(doc, fonts, {
    x: 34,
    y: 118,
    text: sessionsLabel,
    bgColor: COLORS.lime,
    textColor: COLORS.ink,
    fontSize: 8.5,
    padX: 11,
    padY: 5,
  });

  if (item.averageDuration > 0) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor(COLORS.stoneLight)
      .text(
        isEn
          ? `Approx. ${item.averageDuration} min / session`
          : `Duración aprox. ${item.averageDuration} min`,
        34,
        154,
        { width: 158 },
      );
  }

  doc
    .font(fonts.regular)
    .fontSize(8.5)
    .fillColor("#a3a3a3")
    .text(isEn ? "For" : "Para", 34, 240, { width: 158 });

  doc
    .font(fonts.bold)
    .fontSize(12.5)
    .fillColor(COLORS.white)
    .text(recipient, 34, 255, { width: 158, height: 36, ellipsis: true });

  // Right content area
  const contentX = 236;
  const contentW = 366;

  drawPdfPill(doc, fonts, {
    x: contentX,
    y: 36,
    text: item.type.toUpperCase(),
    bgColor: COLORS.brandSoft,
    textColor: COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  const titleSize = item.title.length > 36 ? 17 : item.title.length > 24 ? 20 : 23;
  doc.font(fonts.bold).fontSize(titleSize).fillColor(COLORS.ink).text(item.title, contentX, 72, {
    width: contentW,
    height: 58,
    ellipsis: true,
  });

  const descriptionText =
    item.description.length > 0
      ? truncateAtWord(item.description, 220)
      : isEn
        ? "Personalized beauty ritual performed by our specialists at In&Out Belleza Málaga."
        : "Ritual de belleza personalizado realizado por nuestras especialistas en In&Out Belleza Málaga.";

  doc.font(fonts.regular).fontSize(9.5).fillColor("#525252").text(descriptionText, contentX, 134, {
    width: contentW,
    height: 76,
    lineGap: 2.5,
  });

  if (item.bookingUrl) {
    const ctaText = isEn ? "BOOK THIS TREATMENT →" : "RESERVAR ESTE TRATAMIENTO →";
    const pillW = drawPdfPill(doc, fonts, {
      x: contentX,
      y: 222,
      text: ctaText,
      bgColor: COLORS.brand,
      textColor: COLORS.white,
      fontSize: 9,
      padX: 14,
      padY: 7,
    });
    doc.link(contentX, 222, pillW, 24, item.bookingUrl);
  }

  doc.rect(contentX, 268, contentW, 0.75).fill(COLORS.borderLight);
  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(
      "Salitre (951 131 460) · Buenaventura (951 387 919) · Puertanueva — Málaga",
      contentX,
      280,
      { width: contentW },
    );
}

/** Generates a refreshed multi-page luxury PDF buffer for an In&Out gift card. */
export async function createGiftPdfBuffer(input: CreateGiftPdfInput): Promise<Buffer> {
  const normalizedOrigin = stripTrailingSlashes(input.siteOrigin);
  const cardPath =
    input.locale === "en"
      ? `/en/my-gift-card/${encodeURIComponent(input.giftId)}`
      : `/es/mi-tarjeta-regalo/${encodeURIComponent(input.giftId)}`;
  const giftUrl = `${normalizedOrigin}${cardPath}`;

  const qrBuffer = await QRCode.toBuffer(giftUrl, {
    margin: 1,
    width: 268,
    color: {
      dark: COLORS.ink,
      light: COLORS.white,
    },
  });

  const doc = new PdfDocument({
    size: [PAGE_WIDTH, PAGE_HEIGHT],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title:
        input.locale === "en"
          ? `In&Out Gift Card - ${input.name}`
          : `Tarjeta Regalo In&Out - ${input.name}`,
      Author: "In&Out Centro Belleza Málaga",
    },
  });

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const fonts = registerPdfFonts(doc);

  drawCoverPage(doc, fonts, input, qrBuffer, giftUrl);

  if (input.credit > 0) {
    doc.addPage();
    drawCreditPage(doc, fonts, input);
  }

  for (const item of input.items) {
    doc.addPage();
    drawTreatmentPage(doc, fonts, input, item);
  }

  doc.end();
  return done;
}
