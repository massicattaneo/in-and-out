import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminBenefitsResponse,
  AdminEmailSyncStatusResponse,
  AdminListSupplierInvoicesResponse,
  AdminQuarterPreviewResponse,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { render } from "vitest-browser-solid";
import { describe, expect, it, vi } from "vitest";
import { TrimestresPage } from "./TrimestresPage";
import { FinanceBbvaPage } from "./finanzas/FinanceBbvaPage";
import { FinanceBenefitsPage } from "./finanzas/FinanceBenefitsPage";
import { FinanceExpensesBreakdownPage } from "./finanzas/FinanceExpensesBreakdownPage";
import { FinanceIvaPage } from "./finanzas/FinanceIvaPage";
import { FinanceReceivedInvoicesPage } from "./finanzas/FinanceReceivedInvoicesPage";

function renderFinanceRouter(adminClient: AdminApiClient, initialUrl = "/finanzas/bbva") {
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
        <Route path="/finanzas/bbva" component={() => <FinanceBbvaPage {...sharedProps} />} />
        <Route path="/finanzas/iva" component={() => <FinanceIvaPage {...sharedProps} />} />
        <Route
          path="/finanzas/recibidas"
          component={() => <FinanceReceivedInvoicesPage {...sharedProps} />}
        />
        <Route
          path="/finanzas/gastos"
          component={() => <FinanceExpensesBreakdownPage {...sharedProps} />}
        />
        <Route
          path="/finanzas/beneficios"
          component={() => <FinanceBenefitsPage {...sharedProps} />}
        />
      </MemoryRouter>
    )),
  };
}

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
    repercutido: {
      grossEur: 630,
      baseEur: 520.66,
      vatEur: 109.34,
      refundsEur: 0,
    },
    soportado: {
      totalGrossEur: 242,
      totalBaseEur: 200,
      totalVatEur: 42,
      verifiedVatEur: 42,
      estimatedVatEur: 0,
      byProfile: [
        {
          profile: "standard_21",
          count: 1,
          grossEur: 242,
          baseEur: 200,
          vatEur: 42,
          irpfEur: 0,
        },
      ],
    },
    intraEuIsp: {
      count: 0,
      baseEur: 0,
      vatEur: 0,
    },
    carryOverCreditEur: 0,
    netVatPayableEur: 67.34,
    isCredit: false,
    coverage: {
      totalExpensesCount: 1,
      verifiedCount: 1,
      invoiceLinkedCount: 0,
      ruleMatchedCount: 0,
      estimatedCount: 0,
      coveragePct: 100,
    },
    withholdingsInfo: {
      rentIrpf115Eur: 190,
      professionalIrpf111Eur: 0,
    },
    reconciliationCheck: {
      cashCardEur: 500,
      bbvaPosAndStripeEur: 500,
      diffEur: 0,
    },
  },
};

function makeBbvaFixture(
  partial: Pick<AdminBbvaEntry, "id" | "date" | "description" | "amount" | "type"> &
    Partial<AdminBbvaEntry>,
): AdminBbvaEntry {
  return {
    user: null,
    reconciled: false,
    vatProfile: partial.amount < 0 ? "standard_21" : "exempt_0",
    vatSource: "default",
    vatBaseEur: partial.amount < 0 ? Math.round((Math.abs(partial.amount) / 1.21) * 100) / 100 : 0,
    vatAmountEur:
      partial.amount < 0
        ? Math.round((Math.abs(partial.amount) - Math.abs(partial.amount) / 1.21) * 100) / 100
        : 0,
    irpfAmountEur: 0,
    customBaseEur: null,
    customVatEur: null,
    supplierNote: null,
    matchedRuleId: null,
    linkedInvoiceId: null,
    linkedInvoiceIds: [],
    invoiceNotRequired: false,
    invoiceMatchStatus: partial.amount < 0 ? "unmatched" : "not_required",
    linkedInvoicesTotalEur: 0,
    vatLines: [],
    expenseCategory: partial.type === "salary-payment" ? "personal" : "otros",
    expenseCategorySource: partial.type === "salary-payment" ? "rule" : "default",
    supplierName: partial.description.replace(/^(PA CON TARJETA|TRANSFERENCIAS?,?)\s*/i, ""),
    ...partial,
  };
}

function createMockAdminClient(
  entries: AdminBbvaEntry[],
  preview: AdminQuarterPreviewResponse = DEFAULT_PREVIEW,
) {
  let currentEntries = [...entries];
  const bbvaListQuery = vi.fn(async () => ({ items: currentEntries }));
  const quarterPreviewQuery = vi.fn(async () => preview);
  const generateBillsMutate = vi.fn(async () => ({ updatedEntries: 2, generatedBills: 2 }));
  const benefitsPreviewQuery = vi.fn(async () => DEFAULT_BENEFITS);
  const updateBbvaTaxMutate = vi.fn(async (input: { id: string; reconciled?: boolean }) => {
    const existing = currentEntries.find((e) => e.id === input.id)!;
    const updated: AdminBbvaEntry = {
      ...existing,
      reconciled: input.reconciled ?? existing.reconciled,
    };
    currentEntries = currentEntries.map((e) => (e.id === updated.id ? updated : e));
    return updated;
  });
  const vatRulesListQuery = vi.fn(async () => ({ rules: [] }));
  const upsertVatRuleMutate = vi.fn(async () => ({
    id: "rule-1",
    pattern: "AMAZON",
    vatProfile: "standard_21" as const,
    label: "Amazon",
    isBuiltin: false,
    priority: 50,
  }));
  const deleteVatRuleMutate = vi.fn(async () => ({ deleted: true }));
  const reclassifyBbvaMutate = vi.fn(async () => ({
    scanned: currentEntries.length,
    updated: 1,
    detectedSalaries: 1,
  }));
  const updateQuarterTaxSettingsMutate = vi.fn(async () => ({
    quarterKey: "2026-Q2",
    carryOverVatCreditEur: 25,
    notes: "",
  }));
  const emailSyncStatusQuery = vi.fn(async (): Promise<AdminEmailSyncStatusResponse> => ({
    mailboxes: [
      {
        mailbox: "facturas",
        configured: true,
        userEmail: "facturas@inandoutbelleza.com",
        lastRun: null,
      },
      {
        mailbox: "info",
        configured: true,
        userEmail: "info@inandoutbelleza.com",
        lastRun: null,
      },
    ],
    aiFallbackEnabled: false,
    aiAvailable: true,
  }));
  const syncEmailInvoicesMutate = vi.fn(async () => ({
    runs: [],
    totalScanned: 12,
    totalImported: 3,
    totalSkippedDuplicate: 7,
    totalDiscardedNoise: 2,
    totalMissingAttachment: 0,
  }));
  const listSupplierInvoicesQuery = vi.fn(async (): Promise<AdminListSupplierInvoicesResponse> => ({
    items: [
      {
        id: "inv-1",
        mailbox: "facturas",
        imapUid: 101,
        messageId: "<m1@natura.es>",
        emailDateMs: new Date(2026, 3, 10).getTime(),
        fromName: "Natura Bissé",
        fromEmail: "facturas@naturabisse.com",
        subject: "Factura FV-2026-001",
        fileId: null,
        fileName: null,
        mimeType: null,
        sha256: null,
        pageCount: null,
        status: "pending_review",
        extractionStatus: "parsed",
        invoiceDateMs: new Date(2026, 3, 10).getTime(),
        invoiceNumber: "FV-2026-001",
        supplierName: "NATURA BISSE S.A.",
        supplierNif: "A08620787",
        baseEur: 100,
        vatRate: 21,
        vatEur: 21,
        irpfEur: 0,
        totalEur: 121,
        vatProfile: "standard_21",
        vatLines: [{ rate: 21, baseEur: 100, vatEur: 21 }],
        linkedBbvaId: null,
        linkedBbvaIds: [],
        suggestedBbvaMatches: [
          {
            bbvaId: "bbva-1",
            date: new Date(2026, 3, 11).getTime(),
            description: "ADEUDO NATURA BISSE",
            amount: -121,
            score: 95,
            reason: "Importe exacto · Proveedor coincide",
          },
        ],
        quarterKey: "2026-Q2",
        notes: null,
        filterScore: 100,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ],
    counts: {
      all: 1,
      pendingReview: 1,
      confirmed: 0,
      unlinked: 1,
      missingAttachment: 0,
      discarded: 0,
    },
  }));
  const updateSupplierInvoiceMutate = vi.fn(async () => ({}));
  const extractSupplierInvoiceWithAiMutate = vi.fn(async () => ({}));

  const adminClient = {
    finance: {
      bbvaList: {
        query: bbvaListQuery,
      },
      quarterPreview: {
        query: quarterPreviewQuery,
      },
      generateBills: {
        mutate: generateBillsMutate,
      },
      benefitsPreview: {
        query: benefitsPreviewQuery,
      },
      updateBbvaTax: {
        mutate: updateBbvaTaxMutate,
      },
      reclassifyBbva: {
        mutate: reclassifyBbvaMutate,
      },
      vatRulesList: {
        query: vatRulesListQuery,
      },
      upsertVatRule: {
        mutate: upsertVatRuleMutate,
      },
      deleteVatRule: {
        mutate: deleteVatRuleMutate,
      },
      updateQuarterTaxSettings: {
        mutate: updateQuarterTaxSettingsMutate,
      },
      emailSyncStatus: {
        query: emailSyncStatusQuery,
      },
      syncEmailInvoices: {
        mutate: syncEmailInvoicesMutate,
      },
      listSupplierInvoices: {
        query: listSupplierInvoicesQuery,
      },
      updateSupplierInvoice: {
        mutate: updateSupplierInvoiceMutate,
      },
      extractSupplierInvoiceWithAi: {
        mutate: extractSupplierInvoiceWithAiMutate,
      },
    },
  } as unknown as AdminApiClient;

  return {
    adminClient,
    bbvaListQuery,
    quarterPreviewQuery,
    generateBillsMutate,
    benefitsPreviewQuery,
    updateBbvaTaxMutate,
    vatRulesListQuery,
    upsertVatRuleMutate,
    reclassifyBbvaMutate,
    updateQuarterTaxSettingsMutate,
    syncEmailInvoicesMutate,
    updateSupplierInvoiceMutate,
    extractSupplierInvoiceWithAiMutate,
  };
}

describe("TrimestresPage (Milestone 1)", () => {
  it("renders BBVA expenses, supports text/type filtering, multi-quarter selection, and persisted marking", async () => {
    const entries: AdminBbvaEntry[] = [
      makeBbvaFixture({
        id: "bbva-1",
        date: new Date(2026, 3, 7).getTime(),
        description: "PA CON TARJETA AMAZON SPAIN",
        amount: -89.9,
        type: "credit-card-payment",
      }),
      makeBbvaFixture({
        id: "bbva-2",
        date: new Date(2026, 3, 10).getTime(),
        description: "TRANSFERENCIAS PROVEEDOR COSMETICA",
        amount: -320,
        type: "wire-payment",
      }),
      makeBbvaFixture({
        id: "bbva-3",
        date: new Date(2026, 3, 12).getTime(),
        description: "PAGO NOMINA ABRIL",
        amount: -1400,
        type: "salary-payment",
        vatProfile: "exempt_0",
        vatAmountEur: 0,
      }),
      makeBbvaFixture({
        id: "bbva-4",
        date: new Date(2026, 3, 15).getTime(),
        description: "INGRESO EN EFECTIVO SALITRE",
        amount: 500,
        type: "cash-deposit",
      }),
    ];

    const { adminClient, bbvaListQuery, updateBbvaTaxMutate, reclassifyBbvaMutate } =
      createMockAdminClient(entries);

    const screen = renderFinanceRouter(adminClient, "/finanzas/bbva");

    await expect
      .element(screen.getByRole("heading", { name: "Gastos BBVA", exact: true }))
      .toBeVisible();
    await expect.element(screen.getByText("1 trimestre · Emisión habilitada")).toBeVisible();

    // Default expense types include credit-card-payment and wire-payment, excluding salary-payment and positive deposits
    await expect.element(screen.getByText("PA CON TARJETA AMAZON SPAIN")).toBeVisible();
    await expect.element(screen.getByText("TRANSFERENCIAS PROVEEDOR COSMETICA")).toBeVisible();
    await expect.element(screen.getByText("PAGO NOMINA ABRIL")).not.toBeInTheDocument();
    await expect.element(screen.getByText("INGRESO EN EFECTIVO SALITRE")).not.toBeInTheDocument();

    // Enabling Nómina filter reveals salary entry
    await screen.getByRole("button", { name: "Nómina" }).click();
    await expect.element(screen.getByText("PAGO NOMINA ABRIL")).toBeVisible();

    // Filtering by text narrows results
    await screen.getByLabelText("Filtrar gastos BBVA").fill("amazon");
    await expect.element(screen.getByText("PA CON TARJETA AMAZON SPAIN")).toBeVisible();
    await expect.element(screen.getByText("PAGO NOMINA ABRIL")).not.toBeInTheDocument();

    // Marking checkbox persists via updateBbvaTax and updates Marcados badge
    await screen.getByRole("checkbox").click();
    expect(updateBbvaTaxMutate).toHaveBeenCalledWith({ id: "bbva-1", reconciled: true });
    await expect.element(screen.getByText("Marcados: 1")).toBeVisible();

    // Clicking Recalcular triggers reclassifyBbva and shows status summary
    await screen.getByRole("button", { name: "Recalcular" }).click();
    expect(reclassifyBbvaMutate).toHaveBeenCalledTimes(1);
    await expect
      .element(screen.getByText("Recalculados 1 de 4 movimientos (1 detectados como nómina)."))
      .toBeVisible();

    // Selecting a second quarter switches to multi-quarter mode and triggers reload
    const quarterButtons = screen
      .getByRole("group", { name: "Selector de trimestres" })
      .getByRole("button");
    await quarterButtons.nth(2).click();
    await expect.element(screen.getByText("2 trimestres · Modo consulta")).toBeVisible();
    expect(bbvaListQuery.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("renders Facturas e IVA page with VAT breakdown and confirms batch bill generation", async () => {
    const { adminClient, generateBillsMutate } = createMockAdminClient([]);

    const screen = renderFinanceRouter(adminClient, "/finanzas/iva");

    await expect.element(screen.getByText("Salitre")).toBeVisible();
    await expect.element(screen.getByText("Liquidación IVA (Modelo 303)")).toBeVisible();
    await expect.element(screen.getByText("Retención IRPF Alquileres (Mod. 115)")).toBeVisible();
    await expect.element(screen.getByText("Facturas pendientes de emitir")).toBeVisible();

    await screen.getByRole("button", { name: "Generar facturas" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Confirmar generación de facturas" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Sí, generar facturas" }).click();
    expect(generateBillsMutate).toHaveBeenCalledWith({ ids: ["c1", "c2"] });
  });

  it("renders Beneficios page with interactive filters", async () => {
    const { adminClient, benefitsPreviewQuery } = createMockAdminClient([]);

    const screen = renderFinanceRouter(adminClient, "/finanzas/beneficios");

    await expect.element(screen.getByText("60,0% peso")).toBeVisible();
    await screen.getByLabelText("Solo facturas emitidas").click();
    expect(benefitsPreviewQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlyEmitted: true }),
    );
  });

  it("redirects legacy /trimestres URLs and navigates between dedicated Finanzas pages", async () => {
    const entries: AdminBbvaEntry[] = [
      makeBbvaFixture({
        id: "bbva-1",
        date: new Date(2026, 3, 7).getTime(),
        description: "PA CON TARJETA AMAZON SPAIN",
        amount: -89.9,
        type: "credit-card-payment",
      }),
      makeBbvaFixture({
        id: "bbva-3",
        date: new Date(2026, 3, 12).getTime(),
        description: "PAGO NOMINA ABRIL",
        amount: -1400,
        type: "salary-payment",
        vatProfile: "exempt_0",
        vatAmountEur: 0,
      }),
    ];

    const { adminClient } = createMockAdminClient(entries);
    const screen = renderFinanceRouter(adminClient, "/trimestres?types=salary-payment&vat=zero");

    // Redirects /trimestres to /finanzas/bbva preserving filters
    await expect.element(screen.getByText("PAGO NOMINA ABRIL")).toBeVisible();
    await expect.element(screen.getByText("PA CON TARJETA AMAZON SPAIN")).not.toBeInTheDocument();
    expect(screen.history.get()).toContain("/finanzas/bbva");

    // Navigating to Dónde va el dinero shows full-width breakdown
    await screen.getByRole("link", { name: "Dónde va el dinero" }).click();
    expect(screen.history.get()).toContain("/finanzas/gastos");
    await expect.element(screen.getByText("¿Dónde va el dinero?")).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Por tipo de gasto" })).toBeVisible();
  });

  it("renders Facturas recibidas full-width page, syncs emails, and links suggested BBVA expense", async () => {
    const { adminClient, syncEmailInvoicesMutate, updateSupplierInvoiceMutate } =
      createMockAdminClient([]);
    const screen = renderFinanceRouter(adminClient, "/finanzas/recibidas");

    await expect.element(screen.getByText("Facturas recibidas (Email)")).toBeVisible();
    await expect.element(screen.getByText("facturas@ conectada")).toBeVisible();
    await expect.element(screen.getByText("info@ conectada")).toBeVisible();
    await expect.element(screen.getByText("NATURA BISSE S.A.")).toBeVisible();

    await screen.getByRole("button", { name: "Sincronizar correos" }).click();
    expect(syncEmailInvoicesMutate).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText(/3 importadas/)).toBeVisible();

    await screen.getByText("NATURA BISSE S.A.").click();
    await expect.element(screen.getByText("ADEUDO NATURA BISSE")).toBeVisible();
    await screen.getByRole("button", { name: "Vincular", exact: true }).click();
    expect(updateSupplierInvoiceMutate).toHaveBeenCalledWith({
      id: "inv-1",
      linkedBbvaId: "bbva-1",
    });
  });

  it("uploads multiple invoice files from Subir facturas and reports partial errors", async () => {
    const { adminClient } = createMockAdminClient([]);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const formData = init?.body as FormData | undefined;
      const file = formData?.get("file") as File | null;
      if (file?.name === "corrupta.pdf") {
        return new Response(JSON.stringify({ error: "PDF dañado." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: `created-${file?.name ?? "file"}`,
          fileName: file?.name ?? "factura.pdf",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });

    try {
      const screen = renderFinanceRouter(adminClient, "/finanzas/recibidas");
      await expect.element(screen.getByText("Subir facturas")).toBeVisible();

      const fileInput = screen.getByLabelText("Subir facturas").element() as HTMLInputElement;
      expect(fileInput.multiple).toBe(true);

      const dt = new DataTransfer();
      dt.items.add(new File(["%PDF-1"], "factura-1.pdf", { type: "application/pdf" }));
      dt.items.add(new File(["bad"], "corrupta.pdf", { type: "application/pdf" }));
      dt.items.add(new File(["%PDF-2"], "factura-2.pdf", { type: "application/pdf" }));
      Object.defineProperty(fileInput, "files", { value: dt.files, configurable: true });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));

      await expect
        .element(
          screen.getByText("Subida completada con errores: 2 de 3 facturas subidas · 1 con error."),
        )
        .toBeVisible();
      await expect.element(screen.getByText("corrupta.pdf: PDF dañado.")).toBeVisible();
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
