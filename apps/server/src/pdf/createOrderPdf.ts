import PdfDocument from "pdfkit";
import QRCode from "qrcode";
import { drawOrderHero } from "./orderReceipt/heroBanner.js";
import {
  A4_HEIGHT,
  A4_WIDTH,
  DEFAULT_CENTERS,
  drawCanvasBackground,
  drawFooter,
  HERO_HEIGHT,
  type CreateOrderPdfInput,
  type OrderReceiptContext,
} from "./orderReceipt/receiptLayout.js";
import {
  drawGiftCardsSection,
  drawProductsAndShippingSection,
  drawServicesSection,
  drawTotalPaidSummary,
} from "./orderReceipt/receiptSections.js";
import { PDF_COLORS, registerPdfFonts } from "./pdfTheme.js";

export type {
  CreateOrderPdfInput,
  OrderPdfCenterInfo,
  OrderPdfGiftItem,
  OrderPdfLineCategory,
  OrderPdfLineItem,
  OrderPdfShippingAddress,
} from "./orderReceipt/receiptLayout.js";

function collectPdfDocumentBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

/** Generates a refreshed editorial A4 PDF order receipt with embedded QR code pass. */
export async function createOrderPdfBuffer(input: CreateOrderPdfInput): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(input.orderId, {
    margin: 1,
    width: 240,
    color: {
      dark: PDF_COLORS.ink,
      light: PDF_COLORS.white,
    },
  });

  const isEn = input.locale === "en";
  const shortId = input.orderId.slice(-8).toUpperCase();
  const centers = input.centers && input.centers.length > 0 ? input.centers : DEFAULT_CENTERS;

  const doc = new PdfDocument({
    size: [A4_WIDTH, A4_HEIGHT],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title: isEn ? `In&Out Order Receipt #${shortId}` : `Recibo de Pedido In&Out #${shortId}`,
      Author: "In&Out Centro Belleza Málaga",
    },
  });

  const done = collectPdfDocumentBuffer(doc);
  const ctx: OrderReceiptContext = {
    doc,
    fonts: registerPdfFonts(doc),
    input,
    centers,
    shortId,
    cursorY: HERO_HEIGHT + 22,
  };

  drawCanvasBackground(doc);
  drawOrderHero(ctx, qrBuffer);
  drawFooter(ctx);

  const serviceItems = input.items.filter((item) => item.category !== "product");
  const productItems = input.items.filter((item) => item.category === "product");

  drawServicesSection(ctx, serviceItems);
  drawGiftCardsSection(ctx);
  drawProductsAndShippingSection(ctx, productItems);
  drawTotalPaidSummary(ctx);

  doc.end();
  return done;
}
