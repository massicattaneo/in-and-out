import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminBbvaEntry,
  AdminBenefitsResponse,
  AdminQuarterComparisonResponse,
  AdminQuarterPreviewResponse,
} from "@in-and-out/domain";
import { render } from "vitest-browser-solid";
import { describe, expect, it, vi } from "vitest";
import { TrimestresPage } from "./TrimestresPage";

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

const DEFAULT_COMPARISON: AdminQuarterComparisonResponse = {
  year: 2026,
  previousYear: 2025,
  quarter: 2,
  months: [
    {
      title: "Abril",
      rows: [
        {
          centerId: "salitre",
          label: "Salitre",
          currentEur: 1200,
          previousEur: 1000,
          deltaEur: 200,
          deltaPct: 20,
        },
      ],
      totalCurrentEur: 1200,
      totalPreviousEur: 1000,
      totalDeltaEur: 200,
      totalDeltaPct: 20,
    },
  ],
  quarterTotal: {
    title: "Total 2T",
    rows: [
      {
        centerId: "salitre",
        label: "Salitre",
        currentEur: 1200,
        previousEur: 1000,
        deltaEur: 200,
        deltaPct: 20,
      },
    ],
    totalCurrentEur: 1200,
    totalPreviousEur: 1000,
    totalDeltaEur: 200,
    totalDeltaPct: 20,
  },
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
    deductibleOutputsEur: 530,
  },
  vatSubjectEur: 100,
  vatPayableEur: 21,
};

function createMockAdminClient(
  entries: AdminBbvaEntry[],
  preview: AdminQuarterPreviewResponse = DEFAULT_PREVIEW,
) {
  const bbvaListQuery = vi.fn(async () => ({ items: entries }));
  const quarterPreviewQuery = vi.fn(async () => preview);
  const generateBillsMutate = vi.fn(async () => ({ updatedEntries: 2, generatedBills: 2 }));
  const benefitsPreviewQuery = vi.fn(async () => DEFAULT_BENEFITS);
  const quarterComparisonQuery = vi.fn(async () => DEFAULT_COMPARISON);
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
      quarterComparison: {
        query: quarterComparisonQuery,
      },
    },
  } as unknown as AdminApiClient;

  return {
    adminClient,
    bbvaListQuery,
    quarterPreviewQuery,
    generateBillsMutate,
    benefitsPreviewQuery,
    quarterComparisonQuery,
  };
}

describe("TrimestresPage (Milestone 1)", () => {
  it("renders BBVA expenses, supports text/type filtering, multi-quarter selection, and marking", async () => {
    const entries: AdminBbvaEntry[] = [
      {
        id: "bbva-1",
        date: new Date(2026, 3, 7).getTime(),
        description: "PA CON TARJETA AMAZON SPAIN",
        amount: -89.9,
        type: "credit-card-payment",
        user: null,
      },
      {
        id: "bbva-2",
        date: new Date(2026, 3, 10).getTime(),
        description: "TRANSFERENCIAS PROVEEDOR COSMETICA",
        amount: -320,
        type: "wire-payment",
        user: null,
      },
      {
        id: "bbva-3",
        date: new Date(2026, 3, 12).getTime(),
        description: "PAGO NOMINA ABRIL",
        amount: -1400,
        type: "salary-payment",
        user: null,
      },
      {
        id: "bbva-4",
        date: new Date(2026, 3, 15).getTime(),
        description: "INGRESO EN EFECTIVO SALITRE",
        amount: 500,
        type: "cash-deposit",
        user: null,
      },
    ];

    const { adminClient, bbvaListQuery } = createMockAdminClient(entries);

    const screen = render(() => (
      <TrimestresPage
        adminClient={adminClient}
        apiBaseUrl="http://localhost:4000"
        getBearerToken={() => "test-token"}
      />
    ));

    await expect.element(screen.getByRole("heading", { name: "Trimestres y BBVA" })).toBeVisible();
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

    // Marking checkbox updates Marcados badge
    await screen.getByRole("checkbox").click();
    await expect.element(screen.getByText("Marcados: 1")).toBeVisible();

    // Selecting a second quarter switches to multi-quarter mode and triggers reload
    const quarterButtons = screen
      .getByRole("group", { name: "Selector de trimestres" })
      .getByRole("button");
    await quarterButtons.nth(2).click();
    await expect.element(screen.getByText("2 trimestres · Modo consulta")).toBeVisible();
    expect(bbvaListQuery.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("renders Facturas tab with VAT breakdown and confirms batch bill generation", async () => {
    const { adminClient, generateBillsMutate } = createMockAdminClient([]);

    const screen = render(() => (
      <TrimestresPage
        adminClient={adminClient}
        apiBaseUrl="http://localhost:4000"
        getBearerToken={() => "test-token"}
      />
    ));

    await screen.getByRole("tab", { name: "Facturas" }).click();
    await expect.element(screen.getByText("Salitre")).toBeVisible();
    await expect.element(screen.getByText("Facturas pendientes de emitir")).toBeVisible();

    await screen.getByRole("button", { name: "Generar facturas" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Confirmar generación de facturas" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Sí, generar facturas" }).click();
    expect(generateBillsMutate).toHaveBeenCalledWith({ ids: ["c1", "c2"] });
  });

  it("renders Beneficios and Compara tabs with interactive filters", async () => {
    const { adminClient, benefitsPreviewQuery, quarterComparisonQuery } = createMockAdminClient([]);

    const screen = render(() => (
      <TrimestresPage
        adminClient={adminClient}
        apiBaseUrl="http://localhost:4000"
        getBearerToken={() => "test-token"}
      />
    ));

    // Beneficios tab
    await screen.getByRole("tab", { name: "Beneficios" }).click();
    await expect.element(screen.getByText("60,0% peso")).toBeVisible();
    await screen.getByLabelText("Solo facturas emitidas").click();
    expect(benefitsPreviewQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlyEmitted: true }),
    );

    // Compara tab
    await screen.getByRole("tab", { name: "Compara" }).click();
    await expect.element(screen.getByText("Total 2T")).toBeVisible();
    await expect.element(screen.getByText("Abril")).toBeVisible();
    await screen.getByRole("button", { name: "1T (Ene–Mar)" }).click();
    expect(quarterComparisonQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ quarter: 1 }),
    );
  });
});
