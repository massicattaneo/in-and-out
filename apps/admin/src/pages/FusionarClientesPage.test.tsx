import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminClientMergeExecuteOutput,
  AdminClientMergePreviewOutput,
  AdminFindDuplicateClientsOutput,
  AdminMergeClientCandidate,
} from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { FusionarClientesPage } from "./FusionarClientesPage";

const CLIENT_MAIN: AdminMergeClientCandidate = {
  id: "650000000000000000000001",
  name: "Laura",
  surname: "Gómez",
  email: "laura@example.es",
  tel: "611222333",
  active: true,
  created: Date.UTC(2023, 0, 10),
  lastVisited: Date.UTC(2026, 4, 1),
  notes: "VIP",
  visitsCount: 12,
  activeOnlineSessionsCount: 1,
  lastOnlineSessionAt: Date.UTC(2026, 11, 29, 9, 50),
};

const CLIENT_DUP_1: AdminMergeClientCandidate = {
  id: "650000000000000000000002",
  name: "Laura",
  surname: "Gomez",
  email: "laura.old@example.es",
  tel: "",
  active: false,
  created: Date.UTC(2022, 5, 1),
  lastVisited: Date.UTC(2024, 2, 15),
  notes: "Prefiere tardes",
  visitsCount: 2,
  activeOnlineSessionsCount: 1,
  lastOnlineSessionAt: Date.UTC(2026, 11, 29, 8, 0),
};

const CLIENT_DUP_2: AdminMergeClientCandidate = {
  id: "650000000000000000000003",
  name: "Laura",
  surname: "Gómez",
  email: "",
  tel: "611222333",
  active: false,
  created: Date.UTC(2021, 3, 1),
  lastVisited: Date.UTC(2023, 1, 10),
  notes: "",
  visitsCount: 1,
  activeOnlineSessionsCount: 0,
  lastOnlineSessionAt: null,
};

const ALL_CLIENTS = new Map<string, AdminMergeClientCandidate>([
  [CLIENT_MAIN.id, CLIENT_MAIN],
  [CLIENT_DUP_1.id, CLIENT_DUP_1],
  [CLIENT_DUP_2.id, CLIENT_DUP_2],
]);

function createMockAdminClient() {
  const findDuplicateClients = vi.fn(
    async (input?: { mode?: "all" | "email_only" }): Promise<AdminFindDuplicateClientsOutput> => ({
      mode: input?.mode ?? "all",
      totalGroups: 1,
      groups: [
        {
          reason: input?.mode === "email_only" ? "email" : "name",
          matchKey: input?.mode === "email_only" ? "laura@example.es" : "laura gomez",
          clients: [CLIENT_MAIN, CLIENT_DUP_1, CLIENT_DUP_2],
        },
      ],
    }),
  );

  const previewClientMerge = vi.fn(
    async (input: {
      maintainId: string;
      mergeIds: string[];
    }): Promise<AdminClientMergePreviewOutput> => {
      const maintain = ALL_CLIENTS.get(input.maintainId) ?? CLIENT_MAIN;
      const merges = input.mergeIds
        .map((id) => ALL_CLIENTS.get(id))
        .filter((c): c is AdminMergeClientCandidate => Boolean(c));
      return {
        maintain,
        merges,
        resultingProfile: {
          name: maintain.name,
          surname: maintain.surname,
          email: maintain.email || "laura@example.es",
          tel: maintain.tel || "611222333",
          notes: "VIP\nPrefiere tardes",
          active: true,
          created: Date.UTC(2021, 3, 1),
          lastVisited: Date.UTC(2026, 4, 1),
        },
        impact: {
          bookings: 5,
          cash: 3,
          bonus: 1,
          orders: 1,
          communications: 1,
          reviews: 0,
          authUsers: 1,
          activeSessionsKept: 1,
          activeSessionsRevoked: 1,
          totalRecords: 12,
        },
        warnings: [
          "Hay 2 sesiones online activas: se mantendrá solo la última utilizada y se cerrarán las otras 1.",
        ],
      };
    },
  );

  const executeClientMerge = vi.fn(
    async (input: {
      maintainId: string;
      mergeIds: string[];
    }): Promise<AdminClientMergeExecuteOutput> => ({
      maintainedId: input.maintainId,
      mergedIds: input.mergeIds,
      transferred: {
        bookings: 5,
        cash: 3,
        bonus: 1,
        orders: 1,
        communications: 1,
        reviews: 0,
        authUsers: 1,
        activeSessionsKept: 1,
        activeSessionsRevoked: 1,
        totalRecords: 12,
      },
      statsRecomputed: true,
      resultingProfile: {
        name: "Laura",
        surname: "Gómez",
        email: "laura@example.es",
        tel: "611222333",
        notes: "VIP\nPrefiere tardes",
        active: true,
        created: Date.UTC(2021, 3, 1),
        lastVisited: Date.UTC(2026, 4, 1),
      },
    }),
  );

  const searchMergeClients = vi.fn(async () => [CLIENT_MAIN, CLIENT_DUP_1, CLIENT_DUP_2]);

  const adminClient = {
    settings: {
      findDuplicateClients: { mutate: findDuplicateClients },
      previewClientMerge: { query: previewClientMerge },
      executeClientMerge: { mutate: executeClientMerge },
      searchMergeClients: { query: searchMergeClients },
    },
  } as unknown as AdminApiClient;

  return { adminClient, findDuplicateClients, previewClientMerge, executeClientMerge };
}

describe("FusionarClientesPage (N -> 1 & active sessions)", () => {
  it("loads a 3-client duplicate group, promotes a duplicate, shows active session consolidation, and executes 3->1 merge", async () => {
    const mocks = createMockAdminClient();
    const screen = render(() => <FusionarClientesPage adminClient={mocks.adminClient} />);

    // Step 1: Primary dark button scans email_only; secondary white button scans email + phone + name
    await screen.getByRole("button", { name: "Buscar posibles duplicados" }).click();
    expect(mocks.findDuplicateClients).toHaveBeenCalledWith({ mode: "email_only" });
    await expect.element(screen.getByText("laura@example.es", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "Buscar también por teléfono y nombre" }).click();
    expect(mocks.findDuplicateClients).toHaveBeenLastCalledWith({ mode: "all" });
    await expect.element(screen.getByText("laura gomez", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("2 sesión online activa")).toBeVisible();

    // Step 2: Load entire 3->1 group in one click
    await screen.getByRole("button", { name: "Cargar grupo (3→1)" }).click();
    expect(mocks.previewClientMerge).toHaveBeenCalledWith({
      maintainId: CLIENT_MAIN.id,
      mergeIds: [CLIENT_DUP_1.id, CLIENT_DUP_2.id],
    });
    await expect.element(screen.getByText("Vista previa de la fusión (3→1)")).toBeVisible();
    await expect.element(screen.getByText(/Hay 2 sesiones online activas/)).toBeVisible();

    // Step 3: Promote first duplicate to primary and verify preview recalculates
    await screen.getByRole("button", { name: "Hacer principal" }).first().click();
    expect(mocks.previewClientMerge).toHaveBeenLastCalledWith({
      maintainId: CLIENT_DUP_1.id,
      mergeIds: [CLIENT_MAIN.id, CLIENT_DUP_2.id],
    });

    // Promote original primary back
    await screen.getByRole("button", { name: "Hacer principal" }).first().click();
    expect(mocks.previewClientMerge).toHaveBeenLastCalledWith({
      maintainId: CLIENT_MAIN.id,
      mergeIds: [CLIENT_DUP_1.id, CLIENT_DUP_2.id],
    });

    // Step 4: Two-step confirmation for 3->1 merge
    await screen.getByRole("button", { name: "Fusionar 3 fichas en 1" }).click();
    await screen.getByRole("button", { name: "Confirmar fusión" }).click();

    expect(mocks.executeClientMerge).toHaveBeenCalledWith({
      maintainId: CLIENT_MAIN.id,
      mergeIds: [CLIENT_DUP_1.id, CLIENT_DUP_2.id],
    });
    await expect
      .element(screen.getByText(/Fusión completada: 2 fichas absorbidas · 12 registros transferidos/))
      .toBeVisible();
  });
});
