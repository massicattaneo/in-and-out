import {
  drawPdfPill,
  formatPdfEuro,
  PDF_COLORS as COLORS,
  type PdfFontSet as FontSet,
} from "../pdfTheme.js";
import {
  drawSidebarRecipient,
  drawSplitCardFrame,
  resolveGiftRecipientName,
  type CreateGiftPdfInput,
} from "./giftCardLayout.js";

function drawCreditSidebar(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
): void {
  const isEn = input.locale === "en";

  drawPdfPill(doc, fonts, {
    x: 34,
    y: 120,
    text: isEn ? "GIFT CREDIT" : "CHEQUE REGALO",
    bgColor: COLORS.brandSoft,
    textColor: COLORS.brandDark,
    fontSize: 8,
    padX: 10,
    padY: 4.5,
  });

  drawSidebarRecipient(doc, fonts, {
    label: isEn ? "Recipient" : "Destinatario",
    recipient: resolveGiftRecipientName(input),
    labelFontSize: 9,
    nameFontSize: 13,
  });
}

function drawCreditDetails(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
): void {
  const isEn = input.locale === "en";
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

export function drawCreditPage(
  doc: PDFKit.PDFDocument,
  fonts: FontSet,
  input: CreateGiftPdfInput,
): void {
  drawSplitCardFrame(doc, fonts);
  drawCreditSidebar(doc, fonts, input);
  drawCreditDetails(doc, fonts, input);
}
