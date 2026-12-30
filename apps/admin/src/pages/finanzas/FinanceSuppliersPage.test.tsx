import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminListSuppliersResponse,
  AdminMissingInvoiceGroupsResponse,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { FinanceSuppliersPage } from "./FinanceSuppliersPage";

const SAMPLE_SUPPLIERS: AdminListSuppliersResponse = {
  aiAvailable: true,
  replyToEmail: "facturas@inandoutbelleza.es",
  items: [
    {
      id: "sup-1",
      supplierKey: "nif:A08556677",
      name: "Natura Bissé S.A.",
      nif: "A08556677",
      aliases: ["NATURA BISSE"],
      billingEmail: "facturas@naturabisse.com",
      phone: "+34 935 910 230",
      whatsapp: "+34612345678",
      website: "https://www.naturabisse.com",
      preferredChannel: "email",
      notes: null,
      contactSource: "invoice_ai",
      manualLockedFields: [],
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      pendingBbvaCount: 1,
      pendingMissingEur: 121,
      totalInvoicesCount: 4,
      lastRequestedAt: null,
      requestCount: 0,
    },
    {
      id: "sup-2",
      supplierKey: "name:amazon",
      name: "Amazon Business",
      nif: null,
      aliases: ["AMAZON EU"],
      billingEmail: null,
      phone: null,
      whatsapp: null,
      website: "https://www.dimaco.es",
      preferredChannel: "manual",
      notes: "Descargar del portal",
      contactSource: "email_header",
      manualLockedFields: [],
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      pendingBbvaCount: 0,
      pendingMissingEur: 0,
      totalInvoicesCount: 2,
      lastRequestedAt: null,
      requestCount: 0,
    },
  ],
};

const SAMPLE_MISSING_GROUPS: AdminMissingInvoiceGroupsResponse = {
  replyToEmail: "facturas@inandoutbelleza.es",
  smtpConfigured: true,
  aiAvailable: true,
  groups: [
    {
      supplierKey: "nif:A08556677",
      supplierId: "sup-1",
      supplierName: "Natura Bissé S.A.",
      supplierNif: "A08556677",
      billingEmail: "facturas@naturabisse.com",
      phone: "+34 935 910 230",
      whatsapp: "+34612345678",
      website: "https://www.naturabisse.com",
      preferredChannel: "email",
      notes: null,
      contactSource: "invoice_ai",
      bbvaItems: [
        {
          id: "bbva-1",
          date: Date.UTC(2026, 2, 10, 12, 0, 0),
          description: "TRANSFERENCIA NATURA BISSE",
          amountEur: 121,
          missingEur: 121,
          isPartial: false,
          invoiceRequestCount: 0,
          lastInvoiceRequestedAt: null,
          lastInvoiceRequestedTo: null,
          lastInvoiceRequestChannel: null,
        },
      ],
      totalMissingEur: 121,
      requestCount: 0,
      lastRequestedAt: null,
      lastRequestedTo: null,
      lastRequestChannel: null,
    },
  ],
};

function createMockAdminClient() {
  let savedSupplierName = SAMPLE_SUPPLIERS.items[0]!.name;
  const enrichFromInvoices = vi.fn().mockResolvedValue({
    supplier: SAMPLE_SUPPLIERS.items[0],
    foundFields: ["billingEmail"],
    scannedInvoicesCount: 2,
    scannedPdfsCount: 1,
  });
  const upsert = vi.fn().mockImplementation(async (input: { name: string; billingEmail?: string | null }) => {
    savedSupplierName = input.name;
    return {
      ...SAMPLE_SUPPLIERS.items[0],
      name: input.name,
      billingEmail: input.billingEmail ?? "nuevo@naturabisse.com",
    };
  });
  const sendRequest = vi.fn().mockResolvedValue({
    request: {
      id: "req-1",
      supplierKey: "nif:A08556677",
      supplierId: "sup-1",
      supplierName: "Natura Bissé S.A.",
      channel: "email",
      recipient: "facturas@naturabisse.com",
      subject: "Solicitud",
      bodyText: "Hola",
      bbvaEntryIds: ["bbva-1"],
      totalMissingEur: 121,
      reminderNumber: 1,
      sentAt: Date.now(),
      sentByEmail: "admin@inandoutbelleza.es",
    },
    supplier: SAMPLE_SUPPLIERS.items[0],
  });

  const adminClient = {
    finance: {
      suppliers: {
        list: { query: vi.fn().mockResolvedValue(SAMPLE_SUPPLIERS) },
        upsert: { mutate: upsert },
        delete: { mutate: vi.fn().mockResolvedValue({ deleted: true }) },
        syncFromHistory: {
          mutate: vi.fn().mockResolvedValue({ createdCount: 1, updatedCount: 0, totalSuppliers: 2 }),
        },
        enrichFromInvoices: { mutate: enrichFromInvoices },
        missingGroups: {
          query: vi.fn().mockImplementation(async () => ({
            ...SAMPLE_MISSING_GROUPS,
            groups: SAMPLE_MISSING_GROUPS.groups.map((g, i) =>
              i === 0 ? { ...g, supplierName: savedSupplierName } : g,
            ),
          })),
        },
        sendRequest: { mutate: sendRequest },
        sendRequestsBatch: { mutate: vi.fn() },
        requestHistory: { query: vi.fn().mockResolvedValue({ items: [] }) },
      },
    },
  } as unknown as AdminApiClient;

  return { adminClient, enrichFromInvoices, upsert, sendRequest };
}

describe("FinanceSuppliersPage & InvoiceRequestModal", () => {
  it("renders suppliers directory, triggers web AI enrichment, and sends a missing invoice request", async () => {
    const mocks = createMockAdminClient();
    const history = createMemoryHistory();
    history.set({ value: "/finanzas/proveedores" });

    const screen = render(() => (
      <MemoryRouter history={history}>
        <Route
          path="/finanzas/proveedores"
          component={() => <FinanceSuppliersPage adminClient={mocks.adminClient} />}
        />
      </MemoryRouter>
    ));

    await expect.element(screen.getByText("Natura Bissé S.A.")).toBeVisible();
    await expect.element(screen.getByText("facturas@naturabisse.com")).toBeVisible();
    await expect.element(screen.getByText("www.dimaco.es ↗")).toBeVisible();

    await screen.getByRole("button", { name: "De facturas" }).first().click();
    await expect.poll(() => mocks.enrichFromInvoices.mock.calls.length).toBe(1);

    await screen.getByRole("button", { name: "Pedir" }).click();
    await expect.element(screen.getByText("Solicitar facturas faltantes")).toBeVisible();

    const nameInput = screen.getByLabelText("Nombre del proveedor");
    await nameInput.fill("Natura Bissé International S.A.");
    await screen.getByRole("button", { name: "Guardar proveedor" }).click();
    await expect.poll(() => mocks.upsert.mock.calls.length).toBe(1);
    expect(mocks.upsert.mock.calls[0]?.[0]).toMatchObject({
      id: "sup-1",
      name: "Natura Bissé International S.A.",
    });
    await expect.element(screen.getByText("Datos del proveedor guardados.")).toBeVisible();

    await screen.getByRole("button", { name: "Copiar texto" }).click();
    expect(mocks.sendRequest).not.toHaveBeenCalled();

    await screen.getByRole("button", { name: "Marcar como solicitada ✓" }).click();
    await expect.poll(() => mocks.sendRequest.mock.calls.length).toBe(1);
    expect(mocks.sendRequest.mock.calls[0]?.[0]).toMatchObject({
      supplierKey: "nif:A08556677",
      supplierName: "Natura Bissé International S.A.",
      channel: "copied",
      bbvaEntryIds: ["bbva-1"],
    });

    await screen.getByRole("button", { name: "Enviar email" }).click();
    await expect.poll(() => mocks.sendRequest.mock.calls.length).toBe(2);
    expect(mocks.sendRequest.mock.calls[1]?.[0]).toMatchObject({
      supplierKey: "nif:A08556677",
      supplierName: "Natura Bissé International S.A.",
      channel: "email",
      recipient: "facturas@naturabisse.com",
      bbvaEntryIds: ["bbva-1"],
    });
  });
});
