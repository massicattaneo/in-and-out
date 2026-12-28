import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminBenefitsResponse,
  AdminQuarterPreviewResponse,
  AdminReconciliationOverviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Navigate, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { TrimestresPage } from "./TrimestresPage";
import { FinanceIvaPage } from "./finanzas/FinanceIvaPage";
import { FinanceReconciliationPage } from "./finanzas/FinanceReconciliationPage";
import { FinanceSummaryPage } from "./finanzas/FinanceSummaryPage";

function renderFinanceRouter(adminClient: AdminApiClient, initialUrl = "/finanzas/conciliacion") {
  const history = createMemoryHistory();
  history.set({ value: initialUrl });
  const sharedProps = {
    adminClient,
    apiBaseUrl: "http://localhost:4000",
  };
  return {
    history,
    ...render(() => (
      <MemoryRouter history={history}>
        <Route path="/trimestres" component={() => <TrimestresPage />} />
        <Route
          path="/finanzas/conciliacion"
          component={() => <FinanceReconciliationPage {...sharedProps} />}
        />
        <Route path="/finanzas/iva" component={() => <FinanceIvaPage {...sharedProps} />} />
        <Route path="/finanzas/resumen" component={() => <FinanceSummaryPage {...sharedProps} />} />
        <Route path="/finanzas/bbva" component={() => <Navigate href="/finanzas/conciliacion" />} />
      </MemoryRouter>
    )),
  };
}

const SAMPLE_BBVA: AdminBbvaEntry[] = [
  {
    id: "bbva-1",
    date: Date.UTC(2026, 2, 10, 12, 0, 0),
    description: "TRANSFERENCIA NATURA BISSE",
    amount: -121,
    type: "wire-payment",
    user: null,
    reconciled: false,
    vatProfile: "standard_21",
    vatSource: "default",
    vatBaseEur: 100,
    vatAmountEur: 21,
    irpfAmountEur: 0,
    customBaseEur: null,
    customVatEur: null,
    supplierNote: null,
    matchedRuleId: null,
    linkedInvoiceId: null,
    linkedInvoiceIds: [],
    invoiceNotRequired: false,
    invoiceDifferenceAccepted: false,
    invoiceMatchStatus: "unmatched",
    linkedInvoicesTotalEur: 0,
    vatLines: [],
    expenseCategory: "proveedores_estetica",
    expenseCategorySource: "default",
    supplierName: "Natura Bisse",
  },
];

const SAMPLE_INVOICES: SupplierInvoice[] = [
  {
    id: "inv-1",
    mailbox: "facturas",
    imapUid: 1,
    messageId: null,
    emailDateMs: Date.UTC(2026, 2, 9, 12, 0, 0),
    fromName: "Natura Bisse S.A.",
    fromEmail: "facturas@naturabisse.com",
    subject: "Factura marzo",
    fileId: "file-1",
    fileName: "natura-marzo.pdf",
    mimeType: "application/pdf",
    sha256: null,
    pageCount: 1,
    status: "pending_review",
    extractionStatus: "parsed",
    invoiceDateMs: Date.UTC(2026, 2, 9, 12, 0, 0),
    invoiceNumber: "NB-2026-01",
    supplierName: "NATURA BISSE S.A.",
    supplierNif: "A08556677",
    baseEur: 100,
    vatRate: 21,
    vatEur: 21,
    irpfEur: null,
    totalEur: 121,
    vatProfile: "standard_21",
    vatLines: [{ rate: 21, baseEur: 100, vatEur: 21 }],
    linkedBbvaId: null,
    linkedBbvaIds: [],
    suggestedBbvaMatches: [],
    quarterKey: "2026-Q1",
    notes: null,
    filterScore: 100,
    createdAt: Date.UTC(2026, 2, 9, 12, 0, 0),
    updatedAt: Date.UTC(2026, 2, 9, 12, 0, 0),
  },
];

const DEFAULT_RECONCILIATION: AdminReconciliationOverviewResponse = {
  bbvaEntries: SAMPLE_BBVA,
  invoices: SAMPLE_INVOICES,
  suggestions: [
    {
      kind: "1_to_1",
      bbvaIds: ["bbva-1"],
      invoiceIds: ["inv-1"],
      bbvaTotalEur: 121,
      invoicesTotalEur: 121,
      diffEur: 0,
      score: 95,
      reason: "Proveedor coincide · Importe exacto",
      acceptDifference: false,
    },
  ],
  summary: {
    totalOperationalExpenses: 2,
    matchedCount: 1,
    partialCount: 0,
    unmatchedCount: 1,
    notRequiredCount: 0,
    unmatchedTotalEur: 121,
    partialMissingTotalEur: 0,
    coveragePct: 50,
    unlinkedInvoicesCount: 1,
    unlinkedInvoicesTotalEur: 121,
  },
};

const DEFAULT_BENEFITS: AdminBenefitsResponse = {
  centers: [
    {
      centerId: "salitre",
      label: "Salitre",
      directRevenueEur: 600,
      sharePct: 60,
      allocatedOnlineEur: 120,
      allocatedExpensesEur: -300,
      netProfitEur: 420,
    },
  ],
  totalPhysicalRevenueEur: 1000,
  totalOnlineRevenueEur: 200,
  totalExpensesEur: 500,
  totalNetProfitEur: 700,
};

const DEFAULT_PREVIEW: AdminQuarterPreviewResponse = {
  canPreview: true,
  preemittedCount: 1,
  relatedToUpdateIds: [],
  relatedToUpdateCount: 0,
  toEmitCount: 2,
  toEmitIds: ["c1", "c2"],
  allBillsCount: 3,
  allBillNumbers: ["14000001"],
  centersBreakdown: [
    { centerId: "salitre", label: "Salitre", cardEur: 500, cashEur: 130, newClientsCount: 4 },
  ],
  totals: { cardEur: 500, cashEur: 130, inputsEur: 630, newClientsCount: 4 },
  expensesByType: {
    socialSecurityEur: 300,
    salariesEur: 1000,
    taxesEur: 150,
    deductibleOutputsEur: 242,
  },
  vatSubjectEur: 320.66,
  vatPayableEur: 67.34,
  vatSummary: {
    repercutido: { grossEur: 630, baseEur: 520.66, vatEur: 109.34, refundsEur: 0 },
    soportado: {
      totalGrossEur: 242,
      totalBaseEur: 200,
      totalVatEur: 42,
      verifiedVatEur: 42,
      estimatedVatEur: 0,
      byProfile: [
        { profile: "standard_21", count: 1, grossEur: 242, baseEur: 200, vatEur: 42, irpfEur: 0 },
      ],
    },
    intraEuIsp: { count: 0, baseEur: 0, vatEur: 0 },
    carryOverCreditEur: 0,
    netVatPayableEur: 67.34,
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
    reconciliationCheck: { cashCardEur: 500, bbvaPosAndStripeEur: 500, diffEur: 0 },
  },
};

function createMockAdminClient() {
  const reconcileGroup = vi.fn().mockResolvedValue({ linkedPairs: 1 });
  const autoReconcile = vi.fn().mockResolvedValue({
    removedDuplicates: 2,
    linkedGroups: 3,
    reclassifiedCount: 1,
  });
  const supplierAnnualAudit = vi.fn().mockResolvedValue({
    year: 2026,
    summary: {
      totalSuppliers: 2,
      suppliersWithIssues: 1,
      missingInvoicesSuppliers: 1,
      missingInvoicesEur: 121,
      possibleOverpaymentSuppliers: 0,
      possibleOverpaymentEur: 0,
      invoicesWithoutPaymentSuppliers: 0,
      invoicesWithoutPaymentEur: 0,
    },
    aiAvailable: true,
    aiSummary: "Falta 1 factura de Natura Bisse por 121,00 €.",
    aiPriorityActions: ["Reclamar factura a Natura Bisse (121,00 €)"],
    aiError: null,
    suppliers: [
      {
        supplierKey: "nif:A08556677",
        supplierName: "NATURA BISSE S.A.",
        supplierNif: "A08556677",
        status: "missing_invoices",
        bbvaCount: 1,
        bbvaTotalEur: 121,
        invoicesCount: 0,
        invoicesTotalEur: 0,
        deltaEur: 121,
        unmatchedBbva: [
          {
            id: "bbva-1",
            date: Date.UTC(2026, 2, 10, 12, 0, 0),
            description: "Natura Bisse",
            amountEur: 121,
            partialMissingEur: null,
          },
        ],
        unlinkedInvoices: [],
        aiInsight: "Pago de marzo sin factura vinculada.",
      },
    ],
  });
  const unlinkReconciliationPair = vi.fn().mockResolvedValue({ linkedPairs: 0 });
  const updateBbvaTax = vi.fn().mockResolvedValue(SAMPLE_BBVA[0]);
  const reclassifyBbva = vi.fn().mockResolvedValue({ scanned: 1, updated: 0, detectedSalaries: 0 });
  const syncEmailInvoices = vi.fn().mockResolvedValue({
    runs: [],
    totalScanned: 5,
    totalImported: 2,
    totalSkippedDuplicate: 1,
    totalDiscardedNoise: 2,
    totalMissingAttachment: 0,
    importedInvoiceIds: ["inv-1", "inv-2"],
  });
  const extractSupplierInvoiceWithAi = vi.fn().mockResolvedValue(SAMPLE_INVOICES[0]);
  const updateSupplierInvoice = vi.fn().mockResolvedValue(SAMPLE_INVOICES[0]);

  const adminClient = {
    finance: {
      reconciliationOverview: { query: vi.fn().mockResolvedValue(DEFAULT_RECONCILIATION) },
      reconcileGroup: { mutate: reconcileGroup },
      autoReconcile: { mutate: autoReconcile },
      supplierAnnualAudit: { mutate: supplierAnnualAudit },
      unlinkReconciliationPair: { mutate: unlinkReconciliationPair },
      updateBbvaTax: { mutate: updateBbvaTax },
      reclassifyBbva: { mutate: reclassifyBbva },
      syncEmailInvoices: { mutate: syncEmailInvoices },
      extractSupplierInvoiceWithAi: { mutate: extractSupplierInvoiceWithAi },
      updateSupplierInvoice: { mutate: updateSupplierInvoice },
      bbvaList: { query: vi.fn().mockResolvedValue({ items: SAMPLE_BBVA }) },
      quarterPreview: { query: vi.fn().mockResolvedValue(DEFAULT_PREVIEW) },
      benefitsPreview: { query: vi.fn().mockResolvedValue(DEFAULT_BENEFITS) },
      generateBills: { mutate: vi.fn().mockResolvedValue({ created: 2 }) },
      setVatCarryOver: { mutate: vi.fn().mockResolvedValue({ ok: true }) },
    },
  } as unknown as AdminApiClient;

  return {
    adminClient,
    reconcileGroup,
    autoReconcile,
    reclassifyBbva,
    supplierAnnualAudit,
    updateBbvaTax,
    syncEmailInvoices,
    extractSupplierInvoiceWithAi,
    updateSupplierInvoice,
  };
}

describe("Redesigned Finanzas (3 sections + guided Conciliación)", () => {
  it("renders guided Conciliación, links suggestions in 1 click, and shows zero OCR wording", async () => {
    const mocks = createMockAdminClient();
    const screen = renderFinanceRouter(mocks.adminClient, "/finanzas/conciliacion");

    await expect.element(screen.getByText("1 de 2 gastos conciliados")).toBeVisible();
    await expect.element(screen.getByText("1 coincidencia lista para vincular")).toBeVisible();
    expect(document.body.textContent ?? "").not.toMatch(/\bOCR\b/i);

    await screen.getByRole("button", { name: "Vincular todas (1)" }).click();
    expect(mocks.reconcileGroup).toHaveBeenCalledWith({
      bbvaIds: ["bbva-1"],
      invoiceIds: ["inv-1"],
    });
  });

  it("supports 1-click No requiere factura, email sync, and invoice AI drawer", async () => {
    const mocks = createMockAdminClient();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(new Blob(["%PDF"]), { status: 200 }));

    try {
      const screen = renderFinanceRouter(mocks.adminClient, "/finanzas/conciliacion");
      await expect.element(screen.getByText("Natura Bisse", { exact: true })).toBeVisible();

      await screen.getByRole("button", { name: "Más acciones" }).click();
      await screen.getByRole("menuitem", { name: "Sincronizar emails" }).click();
      expect(mocks.syncEmailInvoices).toHaveBeenCalledTimes(1);
      await expect
        .element(
          screen.getByText(
            "Emails sincronizados (5 correos): 2 facturas guardadas y leídas con IA.",
          ),
        )
        .toBeVisible();
      expect(mocks.extractSupplierInvoiceWithAi).toHaveBeenCalledWith({ id: "inv-1" });
      expect(mocks.extractSupplierInvoiceWithAi).toHaveBeenCalledWith({ id: "inv-2" });

      await screen.getByRole("button", { name: "Más acciones" }).click();
      await screen.getByRole("menuitem", { name: "Recalcular reglas" }).click();
      expect(mocks.reclassifyBbva).toHaveBeenCalledTimes(1);

      await screen.getByRole("button", { name: "Conciliar", exact: true }).click();
      expect(mocks.autoReconcile).toHaveBeenCalledTimes(1);
      await expect
        .element(
          screen.getByText("Conciliación completada: 2 duplicados eliminados · 3 cruces vinculados."),
        )
        .toBeVisible();

      await screen.getByRole("button", { name: "No requiere factura" }).click();
      expect(mocks.updateBbvaTax).toHaveBeenCalledWith({
        id: "bbva-1",
        invoiceNotRequired: true,
      });

      await screen.getByRole("button", { name: "Ver PDF / Editar" }).click();
      await expect.element(screen.getByRole("dialog", { name: "Detalle de factura" })).toBeVisible();
      await screen.getByRole("button", { name: "Re-extraer con IA" }).click();
      expect(mocks.extractSupplierInvoiceWithAi).toHaveBeenCalledWith({ id: "inv-1" });
      await screen.getByRole("button", { name: "Cerrar" }).click();

      await screen.getByRole("button", { name: "Más acciones" }).click();
      await screen.getByRole("menuitem", { name: "Informe IA (anual)" }).click();
      await expect
        .element(screen.getByRole("dialog", { name: "Informe anual de proveedores" }))
        .toBeVisible();
      expect(mocks.supplierAnnualAudit).toHaveBeenCalledTimes(1);
      await expect
        .element(screen.getByText("Falta 1 factura de Natura Bisse por 121,00 €."))
        .toBeVisible();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("renders IVA y Facturas and unified Resumen pages cleanly", async () => {
    const mocks = createMockAdminClient();

    const ivaScreen = renderFinanceRouter(mocks.adminClient, "/finanzas/iva");
    await expect.element(ivaScreen.getByRole("heading", { name: "IVA y Facturas" })).toBeVisible();
    await expect.element(ivaScreen.getByText("Salitre")).toBeVisible();
    ivaScreen.unmount();

    const summaryScreen = renderFinanceRouter(mocks.adminClient, "/finanzas/resumen");
    await expect.element(summaryScreen.getByRole("heading", { name: "Resumen" })).toBeVisible();
    await expect
      .element(summaryScreen.getByRole("heading", { name: "Beneficios por centro" }))
      .toBeVisible();
    await expect
      .element(summaryScreen.getByRole("heading", { name: "Dónde va el dinero" }))
      .toBeVisible();
    await expect
      .element(summaryScreen.getByRole("button", { name: "Informe anual (PDF)" }))
      .toBeVisible();
  });

  it("redirects legacy /trimestres bookmarks to the 3 new Finanzas routes", async () => {
    const mocks = createMockAdminClient();

    const defaultRedirect = renderFinanceRouter(mocks.adminClient, "/trimestres");
    await expect.element(defaultRedirect.getByText("1 de 2 gastos conciliados")).toBeVisible();
    expect(defaultRedirect.history.get()).toContain("/finanzas/conciliacion");
    defaultRedirect.unmount();

    const summaryRedirect = renderFinanceRouter(mocks.adminClient, "/trimestres?tab=beneficios");
    await expect
      .element(summaryRedirect.getByRole("heading", { name: "Resumen" }))
      .toBeVisible();
    expect(summaryRedirect.history.get()).toContain("/finanzas/resumen");
  });

  it("allows combining multiple quarters with plain click and isolating one with double-click", async () => {
    const mocks = createMockAdminClient();
    const screen = renderFinanceRouter(mocks.adminClient, "/finanzas/conciliacion");

    const selector = screen.getByRole("group", { name: "Selector de trimestres" });
    const buttons = selector.getByRole("button");
    await expect.element(buttons.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect.element(buttons.nth(1)).toHaveAttribute("aria-pressed", "false");

    await buttons.nth(1).click();
    await expect.element(buttons.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect.element(buttons.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText("2 trimestres")).toBeVisible();

    await buttons.nth(1).dblClick();
    await expect.element(buttons.nth(0)).toHaveAttribute("aria-pressed", "false");
    await expect.element(buttons.nth(1)).toHaveAttribute("aria-pressed", "true");
  });
});
