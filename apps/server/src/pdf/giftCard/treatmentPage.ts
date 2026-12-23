import type { GiftPdfTreatmentItem } from "../../repositories/gifts.js";
import {
  drawPdfPill,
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

  const ctaText = locale === "en" ? "BOOK THIS TREATMENT →" : "RESERVAR ESTE TRATAMIENTO →";
  const pillWidth = drawPdfPill(doc, fonts, {
    x: TREATMENT_CONTENT_X,
    y: 222,
    text: ctaText,
    bgColor: COLORS.brand,
    textColor: COLORS.white,
    fontSize: 9,
    padX: 14,
    padY: 7,
  });
  doc.link(TREATMENT_CONTENT_X, 222, pillWidth, 24, bookingUrl);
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
