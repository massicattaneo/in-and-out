import PdfDocument from "pdfkit";
import {
  A4_HEIGHT,
  A4_WIDTH,
  BILL_IVA_RATE,
  COMPANY_FISCAL_IDENTITY,
  drawBillFooter,
  drawBillHeader,
  drawCanvasBackground,
  HEADER_HEIGHT,
  splitVatAmount,
  type BillPdfLineItem,
  type CreateBillPdfInput,
} from "./billPdf/billLayout.js";
import {
  drawBillLineItemsTable,
  drawBillTotalsSummaryBox,
  drawClientFiscalBox,
} from "./billPdf/billSections.js";
import { registerPdfFonts } from "./pdfTheme.js";

export { BILL_IVA_RATE, splitVatAmount, type BillPdfLineItem, type CreateBillPdfInput };

function collectPdfDocumentBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

/** Generates an A4 fiscal invoice PDF for a client's billable day. */
export async function createBillPdfBuffer(input: CreateBillPdfInput): Promise<Buffer> {
  const doc = new PdfDocument({
    size: [A4_WIDTH, A4_HEIGHT],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title: `Factura ${input.billNumber} - In&Out Belleza`,
      Author: COMPANY_FISCAL_IDENTITY.name,
    },
  });

  const done = collectPdfDocumentBuffer(doc);
  const fonts = registerPdfFonts(doc);

  drawCanvasBackground(doc);
  drawBillHeader(doc, fonts, input);
  drawBillFooter(doc, fonts);

  const tableStartY = drawClientFiscalBox(doc, fonts, input.billInfo, HEADER_HEIGHT + 22);
  const { cursorY, grandSplit } = drawBillLineItemsTable({
    doc,
    fonts,
    input,
    startY: tableStartY,
  });

  drawBillTotalsSummaryBox({
    doc,
    fonts,
    input,
    grandSplit,
    cursorY,
  });

  doc.end();
  return done;
}
