import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { WorkerApp } from "./App";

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

function createMockDesktopClient(initialMe: DesktopAuthMeResponse): DesktopApiClient {
  let currentMe = initialMe;
  return {
    health: {
      query: vi.fn(async () => ({ ok: true, service: "in-and-out-desktop" })),
    },
    auth: {
      accounts: { query: vi.fn(async () => MOCK_ACCOUNTS) },
      me: { query: vi.fn(async () => currentMe) },
      requestOtp: {
        mutate: vi.fn(async ({ userId }: { userId: string }) => ({ sent: true as const, userId })),
      },
      verifyOtp: {
        mutate: vi.fn(async ({ userId }: { userId: string; code: string }) => {
          const account = MOCK_ACCOUNTS.find((a) => a.id === userId) ?? MOCK_ACCOUNTS[2]!;
          currentMe = { authenticated: true, user: account };
          return { token: "worker-otp-token", user: account };
        }),
      },
      logout: {
        mutate: vi.fn(async () => {
          currentMe = { authenticated: false, user: null };
          return { loggedOut: true as const };
        }),
      },
    },
  } as unknown as DesktopApiClient;
}

describe("WorkerApp", () => {
  it("lists only worker accounts and completes the OTP login flow", async () => {
    const desktopClient = createMockDesktopClient({ authenticated: false, user: null });
    const screen = render(() => <WorkerApp desktopClient={desktopClient} initialUrl="/" />);

    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Trabajadores (OTP)" }))
      .toBeVisible();
    await expect.element(screen.getByText("Salitre")).not.toBeInTheDocument();
    await expect.element(screen.getByText("Maxi")).not.toBeInTheDocument();

    await screen.getByRole("button", { name: /Elena Ruiz/ }).click();
    await screen.getByRole("button", { name: "CONFIRMA" }).click();
    expect(desktopClient.auth.requestOtp.mutate).toHaveBeenCalledWith({ userId: "worker-1" });

    for (let i = 0; i < 6; i += 1) {
      await screen.getByLabelText(`OTP digit ${i + 1}`).fill(String(i + 1));
    }
    await screen.getByRole("button", { name: "ENTRA" }).click();

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Hola, Elena Ruiz" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
  });

  it("redirects unknown routes to Inicio when authenticated", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });
    const screen = render(() => <WorkerApp desktopClient={desktopClient} initialUrl="/nope" />);

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });
});
