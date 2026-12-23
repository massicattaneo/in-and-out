import type { GiftPdfTreatmentItem } from "../../repositories/gifts.js";
import {
  drawPdfPill,
  drawPdfRightArrow,
  PDF_COLORS as COLORS,
  truncatePdfTextAtWord as truncateAtWord,
  type PdfFontSet as FontSet,
} from "../pdfTheme.js";
import {
  drawSidebarRecipient,
  drawSplitCardFrame,
  resolveGiftRecipientName,
  type CreateGiftPdfInput,
} from "./giftCardLayout.js";

const TREATMENT_CONTENT_X = 236;
const TREATMENT_CONTENT_WIDTH = 366;

function formatTreatmentSessionsLabel(quantity: number, locale: "es" | "en"): string {
  if (locale === "en") {
    return `${quantity} ${quantity === 1 ? "SESSION" : "SESSIONS"}`;
  }
  return `${quantity} ${quantity === 1 ? "SESIÓN" : "SESIONES"}`;
}

function resolveTreatmentTitleFontSize(title: string): number {
  if (title.length > 36) return 17;
  if (title.length > 24) return 20;
  return 23;
}

function resolveTreatmentDescription(description: string, locale: "es" | "en"): string {
  if (description.length > 0) {
    return truncateAtWord(description, 220);
  }
  return locale === "en"
    ? "Personalized beauty ritual performed by our specialists at In&Out Belleza Málaga."
    : "Ritual de belleza personalizado realizado por nuestras especialistas en In&Out Belleza Málaga.";
}

function drawTreatmentSidebar(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  item: GiftPdfTreatmentItem,
): void {
  const isEn = input.locale === "en";

  drawPdfPill(doc, fonts, {
    x: 34,
    y: 118,
    text: formatTreatmentSessionsLabel(item.quantity, input.locale),
    bgColor: COLORS.brandSoft,
    textColor: COLORS.brandDark,
    fontSize: 8.5,
    padX: 11,
    padY: 5,
  });

  if (item.averageDuration > 0) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#474d44")
      .text(
        isEn
          ? `Approx. ${item.averageDuration} min / session`
          : `Duración aprox. ${item.averageDuration} min`,
        34,
        154,
        { width: 158 },
      );
  }

  drawSidebarRecipient(doc, fonts, {
    label: isEn ? "For" : "Para",
    recipient: resolveGiftRecipientName(input),
    labelFontSize: 8.5,
    nameFontSize: 12.5,
  });
}

function drawTreatmentBookingCta(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  bookingUrl: string | undefined,
  locale: "es" | "en",
): void {
  if (!bookingUrl) {
    return;
  }

  const ctaText = locale === "en" ? "BOOK THIS TREATMENT" : "RESERVAR ESTE TRATAMIENTO";
  const fontSize = 9;
  const padX = 14;
  const padY = 7;
  const ctaY = 222;
  doc.font(fonts.bold).fontSize(fontSize);
  const textWidth = doc.widthOfString(ctaText);
  const pillWidth = textWidth + padX * 2 + 14;
  const pillHeight = fontSize + padY * 2;

  doc
    .roundedRect(TREATMENT_CONTENT_X, ctaY, pillWidth, pillHeight, pillHeight / 2)
    .fill(COLORS.brand);
  doc
    .fillColor(COLORS.white)
    .text(ctaText, TREATMENT_CONTENT_X + padX, ctaY + padY + 0.5, { lineBreak: false });
  drawPdfRightArrow(doc, {
    x: TREATMENT_CONTENT_X + padX + textWidth + 6,
    y: ctaY + pillHeight / 2 + 0.5,
    size: 7.5,
    color: COLORS.white,
  });
  doc.link(TREATMENT_CONTENT_X, ctaY, pillWidth, pillHeight, bookingUrl);
}

function drawTreatmentDetails(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  item: GiftPdfTreatmentItem,
): void {
  drawPdfPill(doc, fonts, {
    x: TREATMENT_CONTENT_X,
    y: 36,
    text: item.type.toUpperCase(),
    bgColor: COLORS.brandSoft,
    textColor: COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  const titleSize = resolveTreatmentTitleFontSize(item.title);
  doc
    .font(fonts.bold)
    .fontSize(titleSize)
    .fillColor(COLORS.ink)
    .text(item.title, TREATMENT_CONTENT_X, 72, {
      width: TREATMENT_CONTENT_WIDTH,
      height: 58,
      ellipsis: true,
    });

  const descriptionText = resolveTreatmentDescription(item.description, input.locale);
  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor("#525252")
    .text(descriptionText, TREATMENT_CONTENT_X, 134, {
      width: TREATMENT_CONTENT_WIDTH,
      height: 76,
      lineGap: 2.5,
    });

  drawTreatmentBookingCta(doc, fonts, item.bookingUrl, input.locale);

  doc.rect(TREATMENT_CONTENT_X, 268, TREATMENT_CONTENT_WIDTH, 0.75).fill(COLORS.borderLight);
  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(
      "Salitre (951 131 460) · Buenaventura (951 387 919) · Puertanueva — Málaga",
      TREATMENT_CONTENT_X,
      280,
      { width: TREATMENT_CONTENT_WIDTH },
    );
}

export function drawTreatmentPage(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
  item: GiftPdfTreatmentItem,
): void {
  drawSplitCardFrame(doc, fonts);
  drawTreatmentSidebar(doc, fonts, input, item);
  drawTreatmentDetails(doc, fonts, input, item);
}
