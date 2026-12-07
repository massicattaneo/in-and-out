import { describe, expect, it } from "vitest";
import { createOrderPdfBuffer } from "./createOrderPdf.js";

describe("createOrderPdfBuffer", () => {
  it("generates a styled A4 PDF order receipt in Spanish with treatments, gifts, shipping, and QR code", async () => {
    const buffer = await createOrderPdfBuffer({
      orderId: "641f447ae6e56816dae57999",
      email: "lucia@example.com",
      totalEur: 185,
      payed: true,
      timestamp: 1_765_100_000_000,
      locale: "es",
      siteOrigin: "https://inandoutbelleza.es",
      items: [
        {
          id: "TRT-101",
          title: "Higiene Facial Profunda",
          category: "treatment",
          quantity: 1,
          used: false,
        },
        { id: "TAR-44", title: "Bono 10 Sesiones LPG", category: "bonus", quantity: 1, used: true },
        {
          id: "PRD-201",
          title: "Biologique Recherche Lotion P50",
          category: "product",
          quantity: 1,
          used: false,
        },
      ],
      gifts: [
        {
          id: "641f447ae6e56816dae57999-0",
          name: "Ana",
          amountEur: 80,
          creditEur: 80,
          treatmentsCount: 0,
        },
      ],
      sendTo: {
        name: "Lucía Gómez",
        address: "Calle Salitre, 11",
        city: "Málaga",
        cap: "29002",
        tel: "611223344",
      },
    });

    expect(buffer.byteLength).toBeGreaterThan(2500);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBeGreaterThanOrEqual(1);
  });

  it("auto-paginates cleanly in English when orders have many line items", async () => {
    const manyItems = Array.from({ length: 22 }, (_, i) => ({
      id: `TRT-${100 + i}`,
      title: `Signature Studio Treatment #${i + 1}`,
      category: "treatment" as const,
      quantity: 1,
      used: false,
    }));

    const buffer = await createOrderPdfBuffer({
      orderId: "641f447ae6e56816dae57888",
      email: "sarah@example.com",
      totalEur: 920,
      payed: true,
      timestamp: 1_765_100_000_000,
      locale: "en",
      siteOrigin: "https://inandoutbelleza.es",
      items: manyItems,
      gifts: [],
    });

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBeGreaterThan(1);
  });
});
