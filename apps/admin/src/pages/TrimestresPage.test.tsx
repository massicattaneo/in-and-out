import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry } from "@in-and-out/domain";
import { render } from "vitest-browser-solid";
import { describe, expect, it, vi } from "vitest";
import { TrimestresPage } from "./TrimestresPage";

function createMockAdminClient(entries: AdminBbvaEntry[]) {
  const bbvaListQuery = vi.fn(async () => ({ items: entries }));
  const adminClient = {
    finance: {
      bbvaList: {
        query: bbvaListQuery,
      },
    },
  } as unknown as AdminApiClient;

  return { adminClient, bbvaListQuery };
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
    const quarterButtons = screen.getByRole("group", { name: "Selector de trimestres" }).getByRole("button");
    await quarterButtons.nth(2).click();
    await expect.element(screen.getByText("2 trimestres · Modo consulta")).toBeVisible();
    expect(bbvaListQuery.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
