import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopClientSummary,
  DesktopTodayBookingsResponse,
  DesktopUser,
} from "@in-and-out/domain";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopApp } from "./App";

const MOCK_ACCOUNTS: DesktopUser[] = [
  {
    id: "salitre",
    name: "Salitre",
    kind: "center",
    subject: "center:salitre",
    adminLevel: 0,
    permissions: { pages: [], centers: [] },
    otp: ["carmencitamr26@hotmail.com", "massi.cattaneo.it@gmail.com"],
  },
  {
    id: "maxi",
    name: "Maxi",
    kind: "admin",
    subject: "admin:maxi",
    adminLevel: 2,
    permissions: { pages: [], centers: [] },
    otp: ["massi.cattaneo.it@gmail.com"],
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

const MOCK_CLIENTS: DesktopClientSummary[] = [
  {
    id: "cli-1",
    name: "Aaron",
    surname: "",
    tel: "625380633",
    email: "aaron@example.com",
    user: "salitre",
  },
  {
    id: "cli-2",
    name: "Lucía",
    surname: "Gómez",
    tel: "600111222",
    email: "lucia@example.com",
    user: "online",
  },
];

const MOCK_TODAY: DesktopTodayBookingsResponse = {
  centers: [
    { id: "buenaventura", index: 1, label: "Buenaventura", color: "#ffe1f0" },
    { id: "salitre", index: 0, label: "Salitre", color: "#cdfaff" },
    { id: "portanueva", index: 2, label: "Puertanueva", color: "#d3edc4" },
  ],
  bookings: [
    {
      id: "book-1",
      start: Date.now() + 60_000,
      end: Date.now() + 3_660_000,
      timeLabel: "10:00",
      endTimeLabel: "11:00",
      processId: 3,
      workerId: "w-1",
      workerLabel: "Elena",
      centerId: "salitre",
      centerLabel: "Salitre",
      centerColor: "#cdfaff",
      clientId: "cli-2",
      clientName: "Lucía",
      clientSurname: "Gómez",
      clientTel: "600111222",
      description: "Lpg Corporal",
      hasBlockedWith: false,
    },
  ],
};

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
      logout: {
        mutate: vi.fn(async () => {
          currentMe = { authenticated: false, user: null };
          return { loggedOut: true as const };
        }),
      },
    },
    clients: {
      list: {
        query: vi.fn(async (input?: { offset?: number; limit?: number; search?: string }) => {
          const offset = input?.offset ?? 0;
          const limit = input?.limit ?? 50;
          const q = (input?.search ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
          const filtered = q
            ? MOCK_CLIENTS.filter((c) =>
                `${c.name} ${c.surname} ${c.tel} ${c.email}`
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .includes(q),
              )
            : MOCK_CLIENTS;
          const items = filtered.slice(offset, offset + limit);
          const nextOffset =
            items.length > 0 && offset + items.length < filtered.length
              ? offset + items.length
              : null;
          return {
            items,
            total: filtered.length,
            nextOffset,
          };
        }),
      },
    },
    bookings: {
      today: {
        query: vi.fn(async () => MOCK_TODAY),
      },
    },
  } as unknown as DesktopApiClient;
}

describe("DesktopApp", () => {
  it("renders Clientes split view (left client list + right today's bookings) with black header and no sidebar", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} />);

    await expect.element(screen.getByRole("banner")).toBeVisible();
    await expect.element(screen.getByRole("complementary")).not.toBeInTheDocument();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();

    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
    await expect.element(screen.getByText("625 380 633")).toBeVisible();
    await expect.element(screen.getByText("Lpg Corporal")).toBeVisible();
    await expect.element(screen.getByText("10:00 - 11:00")).toBeVisible();

    // Accent-insensitive client search
    await screen.getByLabelText("Busca un cliente").fill("lucia");
    await expect.element(screen.getByText("600 111 222")).toBeVisible();
    await expect.element(screen.getByText("625 380 633")).not.toBeInTheDocument();

    // Logout returns to OTP login screen
    await screen.getByRole("button", { name: "Logout" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();
  });

  it("completes the 2-step OTP-only login flow and opens Clientes page", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: false,
      user: null,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} />);

    await expect.element(screen.getByRole("banner")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();

    await screen.getByRole("button", { name: /Salitre/ }).click();
    await screen.getByRole("button", { name: "CONFIRMA" }).click();

    await expect.element(screen.getByText("Introduce el código de seguridad")).toBeVisible();

    for (let i = 0; i < 6; i += 1) {
      await screen.getByLabelText(`OTP digit ${i + 1}`).fill(String(i + 1));
    }
    await screen.getByRole("button", { name: "ENTRA" }).click();

    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
  });
});
