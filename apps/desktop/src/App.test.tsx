import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopCenter,
  DesktopUser,
  DesktopWorker,
} from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopApp } from "./App";

const MOCK_ACCOUNTS: DesktopUser[] = [
  {
    id: "salitre",
    name: "Salitre",
    adminLevel: 0,
    permissions: { pages: [], centers: [] },
    otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
  },
  {
    id: "maxi",
    name: "Maxi",
    adminLevel: 2,
    permissions: { pages: [], centers: [] },
    otp: ["massi.cattaneo.it@gmail.com"],
  },
  {
    id: "worker-1",
    name: "Elena Ruiz",
    adminLevel: 1,
    permissions: { pages: [], centers: [] },
    otp: ["elena@inandoutbelleza.es"],
  },
];

const MOCK_CENTERS: DesktopCenter[] = [
  {
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre, 11",
    phone: "951 131 460",
    mobile: "633 909 103",
    rooms: ["Cera", "Cabina 1"],
    billRef: "14",
    bbvaRef: "14",
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
    weeklyHours: [],
  },
  {
    id: "buenaventura",
    index: 1,
    label: "Buenaventura",
    color: "#ffe1f0",
    address: "C. Buenaventura, 5",
    phone: "951 000 001",
    mobile: "633 000 001",
    rooms: ["Manicura"],
    billRef: "15",
    bbvaRef: null,
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
    weeklyHours: [],
  },
];

const MOCK_WORKERS: DesktopWorker[] = [
  {
    id: "w-1",
    index: 0,
    label: "Elena",
    fullName: "Elena Ruiz",
    photo: "",
    breakTimeDuration: 30,
    treatmentsCount: 4,
  },
];

function createMockDesktopClient(initialMe: DesktopAuthMeResponse): DesktopApiClient {
  let currentMe = initialMe;
  const requestOtp = vi.fn(async ({ userId }: { userId: string }) => ({
    sent: true as const,
    userId,
  }));
  const verifyOtp = vi.fn(async ({ userId }: { userId: string; code: string }) => {
    const account = MOCK_ACCOUNTS.find((a) => a.id === userId) ?? MOCK_ACCOUNTS[0]!;
    currentMe = { authenticated: true, user: account };
    return { token: "desktop-otp-token", user: account };
  });

  return {
    health: {
      query: vi.fn(async () => ({ ok: true, service: "in-and-out-desktop" })),
    },
    auth: {
      accounts: {
        query: vi.fn(async () => MOCK_ACCOUNTS),
      },
      me: {
        query: vi.fn(async () => currentMe),
      },
      requestOtp: {
        mutate: requestOtp,
      },
      verifyOtp: {
        mutate: verifyOtp,
      },
    },
    centers: {
      list: {
        query: vi.fn(async () => MOCK_CENTERS),
      },
    },
    workers: {
      list: {
        query: vi.fn(async () => MOCK_WORKERS),
      },
    },
  } as unknown as DesktopApiClient;
}

describe("DesktopApp", () => {
  it("loads beauty centers from the separate desktop router and switches between them", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} />);

    await expect
      .element(screen.getByRole("heading", { name: "Active Center: Salitre" }))
      .toBeVisible();
    await expect.element(screen.getByText("Elena Ruiz")).toBeVisible();

    await screen.getByRole("button", { name: "Buenaventura" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Active Center: Buenaventura" }))
      .toBeVisible();
  });

  it("completes the 2-step OTP-only login flow mirroring legacy serverInfo accounts", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: false,
      user: null,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} />);

    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();

    // Grouped accounts are visible
    await expect.element(screen.getByText("Administradores")).toBeVisible();
    await expect.element(screen.getByText("Usuarios")).toBeVisible();

    // Select "Salitre" and confirm to send OTP
    await screen.getByRole("button", { name: /Salitre/ }).click();
    await screen.getByRole("button", { name: "CONFIRMA" }).click();

    await expect.element(screen.getByText("Introduce el código de seguridad")).toBeVisible();

    // Enter 6-digit OTP and submit
    for (let i = 0; i < 6; i += 1) {
      await screen.getByLabelText(`OTP digit ${i + 1}`).fill(String(i + 1));
    }
    await screen.getByRole("button", { name: "ENTRA" }).click();

    await expect
      .element(screen.getByRole("heading", { name: "Active Center: Salitre" }))
      .toBeVisible();
  });
});
