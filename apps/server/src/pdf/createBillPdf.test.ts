import { describe, expect, it } from "vitest";
import { createBillPdfBuffer, splitVatAmount } from "./createBillPdf.js";

describe("splitVatAmount", () => {
  it("splits VAT-inclusive totals into Base Imponible + 21% IVA without rounding drift", () => {
    expect(splitVatAmount(121)).toEqual({
      baseEur: 100,
      ivaEur: 21,
      totalEur: 121,
    });

    const split = splitVatAmount(59.9);
    expect(split.totalEur).toBe(59.9);
    expect(Math.round((split.baseEur + split.ivaEur) * 100) / 100).toBe(59.9);
  });
});

describe("createBillPdfBuffer", () => {
  it("generates an A4 fiscal invoice PDF with company header, client details, and line items", async () => {
    const buffer = await createBillPdfBuffer({
      billNumber: "14000124",
      dateStr: "2026-12-11",
      billInfo: {
        name: "Lucía Gómez",
        nif: "12345678A",
        address: "Calle Larios 10",
        city: "Málaga",
        cap: "29005",
      },
      items: [
        { description: "Higiene Facial Profunda", amountEur: 60.5 },
        { description: "Bono 5 Sesiones LPG", amountEur: 181.5 },
      ],
    });

    expect(buffer.byteLength).toBeGreaterThan(2000);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBe(1);
  });

  it("auto-paginates cleanly when an invoice has many line items", async () => {
    const items = Array.from({ length: 28 }, (_, i) => ({
      description: `Tratamiento estético #${i + 1}`,
      amountEur: 35,
    }));

    const buffer = await createBillPdfBuffer({
      billNumber: "15000001",
      dateStr: "2026-12-11",
      billInfo: {
        name: "Empresa Ejemplo S.L.",
        nif: "B12345678",
        address: "Avda. Andalucía 45",
        city: "Málaga",
        cap: "29006",
      },
      items,
    });

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBeGreaterThan(1);
  });
});
