import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminClosureItem,
  DesktopAuthMeResponse,
  DesktopUser,
  ListAdminClosuresOutput,
} from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { AdminApp } from "./App";

const MOCK_ACCOUNTS: DesktopUser[] = [
  {
    id: "salitre",
    name: "Salitre",
    kind: "center",
    subject: "center:salitre",
    adminLevel: 0,
    permissions: { pages: [], centers: [] },
    otp: ["salitre@inandoutbelleza.es"],
  },
  {
    id: "maxi",
    name: "Maxi",
    kind: "admin",
    subject: "admin:maxi",
    adminLevel: 2,
    permissions: { pages: [], centers: [] },
    otp: ["maxi@inandoutbelleza.es"],
  },
  {
    id: "worker-1",
    name: "Elena Ruiz",
    kind: "worker",
    subject: "worker:worker-1",
    adminLevel: 1,
    permissions: { pages: [], centers: [] },
    otp: ["elena@inandoutbelleza.es"],
  },
];

function createMockAdminClient(initialMe: DesktopAuthMeResponse): AdminApiClient {
  let currentMe = initialMe;
  let closures: AdminClosureItem[] = [
    {
      id: "clo-1",
      type: "bankHoliday",
      description: "Año Nuevo",
      status: null,
      centerIndex: 0,
      centerLabel: "SALITRE",
      workerIndex: null,
      workerLabel: null,
      from: Date.UTC(2026, 0, 1, 0, 0, 0),
      to: Date.UTC(2026, 0, 1, 22, 59, 59),
      fromDate: "2026-01-01",
      toDate: "2026-01-01",
      daysCount: 1,
      created: 1700000000000,
    },
  ];
  const centers = [
    { id: "salitre", index: 0, label: "SALITRE", color: "#d3edc4", closed: false, physical: true },
    { id: "teatinos", index: 1, label: "TEATINOS", color: "#fde68a", closed: false, physical: true },
  ];

  return {
    health: {
      query: vi.fn(async () => ({ ok: true, service: "in-and-out-admin" })),
    },
    auth: {
      accounts: { query: vi.fn(async () => MOCK_ACCOUNTS) },
      me: { query: vi.fn(async () => currentMe) },
      requestOtp: {
        mutate: vi.fn(async ({ userId }: { userId: string }) => ({ sent: true as const, userId })),
      },
      verifyOtp: {
        mutate: vi.fn(async ({ userId }: { userId: string; code: string }) => {
          const account = MOCK_ACCOUNTS.find((a) => a.id === userId) ?? MOCK_ACCOUNTS[1]!;
          currentMe = { authenticated: true, user: account };
          return { token: "admin-otp-token", user: account };
        }),
      },
      logout: {
        mutate: vi.fn(async () => {
          currentMe = { authenticated: false, user: null };
          return { loggedOut: true as const };
        }),
      },
    },
    closures: {
      list: {
        query: vi.fn(
          async (input: {
            year: number;
            centerIndex?: number;
            type?: string;
          }): Promise<ListAdminClosuresOutput> => ({
            year: input.year,
            availableYears: [2027, 2026],
            centers,
            items: closures.filter((item) => {
              if (input.centerIndex !== undefined && item.centerIndex !== input.centerIndex) {
                return false;
              }
              if (input.type && item.type !== input.type) return false;
              return true;
            }),
          }),
        ),
      },
      createCenter: {
        mutate: vi.fn(
          async (input: {
            type: "bankHoliday" | "closure";
            description: string;
            centerIndexes: number[];
            fromDate: string;
            toDate: string;
          }) => {
            const created: AdminClosureItem[] = input.centerIndexes.map((centerIndex, i) => ({
              id: `clo-new-${closures.length + i + 1}`,
              type: input.type,
              description: input.description,
              status: null,
              centerIndex,
              centerLabel: centers.find((c) => c.index === centerIndex)?.label ?? "CENTRO",
              workerIndex: null,
              workerLabel: null,
              from: Date.now(),
              to: Date.now(),
              fromDate: input.fromDate,
              toDate: input.toDate,
              daysCount: 1,
              created: Date.now(),
            }));
            closures = [...closures, ...created];
            return created;
          },
        ),
      },
      delete: {
        mutate: vi.fn(async ({ id }: { id: string }) => {
          closures = closures.filter((item) => item.id !== id);
          return { id, deleted: true as const };
        }),
      },
    },
  } as unknown as AdminApiClient;
}

describe("AdminApp", () => {
  it("lists only admin accounts and completes the OTP login flow", async () => {
    const adminClient = createMockAdminClient({ authenticated: false, user: null });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/" />);

    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Administración (OTP)" }))
      .toBeVisible();
    await expect.element(screen.getByText("Salitre")).not.toBeInTheDocument();
    await expect.element(screen.getByText("Elena Ruiz")).not.toBeInTheDocument();

    await screen.getByRole("button", { name: /Maxi/ }).click();
    await screen.getByRole("button", { name: "CONFIRMA" }).click();
    expect(adminClient.auth.requestOtp.mutate).toHaveBeenCalledWith({ userId: "maxi" });

    for (let i = 0; i < 6; i += 1) {
      await screen.getByLabelText(`OTP digit ${i + 1}`).fill(String(i + 1));
    }
    await screen.getByRole("button", { name: "ENTRA" }).click();

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Hola, Maxi" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  it("redirects unknown routes to Inicio when authenticated", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/nope" />);

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("navigates to /cierres, creates a multi-center festividad, and deletes a closure", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/cierres" />);

    await expect
      .element(screen.getByRole("region", { name: "Festividades y Cierres" }))
      .toBeVisible();
    await expect.element(screen.getByText("Año Nuevo")).toBeVisible();

    await screen.getByRole("button", { name: "+ Festividad" }).click();
    await expect.element(screen.getByRole("dialog", { name: "Nueva festividad" })).toBeVisible();

    await screen.getByLabelText("Descripción").fill("Día de Andalucía");
    await screen.getByLabelText("Desde").fill("2026-02-28");
    await screen.getByLabelText("Hasta").fill("2026-02-28");
    await screen.getByRole("button", { name: "Guardar" }).click();

    expect(adminClient.closures.createCenter.mutate).toHaveBeenCalledWith({
      type: "bankHoliday",
      description: "Día de Andalucía",
      centerIndexes: [0, 1],
      fromDate: "2026-02-28",
      toDate: "2026-02-28",
    });

    await expect.element(screen.getByText("Día de Andalucía").first()).toBeVisible();

    await screen.getByRole("button", { name: "Eliminar" }).first().click();
    await expect
      .element(screen.getByRole("dialog", { name: "Confirmar eliminación" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Confirmar eliminación" }).click();

    expect(adminClient.closures.delete.mutate).toHaveBeenCalledWith({ id: "clo-1" });
    await expect.element(screen.getByText("Año Nuevo")).not.toBeInTheDocument();
  });
});
