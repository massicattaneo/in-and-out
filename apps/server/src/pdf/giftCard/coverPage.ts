import {
  drawPdfBrandWordmark,
  drawPdfPill,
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

const COVER_LEFT_X = 38;
const COVER_LEFT_WIDTH = 360;

function resolveRecipientFontSize(recipient: string): number {
  if (recipient.length > 26) return 20;
  if (recipient.length > 18) return 24;
  return 30;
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
  doc.rect(0, 0, GIFT_PAGE_WIDTH, GIFT_PAGE_HEIGHT).fill(COLORS.ink);

  doc.save();
  doc
    .circle(GIFT_PAGE_WIDTH - 45, 35, 110)
    .fillOpacity(0.14)
    .fill(COLORS.brand);
  doc
    .circle(130, GIFT_PAGE_HEIGHT + 15, 95)
    .fillOpacity(0.08)
    .fill(COLORS.blush);
  doc.restore();

  doc.rect(0, 0, 6, GIFT_PAGE_HEIGHT).fill(COLORS.brand);
  doc
    .roundedRect(18, 16, GIFT_PAGE_WIDTH - 36, GIFT_PAGE_HEIGHT - 32, 14)
    .lineWidth(0.75)
    .strokeColor(COLORS.borderDark)
    .stroke();
}

function drawCoverHeader(doc: PDFKit.PDFDocument, fonts: FontSet, locale: "es" | "en"): void {
  drawPdfBrandWordmark(doc, fonts, { x: COVER_LEFT_X, y: 32, tone: "light" });

  const badgeText = locale === "en" ? "GIFT CARD" : "TARJETA REGALO";
  doc.font(fonts.bold).fontSize(8.5);
  const badgeWidth = doc.widthOfString(badgeText) + 22;
  drawPdfPill(doc, fonts, {
    x: GIFT_PAGE_WIDTH - 38 - badgeWidth,
    y: 34,
    text: badgeText,
    bgColor: COLORS.lime,
    textColor: COLORS.ink,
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
    .fontSize(8.5)
    .fillColor(COLORS.brand)
    .text(isEn ? "BEAUTY GIFT EXPERIENCE" : "REGALA BELLEZA EN MÁLAGA", COVER_LEFT_X, 86, {
      width: COVER_LEFT_WIDTH,
      characterSpacing: 1.2,
    });

  doc
    .font(fonts.cond)
    .fontSize(12)
    .fillColor("#a3a3a3")
    .text(isEn ? "FOR" : "PARA", COVER_LEFT_X, 108, { width: COVER_LEFT_WIDTH });

  const nameSize = resolveRecipientFontSize(recipient);
  doc
    .font(fonts.bold)
    .fontSize(nameSize)
    .fillColor(COLORS.white)
    .text(recipient, COVER_LEFT_X, 126, {
      width: COVER_LEFT_WIDTH,
      height: 44,
      ellipsis: true,
    });

  const dedication = resolveCoverDedication(input);
  doc.rect(COVER_LEFT_X, 178, 2.5, 28).fill(COLORS.brand);
  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor(COLORS.stoneLight)
    .text(dedication, COVER_LEFT_X + 12, 179, {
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

  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.brandSoft)
    .text(buildGiftSummaryLine(input.items, input.credit, input.locale), COVER_LEFT_X, 224, {
      width: COVER_LEFT_WIDTH,
    });

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor("#8c8c8c")
    .text(
      isEn
        ? "Valid for 1 year · Salitre · Buenaventura · Puertanueva"
        : "Válida 1 año · Salitre · Buenaventura · Puertanueva",
      COVER_LEFT_X,
      241,
      { width: COVER_LEFT_WIDTH },
    );

  const ctaLabel = isEn ? "OPEN YOUR GIFT CARD →" : "DESCUBRE TU REGALO Y RESERVA →";
  doc.font(fonts.bold).fontSize(10.5).fillColor(COLORS.lime).text(ctaLabel, COVER_LEFT_X, 282, {
    width: COVER_LEFT_WIDTH,
    underline: true,
    link: giftUrl,
  });
}

function drawCoverQrPanel(params: DrawCoverPageParams): void {
  const { doc, fonts, input, qrBuffer, giftUrl } = params;
  const isEn = input.locale === "en";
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

  doc
    .font(fonts.regular)
    .fontSize(7.5)
    .fillColor(COLORS.muted)
    .text(resolveGiftCodeLabel(input), qrBoxX + 10, qrBoxY + 175, {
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

export function drawCoverPage(params: DrawCoverPageParams): void {
  const { doc, fonts, input, giftUrl } = params;
  drawCoverBackdrop(doc);
  drawCoverHeader(doc, fonts, input.locale);
  drawCoverRecipientHero(doc, fonts, input);
  drawCoverSummaryAndCta(doc, fonts, input, giftUrl);
  drawCoverQrPanel(params);
}
