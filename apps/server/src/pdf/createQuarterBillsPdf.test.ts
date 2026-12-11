import { describe, expect, it } from "vitest";
import { createQuarterBillsPdfBuffer } from "./createQuarterBillsPdf.js";

describe("createQuarterBillsPdfBuffer", () => {
  it("renders a valid multi-page PDF with summary cover and individual invoices", async () => {
    const buffer = await createQuarterBillsPdfBuffer({
      periodLabel: "01/04/2026 - 30/06/2026",
      summary: [
        {
          centerId: "salitre",
          label: "Salitre",
          fromMs: new Date(2026, 3, 5).getTime(),
          toMs: new Date(2026, 3, 20).getTime(),
          cardEur: 120,
          cashEur: 50,
          onlineEur: 0,
          totalEur: 170,
        },
      ],
      bills: [
        {
          billNumber: "14000001",
          dateStr: "2026-04-05",
          timestampMs: new Date(2026, 3, 5).getTime(),
          centerId: "salitre",
          billInfo: {
            name: "Laura Gómez",
            nif: "12345678A",
            address: "Calle Larios 1",
            city: "Málaga",
            cap: "29005",
          },
          items: [
            { description: "Limpieza facial", amountEur: 120, paymentType: "tarjeta" },
            { description: "Crema hidratante", amountEur: 50, paymentType: "efectivo" },
          ],
        },
      ],
    });

    expect(buffer.byteLength).toBeGreaterThan(1500);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
