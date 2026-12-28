import { extractText } from "unpdf";
import { describe, expect, it } from "vitest";
import { createSupplierAuditPdfBuffer } from "./createSupplierAuditPdf.js";

describe("createSupplierAuditPdfBuffer", () => {
  it("renders a valid branded PDF containing the AI summary and supplier discrepancies", async () => {
    const buffer = await createSupplierAuditPdfBuffer({
      year: 2026,
      summary: {
        totalSuppliers: 2,
        suppliersWithIssues: 2,
        missingInvoicesSuppliers: 1,
        missingInvoicesEur: 320.53,
        possibleOverpaymentSuppliers: 1,
        possibleOverpaymentEur: 76,
        invoicesWithoutPaymentSuppliers: 0,
        invoicesWithoutPaymentEur: 0,
      },
      aiAvailable: true,
      aiSummary: "Revisar facturas pendientes de Dimaco y diferencia recurrente de Salitre.",
      aiPriorityActions: ["Reclamar factura a Dimaco por 320,53 €"],
      aiError: null,
      suppliers: [
        {
          supplierKey: "nif:24850935X",
          supplierName: "EMILIO DE LA CRUZ CANTERO",
          supplierNif: "24850935X",
          status: "possible_overpayment",
          bbvaCount: 1,
          bbvaTotalEur: 1351,
          invoicesCount: 1,
          invoicesTotalEur: 1275,
          deltaEur: 76,
          unmatchedBbva: [
            {
              id: "b1",
              date: Date.UTC(2026, 8, 30, 12, 0, 0),
              description: "ALQUILER LOCAL CALLE SALITRE",
              amountEur: 1351,
              partialMissingEur: 76,
            },
          ],
          unlinkedInvoices: [],
          aiInsight: "Diferencia fija de 76 € respecto a la factura.",
        },
      ],
    });

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    expect(text).toContain("Informe Anual por Proveedor (IA)");
    expect(text).toContain("EMILIO DE LA CRUZ CANTERO");
    expect(text).toContain("Revisar facturas pendientes de Dimaco");
  });
});
