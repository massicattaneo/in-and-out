import type { AdminApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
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
});
