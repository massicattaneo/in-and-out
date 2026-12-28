import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractInvoiceWithGemini,
  extractSupplierInvoiceData,
  parseAiStructuredJson,
  parseLocalizedAmount,
} from "./supplierInvoiceParser.js";

describe("supplierInvoiceParser (always-Gemini)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("parses European and English monetary amounts", () => {
    expect(parseLocalizedAmount("1.234,56 €")).toBe(1234.56);
    expect(parseLocalizedAmount("193,60")).toBe(193.6);
    expect(parseLocalizedAmount("1,234.56 EUR")).toBe(1234.56);
    expect(parseLocalizedAmount("45.00")).toBe(45);
  });

  it("parses Gemini structured JSON and strips our own company NIF", () => {
    const parsed = parseAiStructuredJson(
      JSON.stringify({
        invoiceDate: "2026-01-12",
        invoiceNumber: "FV-2026-004812",
        supplierName: "NATURA BISSE INTERNATIONAL, S.A.",
        supplierNif: "B93140986",
        baseEur: 852.2,
        vatRate: 21,
        vatEur: 178.96,
        irpfEur: null,
        totalEur: 1031.16,
        vatLines: [],
      }),
    );

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.supplierNif).toBeNull();
      expect(parsed.data.invoiceNumber).toBe("FV-2026-004812");
      expect(parsed.data.invoiceDateMs).toBe(Date.UTC(2026, 0, 12, 12, 0, 0));
      expect(parsed.data.baseEur).toBe(852.2);
      expect(parsed.data.vatEur).toBe(178.96);
      expect(parsed.data.totalEur).toBe(1031.16);
    }
  });

  it("always sends the PDF buffer directly to Gemini and infers VAT/IRPF profiles", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    invoiceDate: "2026-02-01",
                    invoiceNumber: "Fra. 2026/02",
                    supplierName: "NIEVES PADILLA ARRENDAMIENTOS S.L.",
                    supplierNif: "B29112233",
                    baseEur: 1150,
                    vatRate: 21,
                    vatEur: 241.5,
                    irpfEur: 218.5,
                    totalEur: 1173,
                    vatLines: [],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const extracted = await extractSupplierInvoiceData(Buffer.from("%PDF-1.4 sample"), {
      aiConfig: { apiKey: "test-key", model: "gemini-3.5-flash-lite" },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(extracted.extractionStatus).toBe("parsed");
    expect(extracted.supplierName).toBe("NIEVES PADILLA ARRENDAMIENTOS S.L.");
    expect(extracted.supplierNif).toBe("B29112233");
    expect(extracted.baseEur).toBe(1150);
    expect(extracted.vatEur).toBe(241.5);
    expect(extracted.irpfEur).toBe(218.5);
    expect(extracted.totalEur).toBe(1173);
    expect(extracted.vatProfile).toBe("rent_21_irpf_19");
    expect(extracted.vatLines).toEqual([{ rate: 21, baseEur: 1150, vatEur: 241.5 }]);
  });

  it("returns needs_manual_data cleanly when Gemini key is missing or fails", async () => {
    const missingKeyRes = await extractInvoiceWithGemini(
      Buffer.from("%PDF-1.4"),
      "application/pdf",
      {},
    );
    expect(missingKeyRes.ok).toBe(false);

    const extracted = await extractSupplierInvoiceData(Buffer.from("%PDF-1.4"), {
      meta: { fromName: "Proveedor Manual", emailDateMs: Date.UTC(2026, 2, 10, 12, 0, 0) },
      aiConfig: {},
    });
    expect(extracted.extractionStatus).toBe("needs_manual_data");
    expect(extracted.supplierName).toBe("Proveedor Manual");
    expect(extracted.totalEur).toBeNull();
  });
});
