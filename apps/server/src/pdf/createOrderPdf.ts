import { stripTrailingSlashes } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import QRCode from "qrcode";
import {
  drawPdfBrandWordmark,
  drawPdfPill,
  formatPdfEuro,
  PDF_COLORS,
  registerPdfFonts,
  truncatePdfTextAtWord,
  type PdfFontSet,
} from "./pdfTheme.js";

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

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 32;
const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
const HERO_HEIGHT = 202;
const FOOTER_HEIGHT = 86;

const DEFAULT_CENTERS: readonly OrderPdfCenterInfo[] = [
  { label: "Salitre", address: "C. Salitre, 11", phone: "951 131 460" },
  { label: "Buenaventura", address: "C. Pta. Buenaventura, 4", phone: "951 387 919" },
  { label: "Puerta Nueva", address: "C. Puerta Nueva, 10", phone: "951 742 350" },
];

function formatOrderDate(timestamp: number, locale: "es" | "en"): string {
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

function getCategoryBadgeLabel(category: OrderPdfLineCategory, locale: "es" | "en"): string {
  if (locale === "en") {
    switch (category) {
      case "treatment":
        return "TREATMENT";
      case "bonus":
        return "PACK";
      case "beautyParty":
        return "BEAUTY PARTY";
      case "product":
        return "PRODUCT";
    }
  }
  switch (category) {
    case "treatment":
      return "TRATAMIENTO";
    case "bonus":
      return "BONO";
    case "beautyParty":
      return "BEAUTY PARTY";
    case "product":
      return "PRODUCTO";
  }
}

function drawCanvasBackground(doc: PDFKit.PDFDocument) {
  doc.rect(0, 0, A4_WIDTH, A4_HEIGHT).fill(PDF_COLORS.canvas);
}

function drawOrderHero(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateOrderPdfInput,
  qrBuffer: Buffer,
) {
  const isEn = input.locale === "en";
  const shortId = input.orderId.slice(-8).toUpperCase();
  const cleanOrigin = stripTrailingSlashes(input.siteOrigin);

  doc.rect(0, 0, A4_WIDTH, HERO_HEIGHT).fill(PDF_COLORS.ink);

  // Ambient emerald & blush accents matching the digital site aesthetic
  doc.save();
  doc
    .circle(A4_WIDTH - 40, 28, 96)
    .fillOpacity(0.14)
    .fill(PDF_COLORS.brand);
  doc
    .circle(150, HERO_HEIGHT + 12, 85)
    .fillOpacity(0.08)
    .fill(PDF_COLORS.blush);
  doc.restore();

  doc.rect(0, 0, 5, HERO_HEIGHT).fill(PDF_COLORS.brand);

  drawPdfBrandWordmark(doc, fonts, { x: PAGE_MARGIN, y: 24, tone: "light" });

  // Order status + reference left column
  const statusBadge = input.payed
    ? isEn
      ? "CONFIRMED RECEIPT"
      : "RECIBO CONFIRMADO"
    : isEn
      ? "PENDING PAYMENT"
      : "PAGO PENDIENTE";

  const pillW = drawPdfPill(doc, fonts, {
    x: PAGE_MARGIN,
    y: 70,
    text: statusBadge,
    bgColor: input.payed ? PDF_COLORS.lime : "#fde68a",
    textColor: PDF_COLORS.ink,
    fontSize: 8,
    padX: 10,
    padY: 4,
  });

  doc
    .font(fonts.bold)
    .fontSize(8)
    .fillColor(PDF_COLORS.brandSoft)
    .text(`#${shortId}`, PAGE_MARGIN + pillW + 10, 74, { lineBreak: false });

  doc
    .font(fonts.bold)
    .fontSize(26)
    .fillColor(PDF_COLORS.white)
    .text(isEn ? `Order #${shortId}` : `Pedido #${shortId}`, PAGE_MARGIN, 96, {
      width: 340,
    });

  doc
    .font(fonts.regular)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(
      `${formatOrderDate(input.timestamp, input.locale)}  ·  ${formatPdfEuro(input.totalEur)}`,
      PAGE_MARGIN,
      130,
      { width: 340 },
    );

  if (input.email) {
    doc
      .font(fonts.regular)
      .fontSize(8.5)
      .fillColor("#a3a3a3")
      .text(truncatePdfTextAtWord(input.email, 48), PAGE_MARGIN, 147, { width: 340 });
  }

  doc
    .font(fonts.regular)
    .fontSize(8)
    .fillColor(PDF_COLORS.brand)
    .text(isEn ? "Open your portal →" : "Gestionar en Mi Cuenta →", PAGE_MARGIN, 170, {
      width: 240,
      link: `${cleanOrigin}${isEn ? "/en/account" : "/es/mi-cuenta"}`,
      underline: true,
    });

  // Right QR Pass Card inside header hero
  const qrCardW = 148;
  const qrCardH = 160;
  const qrCardX = A4_WIDTH - PAGE_MARGIN - qrCardW;
  const qrCardY = 22;

  doc.roundedRect(qrCardX, qrCardY, qrCardW, qrCardH, 14).fill(PDF_COLORS.white);
  doc.image(qrBuffer, qrCardX + 19, qrCardY + 12, { width: 110, height: 110 });

  doc
    .font(fonts.bold)
    .fontSize(7.5)
    .fillColor(PDF_COLORS.ink)
    .text(isEn ? "STUDIO CHECK-IN QR" : "QR DE PEDIDO EN CENTRO", qrCardX + 8, qrCardY + 126, {
      width: qrCardW - 16,
      align: "center",
    });

  doc
    .font(fonts.regular)
    .fontSize(7)
    .fillColor(PDF_COLORS.muted)
    .text(`#${shortId}`, qrCardX + 8, qrCardY + 139, {
      width: qrCardW - 16,
      align: "center",
    });
}

function drawFooter(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateOrderPdfInput,
  centers: readonly OrderPdfCenterInfo[],
) {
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
      "HIDIME BELLEZA S.L · CIF B93140986 · Málaga · inandoutbelleza.es",
      PAGE_MARGIN,
      footerY + 59,
      { width: CONTENT_WIDTH },
    );
}

function startContinuationPage(
  doc: PDFKit.PDFDocument,
  fonts: PdfFontSet,
  input: CreateOrderPdfInput,
  centers: readonly OrderPdfCenterInfo[],
): number {
  doc.addPage();
  drawCanvasBackground(doc);

  const shortId = input.orderId.slice(-8).toUpperCase();
  doc.rect(0, 0, A4_WIDTH, 46).fill(PDF_COLORS.ink);
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(PDF_COLORS.white)
    .text(`In&Out Belleza · #${shortId}`, PAGE_MARGIN, 17);

  drawFooter(doc, fonts, input, centers);
  return 68;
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

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const fonts = registerPdfFonts(doc);

  drawCanvasBackground(doc);
  drawOrderHero(doc, fonts, input, qrBuffer);
  drawFooter(doc, fonts, input, centers);

  let cursorY = HERO_HEIGHT + 22;
  const maxBodyY = A4_HEIGHT - FOOTER_HEIGHT - 16;

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > maxBodyY) {
      cursorY = startContinuationPage(doc, fonts, input, centers);
    }
  };

  const serviceItems = input.items.filter((item) => item.category !== "product");
  const productItems = input.items.filter((item) => item.category === "product");

  // 1. Services & Packs section
  if (serviceItems.length > 0) {
    const headerH = 42;
    const rowH = 34;
    const needed = headerH + serviceItems.length * rowH + 14;
    ensureSpace(Math.min(needed, headerH + rowH * 2));

    const drawServicesSectionHeader = () => {
      drawPdfPill(doc, fonts, {
        x: PAGE_MARGIN,
        y: cursorY,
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
          cursorY + 22,
          { width: CONTENT_WIDTH },
        );
      cursorY += headerH;
    };

    drawServicesSectionHeader();

    for (const item of serviceItems) {
      if (cursorY + rowH > maxBodyY) {
        cursorY = startContinuationPage(doc, fonts, input, centers);
        drawServicesSectionHeader();
      }

      doc
        .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, rowH - 6, 10)
        .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

      const catLabel = getCategoryBadgeLabel(item.category, input.locale);
      const badgeW = drawPdfPill(doc, fonts, {
        x: PAGE_MARGIN + 10,
        y: cursorY + 7,
        text: catLabel,
        bgColor: PDF_COLORS.ink,
        textColor: PDF_COLORS.white,
        fontSize: 6.8,
        padX: 7,
        padY: 3,
      });

      const titleX = PAGE_MARGIN + 18 + badgeW;
      const statusText = item.used
        ? isEn
          ? "REDEEMED"
          : "CANJEADO"
        : isEn
          ? "READY"
          : "DISPONIBLE";

      doc
        .font(fonts.bold)
        .fontSize(10)
        .fillColor(PDF_COLORS.ink)
        .text(`${item.quantity} × ${truncatePdfTextAtWord(item.title, 48)}`, titleX, cursorY + 9, {
          width: CONTENT_WIDTH - badgeW - 96,
          lineBreak: false,
        });

      doc
        .font(fonts.bold)
        .fontSize(7.2)
        .fillColor(item.used ? PDF_COLORS.muted : PDF_COLORS.brandDark)
        .text(statusText, A4_WIDTH - PAGE_MARGIN - 82, cursorY + 10, {
          width: 72,
          align: "right",
          lineBreak: false,
        });

      cursorY += rowH;
    }

    cursorY += 10;
  }

  // 2. Gift Cards section
  if (input.gifts.length > 0) {
    const headerH = 26;
    const rowH = 44;
    ensureSpace(headerH + rowH + 10);

    drawPdfPill(doc, fonts, {
      x: PAGE_MARGIN,
      y: cursorY,
      text: isEn ? "GIFT CARDS" : "TARJETAS REGALO",
      bgColor: PDF_COLORS.lime,
      textColor: PDF_COLORS.ink,
      fontSize: 8,
      padX: 10,
      padY: 4,
    });
    cursorY += headerH;

    const cleanOrigin = stripTrailingSlashes(input.siteOrigin);

    for (const gift of input.gifts) {
      if (cursorY + rowH > maxBodyY) {
        cursorY = startContinuationPage(doc, fonts, input, centers);
      }

      doc
        .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, rowH - 6, 10)
        .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

      const giftUrl = `${cleanOrigin}${isEn ? "/en/my-gift-card/" : "/es/mi-tarjeta-regalo/"}${encodeURIComponent(gift.id)}`;

      doc
        .font(fonts.bold)
        .fontSize(10.5)
        .fillColor(PDF_COLORS.ink)
        .text(
          isEn
            ? `Gift for ${truncatePdfTextAtWord(gift.name, 34)}`
            : `Regalo para ${truncatePdfTextAtWord(gift.name, 34)}`,
          PAGE_MARGIN + 12,
          cursorY + 7,
          { width: 320, lineBreak: false },
        );

      const detailsParts: string[] = [formatPdfEuro(gift.amountEur)];
      if (gift.treatmentsCount > 0) {
        detailsParts.push(
          isEn ? `${gift.treatmentsCount} treatments` : `${gift.treatmentsCount} tratamientos`,
        );
      }
      if (gift.creditEur > 0) {
        detailsParts.push(
          isEn
            ? `${formatPdfEuro(gift.creditEur)} credit`
            : `Cheque ${formatPdfEuro(gift.creditEur)}`,
        );
      }

      doc
        .font(fonts.regular)
        .fontSize(8)
        .fillColor(PDF_COLORS.muted)
        .text(detailsParts.join(" · "), PAGE_MARGIN + 12, cursorY + 21, {
          width: 320,
          lineBreak: false,
        });

      doc
        .font(fonts.bold)
        .fontSize(8.2)
        .fillColor(PDF_COLORS.brandDark)
        .text(
          isEn ? "OPEN GIFT CARD →" : "VER TARJETA →",
          A4_WIDTH - PAGE_MARGIN - 122,
          cursorY + 14,
          {
            width: 110,
            align: "right",
            underline: true,
            link: giftUrl,
          },
        );

      cursorY += rowH;
    }

    cursorY += 10;
  }

  // 3. Products & Shipping section
  if (productItems.length > 0 || (input.sendTo?.address && input.sendTo?.city)) {
    const shippingBoxH = input.sendTo?.address && input.sendTo?.city ? 58 : 0;
    ensureSpace(32 + (productItems.length > 0 ? 34 : 0) + shippingBoxH);

    drawPdfPill(doc, fonts, {
      x: PAGE_MARGIN,
      y: cursorY,
      text: isEn ? "SKINCARE & SHIPPING" : "COSMÉTICA Y ENVÍO",
      bgColor: "#e7e5e4",
      textColor: PDF_COLORS.ink,
      fontSize: 8,
      padX: 10,
      padY: 4,
    });
    cursorY += 26;

    for (const item of productItems) {
      if (cursorY + 34 > maxBodyY) {
        cursorY = startContinuationPage(doc, fonts, input, centers);
      }

      doc
        .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 28, 10)
        .fillAndStroke(PDF_COLORS.white, PDF_COLORS.borderLight);

      doc
        .font(fonts.bold)
        .fontSize(9.5)
        .fillColor(PDF_COLORS.ink)
        .text(
          `${item.quantity} × ${truncatePdfTextAtWord(item.title, 56)}`,
          PAGE_MARGIN + 12,
          cursorY + 9,
          { width: CONTENT_WIDTH - 104, lineBreak: false },
        );

      const shipStatus = item.used
        ? isEn
          ? "DISPATCHED"
          : "ENVIADO"
        : isEn
          ? "PREPARING"
          : "EN PREPARACIÓN";

      doc
        .font(fonts.bold)
        .fontSize(7.2)
        .fillColor(item.used ? PDF_COLORS.brandDark : PDF_COLORS.muted)
        .text(shipStatus, A4_WIDTH - PAGE_MARGIN - 92, cursorY + 10, {
          width: 80,
          align: "right",
          lineBreak: false,
        });

      cursorY += 34;
    }

    if (input.sendTo?.address && input.sendTo?.city) {
      if (cursorY + shippingBoxH > maxBodyY) {
        cursorY = startContinuationPage(doc, fonts, input, centers);
      }

      doc
        .roundedRect(PAGE_MARGIN, cursorY, CONTENT_WIDTH, 52, 10)
        .fillAndStroke("#fafaf9", PDF_COLORS.borderLight);

      doc
        .font(fonts.bold)
        .fontSize(8)
        .fillColor(PDF_COLORS.ink)
        .text(isEn ? "SHIPPING DESTINATION" : "DIRECCIÓN DE ENVÍO", PAGE_MARGIN + 12, cursorY + 8);

      const addrLine = [
        input.sendTo.name,
        input.sendTo.address,
        `${input.sendTo.cap ?? ""} ${input.sendTo.city}`.trim(),
        input.sendTo.tel ? `Tel: ${input.sendTo.tel}` : "",
      ]
        .filter(Boolean)
        .join("  ·  ");

      doc
        .font(fonts.regular)
        .fontSize(8.5)
        .fillColor("#444444")
        .text(truncatePdfTextAtWord(addrLine, 96), PAGE_MARGIN + 12, cursorY + 23, {
          width: CONTENT_WIDTH - 24,
        });

      cursorY += 60;
    }
  }

  // 4. Total Paid Summary Pill Box
  ensureSpace(48);
  doc.roundedRect(PAGE_MARGIN, cursorY + 4, CONTENT_WIDTH, 40, 12).fill(PDF_COLORS.ink);

  doc
    .font(fonts.bold)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.stoneLight)
    .text(isEn ? "TOTAL PAID" : "TOTAL PAGADO", PAGE_MARGIN + 16, cursorY + 18, {
      lineBreak: false,
    });

  doc
    .font(fonts.bold)
    .fontSize(15)
    .fillColor(PDF_COLORS.lime)
    .text(formatPdfEuro(input.totalEur), A4_WIDTH - PAGE_MARGIN - 160, cursorY + 15, {
      width: 144,
      align: "right",
      lineBreak: false,
    });

  doc.end();
  return done;
}
