import { canonicalizePublicWebOrigin } from "@in-and-out/domain";
import PdfDocument from "pdfkit";
import QRCode from "qrcode";
import { drawCoverPage } from "./giftCard/coverPage.js";
import { drawCreditPage } from "./giftCard/creditPage.js";
import {
  GIFT_PAGE_HEIGHT,
  GIFT_PAGE_WIDTH,
  type CreateGiftPdfInput,
} from "./giftCard/giftCardLayout.js";
import { drawTreatmentPage } from "./giftCard/treatmentPage.js";
import { PDF_COLORS as COLORS, registerPdfFonts } from "./pdfTheme.js";

export type { CreateGiftPdfInput } from "./giftCard/giftCardLayout.js";

function buildGiftCardUrl(
  input: Pick<CreateGiftPdfInput, "siteOrigin" | "locale" | "giftId">,
): string {
  const normalizedOrigin = canonicalizePublicWebOrigin(input.siteOrigin);
  const cardPath =
    input.locale === "en"
      ? `/en/my-gift-card/${encodeURIComponent(input.giftId)}`
      : `/es/mi-tarjeta-regalo/${encodeURIComponent(input.giftId)}`;
  return `${normalizedOrigin}${cardPath}`;
}

/** Generates a refreshed multi-page luxury PDF buffer for an In&Out gift card. */
export async function createGiftPdfBuffer(input: CreateGiftPdfInput): Promise<Buffer> {
  const giftUrl = buildGiftCardUrl(input);

  const qrBuffer = await QRCode.toBuffer(giftUrl, {
    margin: 1,
    width: 268,
    color: {
      dark: COLORS.ink,
      light: COLORS.white,
    },
  });

  const doc = new PdfDocument({
    size: [GIFT_PAGE_WIDTH, GIFT_PAGE_HEIGHT],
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

  drawCoverPage({ doc, fonts, input, qrBuffer, giftUrl });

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
