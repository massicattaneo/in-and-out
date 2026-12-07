import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopClientDetail,
  DesktopClientSummary,
  DesktopClientUpdateInput,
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

const MOCK_DETAILS: Record<string, DesktopClientDetail> = {
  "cli-1": {
    id: "cli-1",
    name: "Aaron",
    surname: "",
    tel: "625380633",
    email: "aaron@example.com",
    user: "salitre",
    notes: "",
    wantsNewsletter: false,
    inactive: false,
    created: Date.UTC(2025, 1, 5),
    lastVisited: null,
    lastVisitedCenterLabel: null,
    lastActionOnline: null,
  },
  "cli-2": {
    id: "cli-2",
    name: "Lucía",
    surname: "Gómez",
    tel: "600111222",
    email: "lucia@example.com",
    user: "online",
    notes: "Prefiere cita por la tarde",
    wantsNewsletter: true,
    inactive: false,
    created: Date.UTC(2025, 4, 10),
    lastVisited: Date.UTC(2026, 2, 1),
    lastVisitedCenterLabel: "Salitre",
    lastActionOnline: Date.UTC(2026, 3, 2),
  },
};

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
  const detailsStore: Record<string, DesktopClientDetail> = {
    "cli-1": { ...MOCK_DETAILS["cli-1"]! },
    "cli-2": { ...MOCK_DETAILS["cli-2"]! },
  };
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
      byId: {
        query: vi.fn(async ({ id }: { id: string }) => {
          const detail = detailsStore[id];
          if (!detail) throw new Error("Cliente no encontrado");
          return detail;
        }),
      },
      update: {
        mutate: vi.fn(async (input: DesktopClientUpdateInput) => {
          const existing = detailsStore[input.id];
          if (!existing) throw new Error("Cliente no encontrado");
          const updated: DesktopClientDetail = {
            ...existing,
            name: input.name.trim(),
            surname: (input.surname ?? "").trim(),
            tel: (input.tel ?? "").trim(),
            email: (input.email ?? "").trim().toLowerCase(),
            notes: (input.notes ?? "").trim(),
            wantsNewsletter: input.wantsNewsletter,
          };
          detailsStore[input.id] = updated;
          return updated;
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
  it("lands on empty Inicio home at / with Inicio and Clientes header navigation", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    const inicioLink = nav.getByRole("link", { name: "Inicio" });
    const clientesLink = nav.getByRole("link", { name: "Clientes" });
    await expect.element(inicioLink).toHaveAttribute("href", "/");
    await expect.element(clientesLink).toHaveAttribute("href", "/clientes");

    await clientesLink.click();
    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();

    await inicioLink.click();
    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("renders Clientes split view, navigates to /clientes/:id basic info on click, and returns to today's bookings", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes" />
    ));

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

    // Selecting a client opens /clientes/:id with basic info
    await screen.getByRole("button", { name: /lucía gómez/i }).click();

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("lucia@example.com")).toBeVisible();
    await expect.element(screen.getByText("Prefiere cita por la tarde")).toBeVisible();
    await expect.element(screen.getByText("Newsletter: Sí")).toBeVisible();

    // Returning restores today's appointments
    await screen.getByRole("button", { name: /Citas de hoy/ }).click();
    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();

    // Logout returns to OTP login screen
    await screen.getByRole("button", { name: "Logout" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Acceso de Centros (OTP)" }))
      .toBeVisible();
  });

  it("opens the edit client modal in /clientes/:id, validates input, and updates client details", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes/cli-2" />
    ));

    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Editar" }).click();

    const dialog = screen.getByRole("dialog", { name: "Editar cliente" });
    await expect.element(dialog).toBeVisible();

    // Validation prevents empty name submission
    const nameInput = dialog.getByLabelText("Nombre *");
    await nameInput.fill("   ");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("El nombre es obligatorio.");
    expect(desktopClient.clients.update.mutate).not.toHaveBeenCalled();

    // Fill updated values and submit
    await nameInput.fill("Lucía Elena");
    await dialog.getByLabelText("Apellidos").fill("Gómez Ruiz");
    await dialog.getByLabelText("Teléfono").fill("611222333");
    await dialog.getByLabelText("Email").fill("lucia.nueva@example.com");
    await dialog.getByLabelText("Notas").fill("Prefiere cabinas tranquilas");
    await dialog.getByLabelText("Suscrito a newsletter y promociones").click();

    await dialog.getByRole("button", { name: "Guardar cambios" }).click();

    expect(desktopClient.clients.update.mutate).toHaveBeenCalledWith({
      id: "cli-2",
      name: "Lucía Elena",
      surname: "Gómez Ruiz",
      tel: "611222333",
      email: "lucia.nueva@example.com",
      notes: "Prefiere cabinas tranquilas",
      wantsNewsletter: false,
    });

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("lucia.nueva@example.com")).toBeVisible();
    await expect.element(screen.getByText("Prefiere cabinas tranquilas")).toBeVisible();
    await expect.element(screen.getByText("611 222 333").first()).toBeVisible();
    await expect.element(screen.getByText("Newsletter: No")).toBeVisible();

    // Left rail and today's bookings reflect the updated name & phone
    await screen.getByRole("button", { name: /Citas de hoy/ }).click();
    await expect.element(screen.getByText("Tel: 611222333")).toBeVisible();
  });

  it("completes the 2-step OTP-only login flow and lands on Inicio with Clientes navigation", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: false,
      user: null,
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);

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

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
    await screen.getByRole("link", { name: "Clientes" }).click();

    await expect
      .element(
        screen.getByRole("heading", {
          name: "CLIENTES CON CITAS HOY en BUENAVENTURA, SALITRE, PUERTANUEVA:",
        }),
      )
      .toBeVisible();
  });
});
