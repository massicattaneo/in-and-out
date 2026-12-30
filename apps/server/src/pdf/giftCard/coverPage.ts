import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  drawPdfPill,
  drawPdfRightArrow,
  PDF_COLORS as COLORS,
  truncatePdfTextAtWord as truncateAtWord,
  type PdfFontSet as FontSet,
} from "../pdfTheme.js";
import {
  buildGiftSummaryLine,
  GIFT_PAGE_HEIGHT,
  GIFT_PAGE_WIDTH,
  resolveGiftRecipientName,
  type CreateGiftPdfInput,
} from "./giftCardLayout.js";

export interface DrawCoverPageParams {
  doc: PDFKit.PDFDocument;
  fonts: FontSet;
  input: CreateGiftPdfInput;
  qrBuffer: Buffer;
  giftUrl: string;
}

const COVER_LEFT_X = 40;
const COVER_LEFT_WIDTH = 352;
const CARD_X = 16;
const CARD_Y = 16;
const CARD_WIDTH = GIFT_PAGE_WIDTH - 32;
const CARD_HEIGHT = GIFT_PAGE_HEIGHT - 32;

function resolveRecipientFontSize(recipient: string): number {
  if (recipient.length > 26) return 18;
  if (recipient.length > 18) return 21;
  return 25;
}

function resolveCoverDedication(input: Pick<CreateGiftPdfInput, "message" | "locale">): string {
  const trimmedMessage = input.message?.trim();
  if (trimmedMessage) {
    return truncateAtWord(trimmedMessage, 125);
  }
  return input.locale === "en"
    ? "A calm moment crafted exclusively for you in our Málaga studios."
    : "Un momento pensado exclusivamente para ti en nuestros centros de Málaga.";
}

function resolveGiftCodeLabel(input: Pick<CreateGiftPdfInput, "giftId" | "locale">): string {
  if (input.giftId === "preview") {
    return input.locale === "en" ? "DIGITAL PREVIEW" : "AVANCE DIGITAL";
  }
  return input.giftId.toUpperCase();
}

function drawCoverBackdrop(doc: PDFKit.PDFDocument): void {
  doc.rect(0, 0, GIFT_PAGE_WIDTH, GIFT_PAGE_HEIGHT).fill(COLORS.canvasSage);

  doc.save();
  doc.roundedRect(CARD_X, CARD_Y, CARD_WIDTH, CARD_HEIGHT, 16).clip();
  doc.rect(CARD_X, CARD_Y, CARD_WIDTH, CARD_HEIGHT).fill(COLORS.white);

  // Soft botanical right-side tint panel behind QR card
  doc.rect(406, CARD_Y, CARD_WIDTH - 390, CARD_HEIGHT).fill(COLORS.sageTint);

  // Subtle modern organic glows
  doc
    .circle(GIFT_PAGE_WIDTH - 32, 34, 98)
    .fillOpacity(0.55)
    .fill(COLORS.sageWash);
  doc
    .circle(92, GIFT_PAGE_HEIGHT + 18, 96)
    .fillOpacity(0.5)
    .fill(COLORS.sageTint);
  doc.fillOpacity(1);

  // Large soft green apple watermark for brand character
  drawPdfAppleWatermark(doc, { x: 262, y: 142, width: 138, opacity: 0.11 });

  // Clean brand green accent bar on the left edge of the card
  doc.rect(CARD_X, CARD_Y, 6, CARD_HEIGHT).fill(COLORS.brand);
  doc.restore();

  doc
    .roundedRect(CARD_X, CARD_Y, CARD_WIDTH, CARD_HEIGHT, 16)
    .lineWidth(0.9)
    .strokeColor(COLORS.borderSage)
    .stroke();
}

function drawCoverHeader(doc: PDFKit.PDFDocument, fonts: FontSet, locale: "es" | "en"): void {
  drawPdfBrandWordmark(doc, fonts, { x: COVER_LEFT_X, y: 31, tone: "dark" });

  const badgeText = locale === "en" ? "GIFT CARD" : "TARJETA REGALO";
  doc.font(fonts.bold).fontSize(8.5);
  const badgeWidth = doc.widthOfString(badgeText) + 22;
  drawPdfPill(doc, fonts, {
    x: GIFT_PAGE_WIDTH - 36 - badgeWidth,
    y: 33,
    text: badgeText,
    bgColor: COLORS.brandSoft,
    textColor: COLORS.brandDark,
    fontSize: 8.5,
    padX: 11,
    padY: 5,
  });
}

function drawCoverRecipientHero(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
): void {
  const isEn = input.locale === "en";
  const recipient = resolveGiftRecipientName(input);

  doc
    .font(fonts.bold)
    .fontSize(21)
    .fillColor(COLORS.brandDark)
    .text(isEn ? "Something special awaits you" : "Algo especial te espera", COVER_LEFT_X, 74, {
      width: COVER_LEFT_WIDTH,
    });

  doc.roundedRect(COVER_LEFT_X, 103, 42, 2.5, 1.25).fill(COLORS.brand);

  doc
    .font(fonts.cond)
    .fontSize(10.5)
    .fillColor(COLORS.muted)
    .text(isEn ? "FOR" : "PARA", COVER_LEFT_X, 114, {
      width: COVER_LEFT_WIDTH,
      characterSpacing: 1.1,
    });

  const nameSize = resolveRecipientFontSize(recipient);
  doc.font(fonts.bold).fontSize(nameSize).fillColor(COLORS.ink).text(recipient, COVER_LEFT_X, 128, {
    width: COVER_LEFT_WIDTH,
    height: 36,
    ellipsis: true,
  });

  const dedication = resolveCoverDedication(input);
  const dedicationBarHeight = dedication.length > 58 ? 28 : 15;
  doc.roundedRect(COVER_LEFT_X, 168, 2.5, dedicationBarHeight, 1.25).fill(COLORS.brand);
  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#474d44")
    .text(dedication, COVER_LEFT_X + 12, 169, {
      width: COVER_LEFT_WIDTH - 16,
      height: 32,
      lineGap: 2,
    });
}

function drawCoverSummaryAndCta(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  giftUrl: string,
): void {
  const isEn = input.locale === "en";
  const summary = buildGiftSummaryLine(input.items, input.credit, input.locale);

  drawPdfPill(doc, fonts, {
    x: COVER_LEFT_X,
    y: 210,
    text: truncateAtWord(summary, 52),
    bgColor: COLORS.sageTint,
    textColor: COLORS.brandDark,
    fontSize: 9,
    padX: 11,
    padY: 5,
  });

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(
      isEn
        ? "Valid for 1 year · Salitre · Buenaventura · Puertanueva"
        : "Válida 1 año · Salitre · Buenaventura · Puertanueva",
      COVER_LEFT_X,
      239,
      { width: COVER_LEFT_WIDTH },
    );

  const ctaLabel = isEn ? "OPEN YOUR GIFT CARD" : "DESCUBRE TU REGALO Y RESERVA";
  const ctaFontSize = 9;
  const ctaPadX = 14;
  const ctaPadY = 7;
  const ctaY = 268;
  doc.font(fonts.bold).fontSize(ctaFontSize);
  const textWidth = doc.widthOfString(ctaLabel);
  const ctaWidth = textWidth + ctaPadX * 2 + 14;
  const ctaHeight = ctaFontSize + ctaPadY * 2;

  doc.roundedRect(COVER_LEFT_X, ctaY, ctaWidth, ctaHeight, ctaHeight / 2).fill(COLORS.brand);
  doc
    .fillColor(COLORS.white)
    .text(ctaLabel, COVER_LEFT_X + ctaPadX, ctaY + ctaPadY + 0.5, { lineBreak: false });
  drawPdfRightArrow(doc, {
    x: COVER_LEFT_X + ctaPadX + textWidth + 6,
    y: ctaY + ctaHeight / 2 + 0.5,
    size: 7.5,
    color: COLORS.white,
  });
  doc.link(COVER_LEFT_X, ctaY, ctaWidth, ctaHeight, giftUrl);
}

function drawCoverQrPanel(params: DrawCoverPageParams): void {
  const { doc, fonts, input, qrBuffer, giftUrl } = params;
  const isEn = input.locale === "en";
  const qrBoxX = 426;
  const qrBoxY = 74;
  const qrBoxW = 178;
  const qrBoxH = 224;

  doc
    .roundedRect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 16)
    .lineWidth(0.9)
    .fillAndStroke(COLORS.white, COLORS.borderSage);

  doc.image(qrBuffer, qrBoxX + 23, qrBoxY + 16, { width: 132, height: 132 });

  doc
    .font(fonts.bold)
    .fontSize(8.5)
    .fillColor(COLORS.ink)
    .text(isEn ? "SCAN TO REDEEM" : "ESCANEA PARA CANJEAR", qrBoxX + 10, qrBoxY + 158, {
      width: qrBoxW - 20,
      align: "center",
    });

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(resolveGiftCodeLabel(input), qrBoxX + 10, qrBoxY + 176, {
      width: qrBoxW - 20,
      align: "center",
    });

  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(COLORS.brandDark)
    .text("www.inandoutbelleza.es", qrBoxX + 10, qrBoxY + 195, {
      width: qrBoxW - 20,
      align: "center",
      link: giftUrl,
    });
}

export function drawCoverPage(params: DrawCoverPageParams): void {
  const { doc, fonts, input, giftUrl } = params;
  drawCoverBackdrop(doc);
  drawCoverHeader(doc, fonts, input.locale);
  drawCoverRecipientHero(doc, fonts, input);
  drawCoverSummaryAndCta(doc, fonts, input, giftUrl);
  drawCoverQrPanel(params);
}
