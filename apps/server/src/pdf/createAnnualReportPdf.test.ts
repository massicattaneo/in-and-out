import { extractText } from "unpdf";
import { describe, expect, it } from "vitest";
import { buildAnnualFinancialReportData } from "../repositories/adminAnnualReport.js";
import { computeBbvaExpenseMeta } from "../repositories/expenseClassifier.js";
import { computeBbvaEntryTax } from "../repositories/vatCalculator.js";
import { createAnnualReportPdfBuffer } from "./createAnnualReportPdf.js";

describe("createAnnualReportPdfBuffer", () => {
  it("generates a valid 3-page PDF containing KPIs, monthly chart, categories, and fiscal summary", async () => {
    const bbvaEntry = {
      id: "b1",
      date: new Date(2026, 1, 10).getTime(),
      description: "TRANSFERENCIAS,Nieves Padilla",
      amount: -1173,
      type: "wire-payment" as const,
      user: null,
    };
    const data = buildAnnualFinancialReportData({
      year: 2026,
      nowMs: new Date(2026, 6, 15).getTime(),
      centers: [
        { id: "salitre", label: "Salitre", physical: true, closed: false, billRef: "14" },
        { id: "online", label: "Online", physical: false, closed: false, billRef: "16" },
      ],
      bbvaYear: [
        {
          ...bbvaEntry,
          ...computeBbvaEntryTax(bbvaEntry, {}),
          ...computeBbvaExpenseMeta(bbvaEntry, {}),
        },
      ],
      cashYear: [
        {
          id: "c1",
          date: new Date(2026, 1, 12).getTime(),
          amount: 2420,
          type: "tarjeta",
          user: "salitre",
          clientId: "cli-1",
          description: "Facial",
          billNumber: "14000001",
        },
      ],
      cashPrevYear: [
        {
          id: "cp1",
          date: new Date(2025, 1, 12).getTime(),
          amount: 2000,
          type: "tarjeta",
          user: "salitre",
          clientId: "cli-0",
          description: "Facial",
          billNumber: "14000000",
        },
      ],
      clientsYear: [{ created: new Date(2026, 1, 12).getTime(), user: "salitre" }],
    });

    const buffer = await createAnnualReportPdfBuffer(data);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const extracted = await extractText(new Uint8Array(buffer));
    expect(extracted.totalPages).toBe(3);
    const fullText = extracted.text.join("\n");
    expect(fullText).toContain("INFORME ANUAL 2026");
    expect(fullText).toContain("Nieves Padilla");
    expect(fullText).toContain("Alquiler y Locales");
    expect(fullText).toContain("Liquidación IVA Anual");
    expect(fullText).toContain("Salitre");
  });
});
