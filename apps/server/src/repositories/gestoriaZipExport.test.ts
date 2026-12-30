import type {
  AdminBbvaEntry,
  AdminQuarterPreviewResponse,
  AdminSupplierListItem,
  SupplierInvoice,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  buildGestoriaSummaryWorkbookBuffer,
  buildSupplierInvoiceExportFilename,
} from "./gestoriaZipExport.js";

const SAMPLE_PREVIEW: AdminQuarterPreviewResponse = {
  canPreview: true,
  preemittedCount: 1,
  relatedToUpdateIds: [],
  relatedToUpdateCount: 0,
  toEmitCount: 0,
  toEmitIds: [],
  allBillsCount: 1,
  allBillNumbers: ["S20260001"],
  centersBreakdown: [
    { centerId: "salitre", label: "Salitre", cardEur: 121, cashEur: 0, newClientsCount: 1 },
  ],
  totals: { cardEur: 121, cashEur: 0, inputsEur: 121, newClientsCount: 1 },
  expensesByType: { socialSecurityEur: 0, salariesEur: 0, taxesEur: 0, deductibleOutputsEur: 121 },
  vatSubjectEur: 121,
  vatPayableEur: 0,
  vatSummary: {
    repercutido: { grossEur: 121, baseEur: 100, vatEur: 21, refundsEur: 0 },
    soportado: {
      totalGrossEur: 121,
      totalBaseEur: 100,
      totalVatEur: 21,
      verifiedVatEur: 21,
      estimatedVatEur: 0,
      byProfile: [],
    },
    intraEuIsp: { count: 0, baseEur: 0, vatEur: 0 },
    carryOverCreditEur: 0,
    netVatPayableEur: 0,
    isCredit: false,
    coverage: {
      totalExpensesCount: 1,
      verifiedCount: 1,
      invoiceLinkedCount: 1,
      ruleMatchedCount: 0,
      estimatedCount: 0,
      coveragePct: 100,
    },
    withholdingsInfo: { rentIrpf115Eur: 0, professionalIrpf111Eur: 0 },
    reconciliationCheck: { cashCardEur: 121, bbvaPosAndStripeEur: 121, diffEur: 0 },
  },
};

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

  it("generates an xlsx workbook with all extracted invoice fields, suppliers sheet, and issued bills", async () => {
    const bbvaItems: AdminBbvaEntry[] = [
      {
        id: "bbva-1",
        date: Date.UTC(2026, 0, 15, 12, 0, 0),
        description: "TRANSFERENCIA NATURA BISSE",
        amount: -121,
        type: "wire-payment",
        user: null,
        reconciled: true,
        vatProfile: "standard_21",
        vatSource: "invoice",
        vatBaseEur: 100,
        vatAmountEur: 21,
        irpfAmountEur: 0,
        customBaseEur: null,
        customVatEur: null,
        supplierNote: null,
        matchedRuleId: null,
        linkedInvoiceId: "inv-1",
        linkedInvoiceIds: ["inv-1"],
        invoiceNotRequired: false,
        invoiceDifferenceAccepted: false,
        invoiceMatchStatus: "matched",
        linkedInvoicesTotalEur: 121,
        vatLines: [],
        expenseCategory: "proveedores_estetica",
        expenseCategorySource: "default",
        supplierName: "Natura Bissé",
      },
      {
        id: "bbva-2",
        date: Date.UTC(2026, 0, 28, 12, 0, 0),
        description: "TGSS SEGURIDAD SOCIAL",
        amount: -850,
        type: "social-security-payment",
        user: null,
        reconciled: true,
        vatProfile: "exempt_0",
        vatSource: "rule",
        vatBaseEur: 850,
        vatAmountEur: 0,
        irpfAmountEur: 0,
        customBaseEur: null,
        customVatEur: null,
        supplierNote: null,
        matchedRuleId: null,
        linkedInvoiceId: null,
        linkedInvoiceIds: [],
        invoiceNotRequired: true,
        invoiceDifferenceAccepted: false,
        invoiceMatchStatus: "not_required",
        linkedInvoicesTotalEur: 0,
        vatLines: [],
        expenseCategory: "personal",
        expenseCategorySource: "rule",
        supplierName: "Seguridad Social",
      },
    ];

    const supplierInvoices: SupplierInvoice[] = [
      {
        id: "inv-1",
        mailbox: "facturas",
        imapUid: 1,
        messageId: null,
        emailDateMs: Date.UTC(2026, 0, 14, 12, 0, 0),
        fromName: "Natura Bisse",
        fromEmail: "facturas@naturabisse.com",
        subject: "Factura FV-2026-01",
        fileId: "pdf-1",
        fileName: "nb.pdf",
        mimeType: "application/pdf",
        sha256: null,
        pageCount: 1,
        status: "confirmed",
        extractionStatus: "parsed",
        invoiceDateMs: Date.UTC(2026, 0, 12, 12, 0, 0),
        invoiceNumber: "FV-2026-01",
        supplierName: "Natura Bissé S.A.",
        supplierNif: "A08556677",
        supplierEmail: "facturas@naturabisse.com",
        supplierPhone: "+34 935 910 230",
        supplierWhatsapp: "+34612345678",
        supplierWebsite: "https://www.naturabisse.com",
        baseEur: 100,
        vatRate: 21,
        vatEur: 21,
        irpfEur: null,
        totalEur: 121,
        vatProfile: "standard_21",
        vatLines: [{ rate: 21, baseEur: 100, vatEur: 21 }],
        linkedBbvaId: "bbva-1",
        linkedBbvaIds: ["bbva-1"],
        suggestedBbvaMatches: [],
        quarterKey: "2026-Q1",
        notes: "Verificada",
        filterScore: 100,
        createdAt: 1_700_000_000_000,
        updatedAt: 1_700_000_000_000,
      },
    ];

    const suppliers: AdminSupplierListItem[] = [
      {
        id: "sup-1",
        supplierKey: "nif:A08556677",
        name: "Natura Bissé S.A.",
        nif: "A08556677",
        aliases: ["Natura Bisse"],
        billingEmail: "facturas@naturabisse.com",
        phone: "+34 935 910 230",
        whatsapp: "+34612345678",
        website: "https://www.naturabisse.com",
        preferredChannel: "email",
        notes: "Proveedor principal",
        contactSource: "invoice_ai",
        manualLockedFields: [],
        createdAt: 1_700_000_000_000,
        updatedAt: 1_700_000_000_000,
        periodBbvaCount: 1,
        pendingBbvaCount: 0,
        pendingMissingEur: 0,
        totalInvoicesCount: 1,
        lastRequestedAt: null,
        requestCount: 0,
      },
    ];

    const buffer = await buildGestoriaSummaryWorkbookBuffer({
      periodLabel: "2026-Q1",
      preview: SAMPLE_PREVIEW,
      bbvaItems,
      supplierInvoices,
      suppliers,
      issuedBills: [
        {
          billNumber: "S20260001",
          dateStr: "12/01/2026",
          timestampMs: Date.UTC(2026, 0, 12, 12, 0, 0),
          centerId: "salitre",
          billInfo: { name: "Ana Pérez", nif: "12345678Z", address: "", city: "Málaga", cap: "" },
          items: [{ description: "Tratamiento facial", amountEur: 121, paymentType: "tarjeta" }],
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);

    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      "Resumen Modelo 303",
      "Facturas Recibidas",
      "Proveedores",
      "Facturas Emitidas",
      "Gastos Req. Factura",
      "Gastos Sin Factura",
    ]);

    const receivedSheet = wb.getWorksheet("Facturas Recibidas")!;
    expect(receivedSheet.getRow(2).getCell(3).value).toBe("Natura Bissé S.A.");
    expect(receivedSheet.getRow(2).getCell(5).value).toBe("facturas@naturabisse.com");
    expect(receivedSheet.getRow(2).getCell(6).value).toBe("+34 935 910 230");
    expect(receivedSheet.getRow(2).getCell(7).value).toBe("+34612345678");
    expect(receivedSheet.getRow(2).getCell(19).value).toBe("15/01/2026");
    expect(receivedSheet.getRow(3).getCell(13).value).toBe(121);

    const suppliersSheet = wb.getWorksheet("Proveedores")!;
    expect(suppliersSheet.getRow(2).getCell(1).value).toBe("Natura Bissé S.A.");
    expect(suppliersSheet.getRow(2).getCell(3).value).toBe("facturas@naturabisse.com");
    expect(suppliersSheet.getRow(2).getCell(12).value).toBe(121);

    const issuedSheet = wb.getWorksheet("Facturas Emitidas")!;
    expect(issuedSheet.getRow(2).getCell(1).value).toBe("S20260001");
    expect(issuedSheet.getRow(2).getCell(4).value).toBe("Ana Pérez");
    expect(issuedSheet.getRow(2).getCell(8).value).toBe(100);
    expect(issuedSheet.getRow(2).getCell(9).value).toBe(21);

    const reqSheet = wb.getWorksheet("Gastos Req. Factura")!;
    expect(reqSheet.getRow(2).getCell(4).value).toBe("Natura Bissé");
    expect(reqSheet.getRow(3).getCell(6).value).toBe(-121);

    const noReqSheet = wb.getWorksheet("Gastos Sin Factura")!;
    expect(noReqSheet.getRow(2).getCell(4).value).toBe("Seguridad Social");
    expect(noReqSheet.getRow(3).getCell(6).value).toBe(-850);
  });
});
