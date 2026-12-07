import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopCashCreateInput,
  DesktopCashDayResponse,
  DesktopCashDepositInput,
  DesktopCashEntry,
  DesktopCashUpdateInput,
  DesktopClientCreateInput,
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
  const clientsStore: DesktopClientSummary[] = MOCK_CLIENTS.map((c) => ({ ...c }));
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
            ? clientsStore.filter((c) =>
                `${c.name} ${c.surname} ${c.tel} ${c.email}`
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .includes(q),
              )
            : clientsStore;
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
      create: {
        mutate: vi.fn(async (input: DesktopClientCreateInput) => {
          const newId = `cli-${clientsStore.length + 1}`;
          const created: DesktopClientDetail = {
            id: newId,
            name: input.name.trim(),
            surname: (input.surname ?? "").trim(),
            tel: (input.tel ?? "").trim(),
            email: (input.email ?? "").trim().toLowerCase(),
            user: currentMe.user?.kind === "center" ? currentMe.user.id : "salitre",
            notes: (input.notes ?? "").trim(),
            wantsNewsletter: input.wantsNewsletter ?? true,
            inactive: false,
            created: Date.now(),
            lastVisited: null,
            lastVisitedCenterLabel: null,
            lastActionOnline: null,
          };
          clientsStore.unshift({
            id: created.id,
            name: created.name,
            surname: created.surname,
            tel: created.tel,
            email: created.email,
            user: created.user,
          });
          detailsStore[created.id] = created;
          return created;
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
    cash: (() => {
      let cashEntries: DesktopCashEntry[] = [
        {
          id: "cash-1",
          amount: 45,
          clientId: "cli-2",
          clientName: "Lucía Gómez",
          date: Date.UTC(2026, 11, 3, 10, 30),
          timeLabel: "11:30",
          description: "Manicura semi",
          type: "efectivo",
          user: "salitre",
          billNumber: null,
          cart: [],
          canModify: true,
        },
        {
          id: "cash-2",
          amount: 70,
          clientId: "cli-1",
          clientName: "Aaron",
          date: Date.UTC(2026, 11, 3, 12, 0),
          timeLabel: "13:00",
          description: "Factura cerrada",
          type: "tarjeta",
          user: "salitre",
          billNumber: "14000001",
          cart: ["TRT-101"],
          canModify: false,
        },
      ];

      const buildCashDayResponse = (date: string): DesktopCashDayResponse => {
        const cash = cashEntries
          .filter((e) => e.amount > 0 && e.type === "efectivo")
          .reduce((s, e) => s + e.amount, 0);
        const card = cashEntries
          .filter((e) => e.amount > 0 && e.type === "tarjeta")
          .reduce((s, e) => s + e.amount, 0);
        const debit = cashEntries
          .filter((e) => e.amount < 0 && e.description !== "Deposito en Banco")
          .reduce((s, e) => s - e.amount, 0);
        const deposit = cashEntries
          .filter((e) => e.amount < 0 && e.description === "Deposito en Banco")
          .reduce((s, e) => s - e.amount, 0);
        const actualCashBeforeToday = 4000 - cash;
        const totalDrawerCash = cash + actualCashBeforeToday;
        return {
          date,
          entries: [...cashEntries].sort((a, b) => b.date - a.date),
          summaries: [
            {
              centerId: "salitre",
              label: "Salitre",
              color: "#cdfaff",
              isOnline: false,
              card,
              debit,
              deposit,
              cash,
              actualCashBeforeToday,
              totalDrawerCash,
              sabadell: 0,
            },
          ],
          totalEntradas: card + cash,
          editableCenters: [{ id: "salitre", label: "Salitre", color: "#cdfaff" }],
          isMultipleCenter: false,
        };
      };

      return {
        day: {
          query: vi.fn(async ({ date }: { date: string }) => buildCashDayResponse(date)),
        },
        create: {
          mutate: vi.fn(async (input: DesktopCashCreateInput) => {
            const client = input.clientId ? detailsStore[input.clientId] : undefined;
            const created: DesktopCashEntry = {
              id: `cash-${cashEntries.length + 10}`,
              amount: input.amount,
              clientId: input.clientId ?? "",
              clientName: client ? [client.name, client.surname].filter(Boolean).join(" ") : "",
              date: input.date,
              timeLabel: "14:00",
              description: input.description,
              type: input.type,
              user: input.user,
              billNumber: null,
              cart: [],
              canModify: true,
            };
            cashEntries.push(created);
            return created;
          }),
        },
        createDeposit: {
          mutate: vi.fn(async (input: DesktopCashDepositInput) => {
            const created: DesktopCashEntry = {
              id: `cash-dep-${cashEntries.length + 10}`,
              amount: -Math.abs(input.amount),
              clientId: "",
              clientName: "",
              date: input.date,
              timeLabel: "18:00",
              description: "Deposito en Banco",
              type: "efectivo",
              user: input.user,
              billNumber: null,
              cart: [],
              canModify: true,
            };
            cashEntries.push(created);
            return created;
          }),
        },
        update: {
          mutate: vi.fn(async (input: DesktopCashUpdateInput) => {
            const idx = cashEntries.findIndex((e) => e.id === input.id);
            if (idx === -1) throw new Error("Not found");
            const updated: DesktopCashEntry = {
              ...cashEntries[idx]!,
              amount: input.amount,
              date: input.date,
              description: input.description,
              type: input.type,
              user: input.user,
            };
            cashEntries[idx] = updated;
            return updated;
          }),
        },
        delete: {
          mutate: vi.fn(async ({ id }: { id: string }) => {
            cashEntries = cashEntries.filter((e) => e.id !== id);
            return { deleted: true as const, id };
          }),
        },
      };
    })(),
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
    const cajaLink = nav.getByRole("link", { name: "Caja" });
    await expect.element(inicioLink).toHaveAttribute("href", "/");
    await expect.element(clientesLink).toHaveAttribute("href", "/clientes");
    await expect.element(cajaLink).toHaveAttribute("href", "/caja");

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

  it("opens the create client modal from + in Clientes, validates input, creates client, and opens its detail", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/clientes" />
    ));

    await screen.getByRole("button", { name: "Nuevo cliente" }).click();

    const dialog = screen.getByRole("dialog", { name: "Nuevo cliente" });
    await expect.element(dialog).toBeVisible();

    // Validation requires non-empty name
    await dialog.getByRole("button", { name: "Crear cliente" }).click();
    await expect.element(dialog.getByRole("alert")).toHaveTextContent("El nombre es obligatorio.");
    expect(desktopClient.clients.create.mutate).not.toHaveBeenCalled();

    // Fill details and create client
    await dialog.getByLabelText("Nombre *").fill("Elena");
    await dialog.getByLabelText("Apellidos").fill("Vega");
    await dialog.getByLabelText("Teléfono").fill("633444555");
    await dialog.getByLabelText("Email").fill("elena.vega@example.com");
    await dialog.getByLabelText("Notas").fill("Primera visita");
    await dialog.getByRole("button", { name: "Crear cliente" }).click();

    expect(desktopClient.clients.create.mutate).toHaveBeenCalledWith({
      name: "Elena",
      surname: "Vega",
      tel: "633444555",
      email: "elena.vega@example.com",
      notes: "Primera visita",
      wantsNewsletter: true,
    });

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("region", { name: "Información básica del cliente" }))
      .toBeVisible();
    await expect.element(screen.getByText("elena.vega@example.com")).toBeVisible();
    await expect.element(screen.getByText("Primera visita")).toBeVisible();
    await expect.element(screen.getByText("633 444 555").first()).toBeVisible();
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

  it("renders Caja with URL-persisted date, calendar selection, summary, and cash/deposit CRUD modals", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[0]!,
    });

    const screen = render(() => (
      <DesktopApp desktopClient={desktopClient} initialUrl="/caja?date=2026-12-03" />
    ));

    // Loads initial URL date
    await expect.element(screen.getByText("3 de diciembre de 2026")).toBeVisible();
    expect(desktopClient.cash.day.query).toHaveBeenCalledWith({ date: "2026-12-03" });
    await expect.element(screen.getByText("Manicura semi")).toBeVisible();
    await expect.element(screen.getByText("Factura cerrada")).toBeVisible();
    await expect.element(screen.getByText("ENTRADAS: 115,00 €")).toBeVisible();

    // Billed entry cannot be edited or deleted
    await expect
      .element(screen.getByRole("button", { name: "Editar movimiento Factura cerrada" }))
      .toBeDisabled();
    await expect
      .element(screen.getByRole("button", { name: "Eliminar movimiento Factura cerrada" }))
      .toBeDisabled();

    // Clicking a date in MiniCalendar updates URL date & queries new date
    await screen.getByRole("button", { name: "2026-12-04" }).click();
    await expect.element(screen.getByText("4 de diciembre de 2026")).toBeVisible();
    expect(desktopClient.cash.day.query).toHaveBeenCalledWith({ date: "2026-12-04" });
    await expect
      .element(screen.getByRole("button", { name: "2026-12-04" }))
      .toHaveAttribute("aria-pressed", "true");

    // Clicking a client in the left rail opens Nueva caja modal linked to that client
    await screen
      .getByRole("region", { name: "Lista de clientes" })
      .getByRole("button", { name: /lucía gómez/i })
      .click();
    const createDialog = screen.getByRole("dialog", { name: "Nueva caja" });
    await expect.element(createDialog).toBeVisible();
    await expect.element(createDialog.getByLabelText("Cliente")).toHaveValue("Lucía Gómez");
    await createDialog.getByLabelText("Valor (€) *").fill("30");
    await createDialog.getByLabelText("Descripción *").fill("Pedicura");
    await createDialog.getByLabelText("Efectivo").click();
    await createDialog.getByRole("button", { name: "Guardar" }).click();
    await expect.element(createDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura")).toBeVisible();

    // Clicking + DEPOSITO opens Nuevo depósito modal and creates deposit
    await screen.getByRole("button", { name: /DEPOSITO/ }).click();
    const depositDialog = screen.getByRole("dialog", { name: "Nuevo depósito" });
    await expect.element(depositDialog).toBeVisible();
    await depositDialog.getByLabelText("Valor (positivo) *").fill("250");
    await depositDialog.getByRole("button", { name: "Guardar depósito" }).click();
    await expect.element(depositDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Deposito en Banco")).toBeVisible();

    // Editing an entry updates it
    await screen.getByRole("button", { name: "Editar movimiento Pedicura" }).click();
    const editDialog = screen.getByRole("dialog", { name: "Modifica caja" });
    await expect.element(editDialog).toBeVisible();
    await editDialog.getByLabelText("Descripción *").fill("Pedicura spa");
    await editDialog.getByRole("button", { name: "Guardar" }).click();
    await expect.element(editDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura spa")).toBeVisible();

    // Deleting an entry opens confirmation dialog and deletes on confirm
    await screen.getByRole("button", { name: "Eliminar movimiento Pedicura spa" }).click();
    const deleteDialog = screen.getByRole("dialog", { name: "¿Estás seguro?" });
    await expect.element(deleteDialog).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Eliminar" }).click();
    await expect.element(deleteDialog).not.toBeInTheDocument();
    await expect.element(screen.getByText("Pedicura spa")).not.toBeInTheDocument();
  });

  it("hides Caja navigation for worker accounts", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!, // worker-1
    });

    const screen = render(() => <DesktopApp desktopClient={desktopClient} initialUrl="/" />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    await expect.element(nav.getByRole("link", { name: "Clientes" })).toBeVisible();
    await expect.element(nav.getByRole("link", { name: "Caja" })).not.toBeInTheDocument();
  });
});
