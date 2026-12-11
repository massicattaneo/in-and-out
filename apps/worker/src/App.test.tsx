import type { DesktopApiClient, WorkerApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopUser,
  WorkerAgendaOutput,
  WorkerHolidayClosureItem,
  WorkerHolidaysOutput,
  WorkerHomeOutput,
  WorkerWorktimeItem,
} from "@in-and-out/domain";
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

const MOCK_HOME: WorkerHomeOutput = {
  profile: {
    _id: "worker-1",
    id: "elena",
    index: 1,
    label: "Elena",
    fullName: "Elena Ruiz",
    email: "elena@inandoutbelleza.es",
    photo: "",
    autoAcceptHours: false,
  },
  todayShift: {
    date: "2026-12-11",
    dayStatus: "working",
    center: {
      index: 0,
      id: "salitre",
      label: "SALITRE",
      color: "#d3edc4",
      address: "Calle Salitre, Málaga",
    },
    slots: [{ from: 10, to: 18, fromLabel: "10:00", toLabel: "18:00" }],
    appointmentsCount: 3,
    closureDescription: null,
  },
  holidaySummary: {
    year: 2026,
    allocatedDays: 22,
    usedDays: 5,
    pendingDays: 2,
    expiredDays: 0,
    availableDays: 15,
    expiringSoonDays: 0,
    nextExpiryDate: null,
  },
  pendingWorktimeCount: 1,
};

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

function createMockWorkerClient(): WorkerApiClient {
  const pendingItems: WorkerWorktimeItem[] = [
    {
      id: "wt-1",
      date: "2026-12-10",
      from: 1_796_893_200_000,
      to: 1_796_922_000_000,
      fromLabel: "10:00",
      toLabel: "18:00",
      durationHours: 8,
      status: "pending",
      centerIndex: 0,
      centerLabel: "SALITRE",
      centerColor: "#d3edc4",
    },
  ];
  const recentItems: WorkerWorktimeItem[] = [];
  const holidayClosures: WorkerHolidayClosureItem[] = [
    {
      id: "hol-existing",
      type: "holiday",
      status: "accepted",
      fromDate: "2026-08-03",
      toDate: "2026-08-07",
      from: 1_785_708_000_000,
      to: 1_786_139_999_000,
      workingDays: 5,
      description: "Vacaciones Elena Ruiz",
      created: 1_780_000_000_000,
      canCancel: false,
    },
  ];

  return {
    health: { query: vi.fn(async () => ({ ok: true, service: "in-and-out-worker" })) },
    home: { query: vi.fn(async () => MOCK_HOME), get: { query: vi.fn(async () => MOCK_HOME) } },
    worktime: {
      list: {
        query: vi.fn(async (input?: { status?: "pending" | "recent" }) => ({
          items: input?.status === "recent" ? [...recentItems] : [...pendingItems],
        })),
      },
      confirm: {
        mutate: vi.fn(async ({ id, status }: { id: string; status: "worked" | "not-worked" }) => {
          const idx = pendingItems.findIndex((i) => i.id === id);
          const item = pendingItems[idx]!;
          const updated: WorkerWorktimeItem = { ...item, status };
          pendingItems.splice(idx, 1);
          recentItems.unshift(updated);
          return { item: updated };
        }),
      },
    },
    holidays: {
      get: {
        query: vi.fn(async ({ year }: { year: number }): Promise<WorkerHolidaysOutput> => {
          const pendingDays = holidayClosures
            .filter((c) => c.status === "pending")
            .reduce((sum, c) => sum + c.workingDays, 0);
          return {
            year,
            asOfDate: "2026-12-11",
            minDaysHolidayRequest: 15,
            earliestAllowedDate: "2026-12-26",
            balance: {
              year,
              allocatedDays: 22,
              usedDays: 5,
              pendingDays,
              expiredDays: 0,
              availableDays: 17 - pendingDays,
              expiringSoonDays: 2,
              nextExpiryDate: `${year}-12-31`,
            },
            ledgerEntries: [
              {
                id: "led-1",
                year,
                days: 22,
                category: "annual",
                description: `Cuota anual ${year}`,
                expiresAt: null,
                consumedDays: 5 + pendingDays,
                remainingDays: 17 - pendingDays,
                expiredDays: 0,
                status: "active",
                created: 1_700_000_000_000,
              },
            ],
            closures: [...holidayClosures],
          };
        }),
      },
      preview: {
        query: vi.fn(async ({ fromDate, toDate }: { fromDate: string; toDate: string }) => ({
          year: Number(fromDate.slice(0, 4)),
          workingDays: fromDate === toDate ? 1 : 3,
          availableBefore: 17,
          remainingAfter: fromDate === toDate ? 16 : 14,
          earliestAllowedDate: "2026-12-26",
          canSubmit: true,
          reason: null,
        })),
      },
      request: {
        mutate: vi.fn(async ({ fromDate, toDate }: { fromDate: string; toDate: string }) => {
          const created: WorkerHolidayClosureItem = {
            id: "hol-new-1",
            type: "holiday",
            status: "pending",
            fromDate,
            toDate,
            from: 1_798_239_600_000,
            to: 1_798_325_999_000,
            workingDays: fromDate === toDate ? 1 : 3,
            description: "Vacaciones Elena Ruiz",
            created: Date.now(),
            canCancel: true,
          };
          holidayClosures.unshift(created);
          return { closure: created };
        }),
      },
      cancel: {
        mutate: vi.fn(async ({ id }: { id: string }) => {
          const idx = holidayClosures.findIndex((c) => c.id === id);
          if (idx !== -1) holidayClosures.splice(idx, 1);
          return { id, deleted: true as const };
        }),
      },
    },
    agenda: {
      getDay: {
        query: vi.fn(async ({ date }: { date: string }): Promise<WorkerAgendaOutput> => {
          if (date === "2026-12-12") {
            return {
              date,
              dayStatus: "day_off",
              center: null,
              slots: [],
              closureDescription: null,
              appointments: [],
            };
          }
          return {
            date,
            dayStatus: "working",
            center: {
              index: 0,
              id: "salitre",
              label: "SALITRE",
              color: "#d3edc4",
              address: "Calle Salitre, Málaga",
            },
            slots: [{ from: 10, to: 18, fromLabel: "10:00", toLabel: "18:00" }],
            closureDescription: null,
            appointments: [
              {
                id: "appt-1",
                start: 1_796_979_600_000,
                end: 1_796_983_200_000,
                startLabel: "10:00",
                endLabel: "11:00",
                durationMinutes: 60,
                clientDisplayName: "Ana L.",
                label: "Piel sensible",
                treatments: ["Limpieza Facial Profunda"],
                isBlock: false,
                source: "client",
              },
            ],
          };
        }),
      },
    },
  } as unknown as WorkerApiClient;
}

describe("WorkerApp", () => {
  it("lists only worker accounts, completes OTP login, and renders mobile-first Inicio", async () => {
    const desktopClient = createMockDesktopClient({ authenticated: false, user: null });
    const workerClient = createMockWorkerClient();
    const screen = render(() => (
      <WorkerApp desktopClient={desktopClient} workerClient={workerClient} initialUrl="/" />
    ));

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
    await expect.element(screen.getByRole("button", { name: "Salir" })).toBeVisible();
    await expect.element(screen.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
    await expect.element(screen.getByText("15")).toBeVisible();

    // Confirm pending worktime via bottom-sheet modal
    await screen.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect
      .element(screen.getByRole("dialog"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Sí, confirmar" }).click();

    expect(workerClient.worktime.confirm.mutate).toHaveBeenCalledWith({
      id: "wt-1",
      status: "worked",
    });
    await expect
      .element(screen.getByText("¡Todo al día! No tienes turnos pendientes de confirmar."))
      .toBeVisible();
  });

  it("redirects unknown routes to Inicio when authenticated", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });
    const workerClient = createMockWorkerClient();
    const screen = render(() => (
      <WorkerApp desktopClient={desktopClient} workerClient={workerClient} initialUrl="/nope" />
    ));

    await expect.element(screen.getByRole("region", { name: "Inicio" })).toBeVisible();
  });

  it("renders Vacaciones FEFO balance, submits a request, and cancels a pending request", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });
    const workerClient = createMockWorkerClient();
    const screen = render(() => (
      <WorkerApp
        desktopClient={desktopClient}
        workerClient={workerClient}
        initialUrl="/vacaciones"
      />
    ));

    await expect.element(screen.getByRole("region", { name: "Vacaciones" })).toBeVisible();
    await expect.element(screen.getByText("17")).toBeVisible();
    await expect.element(screen.getByText(/caducan el/i)).toBeVisible();

    // Open RequestHolidayModal and submit
    await screen.getByRole("button", { name: /Pedir vacaciones/ }).click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();
    await screen.getByRole("button", { name: "Enviar solicitud" }).click();

    expect(workerClient.holidays.request.mutate).toHaveBeenCalledWith({
      fromDate: "2026-12-26",
      toDate: "2026-12-26",
    });

    // Pending request appears and can be cancelled
    await expect.element(screen.getByRole("button", { name: "Cancelar solicitud" })).toBeVisible();
    await screen.getByRole("button", { name: "Cancelar solicitud" }).click();
    await screen.getByRole("button", { name: "Sí, cancelar" }).click();

    expect(workerClient.holidays.cancel.mutate).toHaveBeenCalledWith({ id: "hol-new-1" });
    await expect.element(screen.getByText("Solicitud de vacaciones cancelada.")).toBeVisible();
  });

  it("renders read-only Agenda appointments and switches dates", async () => {
    const desktopClient = createMockDesktopClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[2]!,
    });
    const workerClient = createMockWorkerClient();
    const screen = render(() => (
      <WorkerApp desktopClient={desktopClient} workerClient={workerClient} initialUrl="/citas" />
    ));

    await expect.element(screen.getByRole("region", { name: "Agenda" })).toBeVisible();
    await expect.element(screen.getByText("SALITRE")).toBeVisible();
    await expect.element(screen.getByText("Ana L.")).toBeVisible();
    await expect.element(screen.getByText("Limpieza Facial Profunda")).toBeVisible();
    await expect.element(screen.getByText("Piel sensible")).toBeVisible();

    // Switch to next day
    await screen.getByRole("button", { name: "Día siguiente" }).click();
    expect(workerClient.agenda.getDay.query).toHaveBeenCalledTimes(2);
  });
});
