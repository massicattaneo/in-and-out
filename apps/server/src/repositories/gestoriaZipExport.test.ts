import { describe, expect, it } from "vitest";
import { buildSupplierInvoiceExportFilename } from "./gestoriaZipExport.js";

describe("gestoriaZipExport", () => {
  it("formats clean deterministic PDF filenames for gestoria ZIP export", () => {
    const filename = buildSupplierInvoiceExportFilename({
      id: "660000000000000000000001",
      invoiceDateMs: Date.UTC(2026, 0, 12, 12, 0, 0),
      emailDateMs: Date.UTC(2026, 0, 14, 12, 0, 0),
      supplierName: "Natura Bissé International, S.A.",
      fromName: "Natura Bisse",
      invoiceNumber: "FV/2026-004812",
    });

    expect(filename).toBe("2026-01-12_Natura_Bisse_International_S.A._FV_2026-004812.pdf");
  });
});
