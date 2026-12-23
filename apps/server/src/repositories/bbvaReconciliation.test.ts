import type { AdminBbvaEntry, SupplierInvoice } from "@in-and-out/domain";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeReconciliationSuggestions } from "./bbvaReconciliation.js";
import {
  isPureOcrModel,
  normalizeOcrTextForParsing,
  parseSpanishInvoiceText,
  runInvoiceAiFallbackDetailed,
} from "./supplierInvoiceParser.js";
import { computeBbvaEntryTax } from "./vatCalculator.js";

function makeBbva(
  overrides: Partial<AdminBbvaEntry> & { id: string; amount: number },
): AdminBbvaEntry {
  return {
    date: Date.UTC(2026, 2, 10, 12, 0, 0),
    description: "TRANSFERENCIA NATURA BISSE",
    type: "wire-payment",
    user: null,
    reconciled: false,
    vatProfile: "standard_21",
    vatSource: "default",
    vatBaseEur: 0,
    vatAmountEur: 0,
    irpfAmountEur: 0,
    customBaseEur: null,
    customVatEur: null,
    supplierNote: null,
    matchedRuleId: null,
    linkedInvoiceId: null,
    linkedInvoiceIds: [],
    invoiceNotRequired: false,
    invoiceMatchStatus: "unmatched",
    linkedInvoicesTotalEur: 0,
    vatLines: [],
    expenseCategory: "proveedores_estetica",
    expenseCategorySource: "default",
    supplierName: "Natura Bisse",
    ...overrides,
  };
}

function makeInvoice(
  overrides: Partial<SupplierInvoice> & { id: string; totalEur: number | null },
): SupplierInvoice {
  return {
    mailbox: "facturas",
    imapUid: 1,
    messageId: null,
    emailDateMs: Date.UTC(2026, 2, 8, 12, 0, 0),
    fromName: "Natura Bisse S.A.",
    fromEmail: "facturas@naturabisse.com",
    subject: "Factura",
    fileId: null,
    fileName: "factura.pdf",
    mimeType: "application/pdf",
    sha256: null,
    pageCount: 1,
    status: "pending_review",
    extractionStatus: "parsed",
    invoiceDateMs: Date.UTC(2026, 2, 8, 12, 0, 0),
    invoiceNumber: "NB-2026-01",
    supplierName: "NATURA BISSE S.A.",
    supplierNif: "A08556677",
    baseEur: overrides.totalEur ? Math.round((overrides.totalEur / 1.21) * 100) / 100 : null,
    vatRate: 21,
    vatEur: overrides.totalEur
      ? Math.round((overrides.totalEur - overrides.totalEur / 1.21) * 100) / 100
      : null,
    irpfEur: null,
    vatProfile: "standard_21",
    vatLines: [],
    linkedBbvaId: null,
    linkedBbvaIds: [],
    suggestedBbvaMatches: [],
    quarterKey: "2026-Q1",
    notes: null,
    filterScore: 100,
    createdAt: Date.UTC(2026, 2, 8, 12, 0, 0),
    updatedAt: Date.UTC(2026, 2, 8, 12, 0, 0),
    ...overrides,
  };
}

describe("M:N BBVA <-> Invoice VAT calculation", () => {
  it("sums multiple linked invoices (1:N) and marks matched when totals align", () => {
    const tax = computeBbvaEntryTax(
      {
        id: "bbva-1",
        amount: -363,
        type: "wire-payment",
        description: "TRANSFERENCIA NATURA BISSE",
      },
      { linkedInvoiceIds: ["inv-1", "inv-2"] },
      [],
      [
        {
          id: "inv-1",
          vatProfile: "standard_21",
          baseEur: 100,
          vatEur: 21,
          irpfEur: 0,
          totalEur: 121,
          linkedBbvaIds: ["bbva-1"],
        },
        {
          id: "inv-2",
          vatProfile: "standard_21",
          baseEur: 200,
          vatEur: 42,
          irpfEur: 0,
          totalEur: 242,
          linkedBbvaIds: ["bbva-1"],
        },
      ],
    );

    expect(tax.vatSource).toBe("invoice");
    expect(tax.vatBaseEur).toBe(300);
    expect(tax.vatAmountEur).toBe(63);
    expect(tax.linkedInvoicesTotalEur).toBe(363);
    expect(tax.invoiceMatchStatus).toBe("matched");
    expect(tax.linkedInvoiceIds).toEqual(["inv-1", "inv-2"]);
  });

  it("marks partial when 1:N linked invoices only cover part of the BBVA payment", () => {
    const tax = computeBbvaEntryTax(
      {
        id: "bbva-1",
        amount: -500,
        type: "wire-payment",
        description: "TRANSFERENCIA PROVEEDOR",
      },
      { linkedInvoiceIds: ["inv-1"] },
      [],
      [
        {
          id: "inv-1",
          vatProfile: "standard_21",
          baseEur: 200,
          vatEur: 42,
          irpfEur: 0,
          totalEur: 242,
          linkedBbvaIds: ["bbva-1"],
        },
      ],
    );

    expect(tax.invoiceMatchStatus).toBe("partial");
    expect(tax.linkedInvoicesTotalEur).toBe(242);
  });

  it("allocates VAT pro-rata without double-counting when 2 BBVA payments cover 1 invoice (N:1)", () => {
    const sharedInvoice = {
      id: "inv-shared",
      vatProfile: "standard_21" as const,
      baseEur: 1000,
      vatEur: 210,
      irpfEur: 0,
      totalEur: 1210,
      linkedBbvaIds: ["bbva-a", "bbva-b"],
    };
    const bbvaAmounts = new Map([
      ["bbva-a", -484], // 40%
      ["bbva-b", -726], // 60%
    ]);

    const taxA = computeBbvaEntryTax(
      { id: "bbva-a", amount: -484, type: "wire-payment", description: "ANTICIPO" },
      { linkedInvoiceIds: ["inv-shared"] },
      [],
      [sharedInvoice],
      bbvaAmounts,
    );
    const taxB = computeBbvaEntryTax(
      { id: "bbva-b", amount: -726, type: "wire-payment", description: "RESTO" },
      { linkedInvoiceIds: ["inv-shared"] },
      [],
      [sharedInvoice],
      bbvaAmounts,
    );

    expect(taxA.vatAmountEur).toBe(84);
    expect(taxB.vatAmountEur).toBe(126);
    expect(taxA.vatAmountEur + taxB.vatAmountEur).toBe(210);
    expect(taxA.invoiceMatchStatus).toBe("matched");
    expect(taxB.invoiceMatchStatus).toBe("matched");
  });

  it("marks invoiceNotRequired entries as not_required", () => {
    const tax = computeBbvaEntryTax(
      { id: "bbva-nr", amount: -50, type: "credit-card-payment", description: "VARIOS" },
      { invoiceNotRequired: true },
    );
    expect(tax.invoiceMatchStatus).toBe("not_required");
  });
});

describe("computeReconciliationSuggestions (1:1, 1:N, N:1)", () => {
  it("suggests 1:N match when 1 BBVA payment equals sum of 2 supplier invoices", () => {
    const bbva = [makeBbva({ id: "b1", amount: -363 })];
    const invoices = [
      makeInvoice({ id: "i1", totalEur: 121 }),
      makeInvoice({ id: "i2", totalEur: 242 }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions.some((s) => s.kind === "1_to_n" && s.bbvaIds[0] === "b1")).toBe(true);
    const match = suggestions.find((s) => s.kind === "1_to_n")!;
    expect(match.invoiceIds.sort()).toEqual(["i1", "i2"]);
    expect(match.diffEur).toBe(0);
  });

  it("suggests N:1 match when 2 BBVA payments equal 1 invoice total", () => {
    const bbva = [
      makeBbva({ id: "b1", amount: -200, date: Date.UTC(2026, 2, 5, 12, 0, 0) }),
      makeBbva({ id: "b2", amount: -300, date: Date.UTC(2026, 2, 12, 12, 0, 0) }),
    ];
    const invoices = [makeInvoice({ id: "i1", totalEur: 500 })];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions.some((s) => s.kind === "n_to_1" && s.invoiceIds[0] === "i1")).toBe(true);
    const match = suggestions.find((s) => s.kind === "n_to_1")!;
    expect(match.bbvaIds.sort()).toEqual(["b1", "b2"]);
    expect(match.diffEur).toBe(0);
  });

  it("does NOT suggest random 1:N or N:1 subsets from unrelated suppliers", () => {
    const bbva = [
      makeBbva({
        id: "b1",
        amount: -300,
        description: "TRANSFERENCIA ENDESA ENERGIA",
        supplierName: "Endesa",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "i1",
        totalEur: 120,
        supplierName: "VODAFONE ESPAÑA S.A.",
        fromName: "Vodafone",
        fromEmail: "facturas@vodafone.es",
      }),
      makeInvoice({
        id: "i2",
        totalEur: 180,
        supplierName: "INDIBA S.A.",
        fromName: "Indiba",
        fromEmail: "billing@indiba.com",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });

  it("does NOT suggest unrelated 1:1 round amounts far apart in date", () => {
    const bbva = [
      makeBbva({
        id: "b1",
        amount: -50,
        date: Date.UTC(2026, 2, 20, 12, 0, 0),
        description: "PAGO CON TARJETA AMAZON",
        supplierName: "Amazon",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "i1",
        totalEur: 50,
        invoiceDateMs: Date.UTC(2026, 2, 5, 12, 0, 0),
        supplierName: "PROVEEDOR COMPLETAMENTE DISTINTO S.L.",
        fromName: "Otro Proveedor",
        fromEmail: "info@otroproveedor.es",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });
});

describe("glm-ocr vision OCR pipeline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("recognizes glm-ocr as a pure OCR model and normalizes Markdown/HTML tables", () => {
    expect(isPureOcrModel("glm-ocr")).toBe(true);
    expect(isPureOcrModel("glm-ocr:latest")).toBe(true);
    expect(isPureOcrModel("qwen2.5:7b")).toBe(false);

    const ocrMarkdown = [
      "## **NATURA BISSE INTERNATIONAL S.A.**",
      "CIF: A08556677",
      "Factura Nº: F-2026-0891",
      "Fecha factura: 12/03/2026",
      "| Base Imponible | IVA 21% | Total Factura |",
      "| --- | --- | --- |",
      "| 100,00 € | 21,00 € | 121,00 € |",
      "Base Imponible: 100,00 €",
      "Cuota IVA 21%: 21,00 €",
      "Total Factura: 121,00 €",
    ].join("\n");

    const normalized = normalizeOcrTextForParsing(ocrMarkdown);
    const parsed = parseSpanishInvoiceText(normalized);
    expect(parsed.supplierNif).toBe("A08556677");
    expect(parsed.invoiceNumber).toBe("F-2026-0891");
    expect(parsed.baseEur).toBe(100);
    expect(parsed.vatEur).toBe(21);
    expect(parsed.totalEur).toBe(121);
    expect(parsed.extractionStatus).toBe("parsed");
  });

  it("sends rendered PNG image to Ollama glm-ocr and extracts structured Spanish invoice fields", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 200]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText("Scanned Invoice", { x: 20, y: 100, size: 16, font });
    const pdfBuffer = Buffer.from(await doc.save());

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        message: {
          content: [
            "PROVEEDOR ESTETICA S.L.",
            "CIF: B12345678",
            "Factura Nº: 2026-445",
            "Fecha: 15/03/2026",
            "Base Imponible: 200,00 €",
            "IVA 21%: 42,00 €",
            "Total Factura: 242,00 €",
          ].join("\n"),
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runInvoiceAiFallbackDetailed(pdfBuffer, "application/pdf", {
      enabled: true,
      provider: "ollama",
      ollamaBaseUrl: "http://127.0.0.1:11434",
      ollamaModel: "glm-ocr",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.supplierNif).toBe("B12345678");
      expect(result.data.invoiceNumber).toBe("2026-445");
      expect(result.data.baseEur).toBe(200);
      expect(result.data.vatEur).toBe(42);
      expect(result.data.totalEur).toBe(242);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.model).toBe("glm-ocr");
    expect(Array.isArray(body.messages[0].images)).toBe(true);
    expect(body.messages[0].images[0].length).toBeGreaterThan(100);
  });
});
