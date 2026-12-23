import type { GiftPdfTreatmentItem } from "../../repositories/gifts.js";
import {
  drawPdfAppleWatermark,
  drawPdfBrandWordmark,
  formatPdfEuro,
  PDF_COLORS as COLORS,
  type PdfFontSet as FontSet,
} from "../pdfTheme.js";

export interface CreateGiftPdfInput {
  giftId: string;
  name: string;
  credit: number;
  items: readonly GiftPdfTreatmentItem[];
  locale: "es" | "en";
  siteOrigin: string;
  message?: string;
}

export interface SidebarRecipientOptions {
  label: string;
  recipient: string;
  labelFontSize: number;
  nameFontSize: number;
}

export const GIFT_PAGE_WIDTH = 640;
export const GIFT_PAGE_HEIGHT = 340;

export function resolveGiftRecipientName(
  input: Pick<CreateGiftPdfInput, "name" | "locale">,
): string {
  const isEn = input.locale === "en";
  return input.name.trim() || (isEn ? "Someone Special" : "Alguien Especial");
}

function formatSessionCount(totalSessions: number, locale: "es" | "en"): string {
  if (locale === "en") {
    return `${totalSessions} ${totalSessions === 1 ? "treatment" : "treatments"}`;
  }
  return `${totalSessions} ${totalSessions === 1 ? "tratamiento" : "tratamientos"}`;
}

export function buildGiftSummaryLine(
  items: readonly GiftPdfTreatmentItem[],
  credit: number,
  locale: "es" | "en",
): string {
  const totalSessions = items.reduce((sum, item) => sum + item.quantity, 0);
  const parts: string[] = [];

  if (totalSessions > 0) {
    parts.push(formatSessionCount(totalSessions, locale));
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

/** Draws the light botanical canvas, rounded card shell, soft sage sidebar, and brand wordmark. */
export function drawSplitCardFrame(doc: PDFKit.PDFDocument, fonts: FontSet): void {
  doc.rect(0, 0, GIFT_PAGE_WIDTH, GIFT_PAGE_HEIGHT).fill(COLORS.canvasSage);

  doc.save();
  doc.roundedRect(16, 16, GIFT_PAGE_WIDTH - 32, GIFT_PAGE_HEIGHT - 32, 16).clip();
  doc.rect(16, 16, GIFT_PAGE_WIDTH - 32, GIFT_PAGE_HEIGHT - 32).fill(COLORS.white);
  doc.rect(16, 16, 194, GIFT_PAGE_HEIGHT - 32).fill(COLORS.sageTint);
  drawPdfAppleWatermark(doc, { x: 108, y: 174, width: 112, opacity: 0.1 });
  doc.rect(16, 16, 6, GIFT_PAGE_HEIGHT - 32).fill(COLORS.brand);
  doc.rect(209.25, 16, 0.75, GIFT_PAGE_HEIGHT - 32).fill(COLORS.borderSage);
  doc.restore();

  doc
    .roundedRect(16, 16, GIFT_PAGE_WIDTH - 32, GIFT_PAGE_HEIGHT - 32, 16)
    .lineWidth(0.9)
    .strokeColor(COLORS.borderSage)
    .stroke();

  drawPdfBrandWordmark(doc, fonts, { x: 34, y: 34, tone: "dark" });
}

export function drawSidebarRecipient(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  options: SidebarRecipientOptions,
): void {
  doc
    .font(fonts.regular)
    .fontSize(options.labelFontSize)
    .fillColor(COLORS.muted)
    .text(options.label, 34, 240, { width: 158 });

  doc
    .font(fonts.bold)
    .fontSize(options.nameFontSize)
    .fillColor(COLORS.ink)
    .text(options.recipient, 34, 255, { width: 158, height: 36, ellipsis: true });
}
