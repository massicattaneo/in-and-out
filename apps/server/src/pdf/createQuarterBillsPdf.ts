import PdfDocument from "pdfkit";
import type {
  QuarterBillPdfGroup,
  QuarterBillPdfSummaryCenter,
} from "../repositories/adminFinance.js";
import { registerPdfFonts } from "./pdfTheme.js";
import { drawBillPage } from "./quarterBills/billDetailPage.js";
import type { QuarterBillsCanvas } from "./quarterBills/quarterBillsLayout.js";
import { drawSummaryCoverPage } from "./quarterBills/summaryCoverPage.js";

/** Generates a multi-page quarterly bills PDF (summary cover + one page per bill). */
export function createQuarterBillsPdfBuffer(input: {
  bills: readonly QuarterBillPdfGroup[];
  summary: readonly QuarterBillPdfSummaryCenter[];
  periodLabel?: string;
}): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PdfDocument({ size: "A4", margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const canvas: QuarterBillsCanvas = { doc, fonts: registerPdfFonts(doc) };

    if (input.summary.length > 0) {
      drawSummaryCoverPage(canvas, {
        summary: input.summary,
        totalBillsCount: input.bills.length,
        periodLabel: input.periodLabel,
      });
      if (input.bills.length > 0) {
        doc.addPage();
      }
    }

    input.bills.forEach((bill, idx) => {
      drawBillPage(canvas, bill);
      if (idx < input.bills.length - 1) {
        doc.addPage();
      }
    });

    doc.end();
  });
}
