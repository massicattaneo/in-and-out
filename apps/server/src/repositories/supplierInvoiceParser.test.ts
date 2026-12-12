import { describe, expect, it } from "vitest";
import { parseLocalizedAmount, parseSpanishInvoiceText } from "./supplierInvoiceParser.js";

describe("supplierInvoiceParser", () => {
  it("parses European and English monetary amounts", () => {
    expect(parseLocalizedAmount("1.234,56 €")).toBe(1234.56);
    expect(parseLocalizedAmount("193,60")).toBe(193.6);
    expect(parseLocalizedAmount("1,234.56 EUR")).toBe(1234.56);
    expect(parseLocalizedAmount("45.00")).toBe(45);
  });

  it("extracts standard 21% Spanish supplier invoice and ignores our own NIF", () => {
    const sample = `
      NATURA BISSE INTERNATIONAL, S.A.
      NIF: A08620787
      Factura Nº: FV-2026-004812
      Fecha factura: 12/01/2026
      Cliente: HIDIME BELLEZA S.L.
      CIF: B93140986
      Base Imponible: 852,20 €
      IVA 21%: 178,96 €
      Total Factura: 1.031,16 €
    `;

    const result = parseSpanishInvoiceText(sample);
    expect(result.extractionStatus).toBe("parsed");
    expect(result.supplierName).toContain("NATURA BISSE INTERNATIONAL");
    expect(result.supplierNif).toBe("A08620787");
    expect(result.invoiceNumber).toBe("FV-2026-004812");
    expect(result.invoiceDateMs).toBe(Date.UTC(2026, 0, 12, 12, 0, 0));
    expect(result.baseEur).toBe(852.2);
    expect(result.vatRate).toBe(21);
    expect(result.vatEur).toBe(178.96);
    expect(result.totalEur).toBe(1031.16);
    expect(result.vatProfile).toBe("standard_21");
  });

  it("extracts rent invoice with 21% IVA and 19% IRPF withholding", () => {
    const sample = `
      NIEVES PADILLA ARRENDAMIENTOS S.L.
      CIF: B29112233
      Fra. 2026/02
      Fecha de emisión: 01/02/2026
      Concepto: Alquiler local comercial febrero 2026
      Base Imponible: 1.150,00 €
      IVA 21%: 241,50 €
      Retención IRPF 19%: -218,50 €
      Total a pagar: 1.173,00 €
    `;

    const result = parseSpanishInvoiceText(sample);
    expect(result.extractionStatus).toBe("parsed");
    expect(result.supplierNif).toBe("B29112233");
    expect(result.baseEur).toBe(1150);
    expect(result.vatEur).toBe(241.5);
    expect(result.irpfEur).toBe(218.5);
    expect(result.totalEur).toBe(1173);
    expect(result.vatProfile).toBe("rent_21_irpf_19");
  });

  it("detects intra-EU reverse charge (ISP) invoices", () => {
    const sample = `
      META PLATFORMS IRELAND LIMITED
      VAT ID: IE9692928F
      Invoice #: FBADS-882910
      Invoice Date: 2026-03-15
      Customer: HIDIME BELLEZA S.L. (ESB93140986)
      Reverse charge - Inversión del sujeto pasivo
      Subtotal: 250.00 EUR
      VAT (0%): 0.00 EUR
      Total EUR: 250.00 EUR
    `;

    const result = parseSpanishInvoiceText(sample);
    expect(result.extractionStatus).toBe("parsed");
    expect(result.supplierNif).toBe("IE9692928F");
    expect(result.invoiceNumber).toBe("FBADS-882910");
    expect(result.baseEur).toBe(250);
    expect(result.vatRate).toBe(0);
    expect(result.vatEur).toBe(0);
    expect(result.totalEur).toBe(250);
    expect(result.vatProfile).toBe("intra_eu_isp");
  });

  it("marks empty scanned PDF text as needs_manual_data", () => {
    const result = parseSpanishInvoiceText("   ", {
      fromName: "Estetica Proveedor",
      fromEmail: "facturacion@esteticapro.es",
    });
    expect(result.extractionStatus).toBe("needs_manual_data");
    expect(result.supplierName).toBe("Estetica Proveedor");
    expect(result.totalEur).toBeNull();
  });

  it("extracts multi-rate VAT breakdown (21% + 10% + 0%) and sums totals", () => {
    const sample = `
      DISTRIBUIDORA MIXTA S.L.
      CIF: B29998877
      Factura Nº: MIX-2026-109
      Fecha factura: 18/02/2026
      Cliente: HIDIME BELLEZA S.L. (B93140986)
      Resumen de IVA:
      21,00%   100,00 €   21,00 €
      10,00%    50,00 €    5,00 €
      0,00%     20,00 €    0,00 €
      Total Factura: 196,00 €
    `;

    const result = parseSpanishInvoiceText(sample);
    expect(result.extractionStatus).toBe("parsed");
    expect(result.vatLines).toEqual([
      { rate: 21, baseEur: 100, vatEur: 21 },
      { rate: 10, baseEur: 50, vatEur: 5 },
      { rate: 0, baseEur: 20, vatEur: 0 },
    ]);
    expect(result.baseEur).toBe(170);
    expect(result.vatEur).toBe(26);
    expect(result.totalEur).toBe(196);
  });
});
