import { PDF_COLORS, type PdfFontSet } from "../pdfTheme.js";

export type OrderPdfLineCategory = "treatment" | "bonus" | "beautyParty" | "product";

export interface OrderPdfLineItem {
  id: string;
  title: string;
  category: OrderPdfLineCategory;
  quantity: number;
  used?: boolean;
}

export interface OrderPdfGiftItem {
  id: string;
  name: string;
  amountEur: number;
  creditEur: number;
  treatmentsCount: number;
}

export interface OrderPdfShippingAddress {
  name?: string;
  address?: string;
  city?: string;
  cap?: string;
  tel?: string;
}

export interface OrderPdfCenterInfo {
  label: string;
  address: string;
  phone: string;
}

export interface CreateOrderPdfInput {
  orderId: string;
  email: string;
  totalEur: number;
  payed: boolean;
  timestamp: number;
  locale: "es" | "en";
  siteOrigin: string;
  items: readonly OrderPdfLineItem[];
  gifts: readonly OrderPdfGiftItem[];
  sendTo?: OrderPdfShippingAddress;
  centers?: readonly OrderPdfCenterInfo[];
}

export interface OrderReceiptContext {
  doc: PDFKit.PDFDocument;
  fonts: PdfFontSet;
  input: CreateOrderPdfInput;
  centers: readonly OrderPdfCenterInfo[];
  shortId: string;
  cursorY: number;
}

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
export const PAGE_MARGIN = 32;
export const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
export const HERO_HEIGHT = 202;
export const FOOTER_HEIGHT = 86;
export const MAX_BODY_Y = A4_HEIGHT - FOOTER_HEIGHT - 16;

export const DEFAULT_CENTERS: readonly OrderPdfCenterInfo[] = [
  { label: "Salitre", address: "C. Salitre, 11", phone: "951 131 460" },
  { label: "Buenaventura", address: "C. Pta. Buenaventura, 4", phone: "951 387 919" },
  { label: "Puerta Nueva", address: "C. Puerta Nueva, 10", phone: "951 742 350" },
];

const CATEGORY_LABELS_EN: Record<OrderPdfLineCategory, string> = {
  treatment: "TREATMENT",
  bonus: "PACK",
  beautyParty: "BEAUTY PARTY",
  product: "PRODUCT",
};

const CATEGORY_LABELS_ES: Record<OrderPdfLineCategory, string> = {
  treatment: "TRATAMIENTO",
  bonus: "BONO",
  beautyParty: "BEAUTY PARTY",
  product: "PRODUCTO",
};

export function formatOrderDate(timestamp: number, locale: "es" | "en"): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      timeZone: "Europe/Madrid",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString().slice(0, 10);
  }
}

export function getCategoryBadgeLabel(category: OrderPdfLineCategory, locale: "es" | "en"): string {
  return locale === "en" ? CATEGORY_LABELS_EN[category] : CATEGORY_LABELS_ES[category];
}

export function drawCanvasBackground(doc: PDFKit.PDFDocument): void {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.white);
}

export function drawFooter(ctx: OrderReceiptContext): void {
  const { doc, fonts, input, centers } = ctx;
  const isEn = input.locale === "en";
  const footerY = A4_HEIGHT - FOOTER_HEIGHT;

  doc.rect(PAGE_MARGIN, footerY, CONTENT_WIDTH, 0.75).fill(PDF_COLORS.borderLight);

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandDark)
    .text(
      isEn
        ? "* 1 hour FREE parking at Málaga studios on orders from 30 €"
        : "* 1 hora de parking GRATIS en nuestros centros desde 30 € de compra",
      PAGE_MARGIN,
      footerY + 10,
      { width: CONTENT_WIDTH },
    );

  const visibleCenters = centers.slice(0, 3);
  const colW = CONTENT_WIDTH / Math.max(1, visibleCenters.length);
  visibleCenters.forEach((center, index) => {
    const cx = PAGE_MARGIN + index * colW;
    doc
      .font(fonts.bold)
      .fontSize(7.5)
      .fillColor(PDF_COLORS.ink)
      .text(center.label.toUpperCase(), cx, footerY + 26, { width: colW - 8 });
    doc
      .font(fonts.regular)
      .fontSize(7)
      .fillColor(PDF_COLORS.muted)
      .text(`${center.address} · Tel: ${center.phone}`, cx, footerY + 37, { width: colW - 8 });
  });

  doc
    .font(fonts.regular)
    .fontSize(6.8)
    .fillColor("#8c8c8c")
    .text(
      "HIDIME BELLEZA S.L · CIF B93140986 · Málaga · www.inandoutbelleza.es",
      PAGE_MARGIN,
      footerY + 59,
      { width: CONTENT_WIDTH },
    );
}

export function startContinuationPage(ctx: OrderReceiptContext): number {
  const { doc, fonts, shortId } = ctx;
  doc.addPage();
  drawCanvasBackground(doc);

  doc.rect(0, 0, A4_WIDTH, 46).fill(PDF_COLORS.canvasSage);
  doc.rect(0, 0, 5, 46).fill(PDF_COLORS.brand);
  doc.rect(0, 45, A4_WIDTH, 1).fill(PDF_COLORS.borderSage);
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(`In&Out Belleza · #${shortId}`, PAGE_MARGIN, 17);

  drawFooter(ctx);
  return 68;
}

export function ensureReceiptSpace(ctx: OrderReceiptContext, needed: number): void {
  if (ctx.cursorY + needed > MAX_BODY_Y) {
    ctx.cursorY = startContinuationPage(ctx);
  }
}
