import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminCenterDetail,
  AdminClosureItem,
  AdminHolidaySummaryOutput,
  AdminSettingsOutput,
  AdminWorkerDetail,
  DesktopAuthMeResponse,
  DesktopUser,
  ListAdminClosuresOutput,
  ListAdminWorkersOutput,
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
    {
      id: "hol-pending-1",
      type: "holiday",
      description: "Elena",
      status: "pending",
      centerIndex: null,
      centerLabel: null,
      workerIndex: 1,
      workerLabel: "Elena",
      from: Date.UTC(2026, 6, 6, 0, 0, 0),
      to: Date.UTC(2026, 6, 10, 21, 59, 59),
      fromDate: "2026-07-06",
      toDate: "2026-07-10",
      daysCount: 5,
      created: 1700000001000,
    },
  ];
  let holidaySummary: AdminHolidaySummaryOutput = {
    year: 2026,
    asOfDate: "2026-02-01",
    hasLegacyImportCandidates: false,
    workers: [
      {
        workerId: "1",
        workerIndex: 1,
        workerLabel: "Elena",
        workerFullName: "Elena Ruiz",
        allocatedDays: 22,
        usedDays: 0,
        pendingDays: 7,
        expiredDays: 0,
        availableDays: 15,
        expiringSoonDays: 0,
        nextExpiryDate: null,
        entries: [
          {
            id: "wh-1",
            year: 2026,
            days: 22,
            category: "annual",
            description: "Cuota anual 2026",
            expiresAt: null,
            consumedDays: 7,
            remainingDays: 15,
            expiredDays: 0,
            status: "active",
            created: 1700000000000,
          },
        ],
      },
    ],
  };
  const centers = [
    { id: "salitre", index: 0, label: "SALITRE", color: "#d3edc4", closed: false, physical: true },
    { id: "teatinos", index: 1, label: "TEATINOS", color: "#fde68a", closed: false, physical: true },
  ];
  let adminSettings: AdminSettingsOutput = {
    bookingOnlineEnabled: true,
    cashAdjustments: { salitre: 100, buenaventura: 50 },
    minDaysHolidayRequest: 15,
    sendingCharge: 4.95,
    freeChargeLimit: 50,
    physicalCenters: [
      { id: "salitre", index: 0, label: "SALITRE", color: "#56ab29" },
      { id: "buenaventura", index: 1, label: "BUENAVENTURA", color: "#f59e0b" },
    ],
  };
  let adminCenters: AdminCenterDetail[] = [
    {
      id: "salitre",
      index: 0,
      label: "SALITRE",
      color: "#56ab29",
      address: "C/ Salitre 12",
      phone: "952000001",
      mobile: "600000001",
      closed: false,
      physical: true,
      billRef: "SAL",
      bbvaRef: "BBVA-SAL",
      rooms: ["Cabina 1", "Cabina 2"],
      roomEquipmentUsage: { "Cabina 1": ["Indiba"] },
    },
    {
      id: "buenaventura",
      index: 1,
      label: "BUENAVENTURA",
      color: "#f59e0b",
      address: "C/ Buenaventura 8",
      phone: "952000002",
      mobile: "600000002",
      closed: false,
      physical: true,
      billRef: "BUE",
      bbvaRef: null,
      rooms: ["Cabina A"],
      roomEquipmentUsage: {},
    },
  ];
  let workers: AdminWorkerDetail[] = [
    {
      id: "1",
      index: 1,
      label: "Elena",
      fullName: "Elena Ruiz",
      email: "elena@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0.5,
      autoAcceptHours: false,
      isWaitingList: false,
      deleted: false,
      treatments: [{ id: "TRT-1", duration: 30 }],
    },
  ];
  const treatments = [
    { id: "TRT-1", title: "Higiene Facial", averageDuration: 30, active: true },
    { id: "TRT-2", title: "Manicura Spa", averageDuration: 45, active: true },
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
            scope?: "centers" | "workers" | "all";
            centerIndex?: number;
            type?: string;
          }): Promise<ListAdminClosuresOutput> => ({
            year: input.year,
            availableYears: [2027, 2026],
            centers,
            items: closures.filter((item) => {
              if (
                input.scope === "centers" &&
                item.type !== "bankHoliday" &&
                item.type !== "closure"
              ) {
                return false;
              }
              if (
                input.scope === "workers" &&
                item.type !== "holiday" &&
                item.type !== "exception"
              ) {
                return false;
              }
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
      createWorkerAbsence: {
        mutate: vi.fn(
          async (input: {
            type: "holiday" | "exception";
            workerIndex: number;
            fromDate: string;
            toDate: string;
            description?: string;
          }) => {
            const created: AdminClosureItem = {
              id: `abs-${closures.length + 1}`,
              type: input.type,
              description: input.description ?? "Elena",
              status: "accepted",
              centerIndex: null,
              centerLabel: null,
              workerIndex: input.workerIndex,
              workerLabel: "Elena",
              from: Date.now(),
              to: Date.now(),
              fromDate: input.fromDate,
              toDate: input.toDate,
              daysCount: 1,
              created: Date.now(),
            };
            closures = [...closures, created];
            return created;
          },
        ),
      },
      updateStatus: {
        mutate: vi.fn(async ({ id, status }: { id: string; status: "accepted" | "rejected" }) => {
          closures = closures.map((c) => (c.id === id ? { ...c, status } : c));
          const updated = closures.find((c) => c.id === id)!;
          return { ...updated, emailSent: true };
        }),
      },
      delete: {
        mutate: vi.fn(async ({ id }: { id: string }) => {
          closures = closures.filter((item) => item.id !== id);
          return { id, deleted: true as const };
        }),
      },
    },
    workerHolidays: {
      list: { query: vi.fn(async () => []) },
      create: {
        mutate: vi.fn(
          async (input: {
            workerIndexes: number[];
            year: number;
            days: number;
            category: "annual" | "carryover" | "extra" | "adjustment";
            description: string;
            expiresAt?: string | null;
          }) => {
            const newEntry = {
              id: `wh-new-${Date.now()}`,
              year: input.year,
              days: input.days,
              category: input.category,
              description: input.description,
              expiresAt: input.expiresAt ?? null,
              consumedDays: 0,
              remainingDays: input.days,
              expiredDays: 0,
              status: "active" as const,
              created: Date.now(),
            };
            holidaySummary = {
              ...holidaySummary,
              workers: holidaySummary.workers.map((w) =>
                input.workerIndexes.includes(w.workerIndex)
                  ? {
                      ...w,
                      allocatedDays: w.allocatedDays + input.days,
                      availableDays: w.availableDays + input.days,
                      entries: [...w.entries, newEntry],
                    }
                  : w,
              ),
            };
            return [newEntry];
          },
        ),
      },
      update: { mutate: vi.fn(async () => ({})) },
      delete: { mutate: vi.fn(async ({ id }: { id: string }) => ({ id, deleted: true as const })) },
      importLegacy: {
        mutate: vi.fn(async ({ year }: { year: number }) => ({
          year,
          insertedCount: 1,
          skippedCount: 0,
        })),
      },
      initializeYear: {
        mutate: vi.fn(async ({ fromYear, toYear }: { fromYear: number; toYear: number }) => ({
          fromYear,
          toYear,
          annualInsertedCount: 1,
          carryoverInsertedCount: 0,
          skippedWorkersCount: 0,
        })),
      },
    },
    hr: {
      holidaySummary: {
        query: vi.fn(async () => holidaySummary),
      },
      worktimeSummary: {
        query: vi.fn(async (input: { fromDate: string; toDate: string }) => ({
          fromDate: input.fromDate,
          toDate: input.toDate,
          previousFromDate: "2026-04-01",
          previousToDate: "2026-04-30",
          totalWorkerHours: 160,
          kpis: {
            occupancyRate: 81.5,
            occupancyDeltaPts: 4.2,
            revenueEur: 8400,
            eurPerWorkerHour: 52.5,
            eurPerWorkerHourDeltaPct: 6.1,
            totalWorkedHours: 160,
            totalPlannedHours: 162,
            pendingDays: 1,
            overtimeDays: 2,
            totalAppointments: 190,
            uniqueClients: 142,
            avgAppointmentMinutes: 41,
            appointmentsDeltaPct: 5.5,
          },
          centersList: [
            { id: "salitre", index: 0, label: "SALITRE" },
            { id: "teatinos", index: 1, label: "TEATINOS" },
          ],
          workers: [
            {
              workerId: "1",
              workerIndex: 1,
              workerLabel: "Elena",
              workerFullName: "Elena Ruiz",
              deleted: false,
              hours: 160,
              plannedHours: 162,
              hoursDelta: -2,
              percentage: 100,
              bookedHours: 130.4,
              occupancyRate: 81.5,
              appointmentsCount: 190,
              uniqueClientsCount: 142,
              avgAppointmentMinutes: 41,
              overtimeDays: 2,
              overtimeHours: 1.5,
              pendingDays: 1,
              sickLeaveDays: 0,
            },
          ],
          centers: [
            {
              centerId: "salitre",
              centerIndex: 0,
              centerLabel: "SALITRE",
              revenueEur: 8400,
              openHours: 180,
              workerHours: 160,
              bookedHours: 130.4,
              occupancyRate: 81.5,
              eurPerOpenHour: 46.67,
              eurPerWorkerHour: 52.5,
              appointmentsCount: 190,
            },
          ],
        })),
      },
      hourBook: {
        query: vi.fn(async (input: { fromDate: string; toDate: string }) => ({
          fromDate: input.fromDate,
          toDate: input.toDate,
          workers: [
            {
              workerIndex: 1,
              workerLabel: "Elena",
              workerFullName: "Elena Ruiz",
              totalHours: 9,
              pendingDays: 1,
              entries: [
                {
                  date: "2026-05-04",
                  workerIndex: 1,
                  centerIndex: 0,
                  centerLabel: "SALITRE",
                  fromLabel: "10:00",
                  toLabel: "19:00",
                  hours: 9,
                  status: "worked" as const,
                  overtime: true,
                  note: null,
                },
              ],
            },
          ],
        })),
      },
    },
    settings: {
      get: {
        query: vi.fn(async () => adminSettings),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminSettingsOutput, "physicalCenters">) => {
          adminSettings = {
            ...adminSettings,
            ...input,
          };
          return adminSettings;
        }),
      },
    },
    centers: {
      list: {
        query: vi.fn(async () => ({ centers: adminCenters })),
      },
      update: {
        mutate: vi.fn(
          async (input: {
            id: AdminCenterDetail["id"];
            label: string;
            address: string;
            phone: string;
            mobile: string;
            color: string;
            rooms: string[];
          }) => {
            const idx = adminCenters.findIndex((c) => c.id === input.id);
            const updated: AdminCenterDetail = {
              ...adminCenters[idx]!,
              ...input,
            };
            adminCenters = adminCenters.map((c) => (c.id === input.id ? updated : c));
            return updated;
          },
        ),
      },
    },
    workers: {
      list: {
        query: vi.fn(
          async (input?: { includeDeleted?: boolean }): Promise<ListAdminWorkersOutput> => ({
            workers: input?.includeDeleted ? workers : workers.filter((w) => !w.deleted),
            treatments,
          }),
        ),
      },
      create: {
        mutate: vi.fn(async (input: Omit<AdminWorkerDetail, "id" | "index" | "deleted">) => {
          const nextIndex = workers.reduce((max, w) => Math.max(max, w.index), 0) + 1;
          const created: AdminWorkerDetail = {
            ...input,
            id: String(nextIndex),
            index: nextIndex,
            deleted: false,
          };
          workers = [...workers, created];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminWorkerDetail, "index" | "deleted">) => {
          workers = workers.map((w) => (w.id === input.id ? { ...w, ...input } : w));
          return workers.find((w) => w.id === input.id)!;
        }),
      },
      delete: {
        mutate: vi.fn(async ({ id }: { id: string }) => {
          workers = workers.map((w) => (w.id === id ? { ...w, deleted: true, email: "" } : w));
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

  it("manages workers in /empleados Equipo tab (add treatment, adjust duration, create, soft-delete)", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/empleados" />);

    await expect.element(screen.getByRole("region", { name: "Empleados" })).toBeVisible();
    await expect.element(screen.getByLabelText("Nombre completo")).toHaveValue("Elena Ruiz");

    // Add treatment and adjust duration +15'
    await screen.getByRole("button", { name: /\+ Manicura Spa/ }).click();
    await screen.getByRole("button", { name: "Sumar 15 minutos a Manicura Spa" }).click();
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.workers.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "1",
        treatments: [
          { id: "TRT-1", duration: 30 },
          { id: "TRT-2", duration: 60 },
        ],
      }),
    );

    // Create a new worker
    await screen.getByRole("button", { name: "+ Nuevo empleado" }).click();
    await screen.getByLabelText("Nombre completo").fill("Laura Gómez");
    await screen.getByLabelText("Nombre calendario").fill("Laura");
    await screen.getByLabelText("Correo personal").fill("laura@inandoutbelleza.es");
    await screen.getByRole("button", { name: "Crear empleado" }).click();

    expect(adminClient.workers.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Laura Gómez",
        label: "Laura",
        email: "laura@inandoutbelleza.es",
      }),
    );

    // Soft-delete the newly created worker
    await screen.getByRole("button", { name: "Eliminar (baja)" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Confirmar baja de empleado" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Confirmar baja" }).click();

    expect(adminClient.workers.delete.mutate).toHaveBeenCalledWith({ id: "2" });
  });

  it("manages worker holidays, approvals, and calendar timeline in /empleados Vacaciones y Bajas tab", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/empleados" />);

    await screen.getByRole("tab", { name: "Vacaciones y Bajas" }).click();
    await expect.element(screen.getByText(/Pendientes de aprobar \(1\)/)).toBeVisible();

    // Approve pending holiday request
    await screen.getByRole("button", { name: "Aprobar" }).first().click();
    await expect.element(screen.getByRole("dialog", { name: "Confirmar acción" })).toBeVisible();
    await screen.getByRole("button", { name: "Confirmar" }).click();
    expect(adminClient.closures.updateStatus.mutate).toHaveBeenCalledWith({
      id: "hol-pending-1",
      status: "accepted",
    });

    // Add extra days to worker ledger
    await screen.getByRole("button", { name: "+ Añadir días" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Añadir días de vacaciones" }))
      .toBeVisible();
    await screen.getByRole("spinbutton", { name: "Días" }).fill("2");
    await screen.getByLabelText("Descripción del movimiento").fill("Bonus antigüedad");
    await screen.getByRole("button", { name: "Guardar" }).click();
    expect(adminClient.workerHolidays.create.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerIndexes: [1],
        days: 2,
        description: "Bonus antigüedad",
      }),
    );

    // Open timeline modal
    await screen.getByRole("button", { name: "Calendario Vacaciones" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Calendario de Vacaciones" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Cerrar" }).click();
  });

  it("displays KPIs, worker performance, center stats, and Libro de Firmas in Horas y Rendimiento tab", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/empleados" />);

    await screen.getByRole("tab", { name: "Horas y Rendimiento" }).click();
    await expect.element(screen.getByText("Ocupación en cabina").first()).toBeVisible();
    await expect.element(screen.getByText("81.5%")).toBeVisible();
    await expect.element(screen.getByText("Rendimiento por empleada")).toBeVisible();
    await expect.element(screen.getByText("Rendimiento por centro")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Descargar PDF Libro Firmas" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "PDF", exact: true }))
      .toBeVisible();

    // Switching center and preset preserves selection and triggers filtered queries
    const centerSelect = screen.getByLabelText("Filtrar por centro");
    await centerSelect.selectOptions("0");
    await expect.element(centerSelect).toHaveValue("0");
    await screen.getByRole("button", { name: "Mes anterior" }).click();
    await expect.element(centerSelect).toHaveValue("0");
    expect(adminClient.hr.worktimeSummary.query).toHaveBeenCalledWith(
      expect.objectContaining({ centerIndex: 0 }),
    );
  });

  it("renders Envía Documentos tab with subject input and PDF dropzone", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/empleados" />);

    await screen.getByRole("tab", { name: "Envía Documentos" }).click();
    await expect
      .element(screen.getByText("Envía Documentos (Nóminas / PDFs)"))
      .toBeVisible();
    await expect.element(screen.getByLabelText("Título del correo")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Seleccionar PDFs" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Ver avance" })).toBeDisabled();
  });

  it("shows pending holidays banner on Inicio and links directly to Vacaciones y Bajas tab", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/" />);

    await expect
      .element(screen.getByText("Hay 1 solicitud de vacaciones pendiente de revisar"))
      .toBeVisible();
    await expect.element(screen.getByText("06/07/2026 – 10/07/2026")).toBeVisible();

    await screen.getByRole("link", { name: /Revisar solicitudes/ }).click();
    await expect
      .element(screen.getByRole("tab", { name: "Vacaciones y Bajas", selected: true }))
      .toBeVisible();
  });

  it("navigates to /ajustes from header and saves global studio settings", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/" />);

    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
    const menuButton = screen.getByRole("button", { name: "Abrir menú de navegación" });
    if (menuButton.query()) {
      await menuButton.click();
    }
    await screen.getByRole("link", { name: "Ajustes" }).click();
    await expect.element(screen.getByRole("heading", { name: "Ajustes Generales" })).toBeVisible();

    await screen.getByLabelText("Días de antelación para pedir vacaciones").fill("20");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.settings.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ minDaysHolidayRequest: 20 }),
    );
    await expect.element(screen.getByText("Ajustes guardados correctamente.")).toBeVisible();
  });

  it("navigates to /centros from header, displays room equipment usage, adds a room, and saves", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/" />);

    await expect.element(screen.getByRole("button", { name: "Logout" })).toBeVisible();
    const menuButton = screen.getByRole("button", { name: "Abrir menú de navegación" });
    if (menuButton.query()) {
      await menuButton.click();
    }
    await screen.getByRole("link", { name: "Centros" }).click();
    await expect.element(screen.getByRole("heading", { name: "SALITRE" })).toBeVisible();
    await expect.element(screen.getByText("En uso por equipos: Indiba")).toBeVisible();

    await screen.getByPlaceholder("Nombre de nueva cabina (ej. Cabina 1)...").fill("Cabina VIP");
    await screen.getByRole("button", { name: "+ Añadir" }).click();
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.centers.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "salitre",
        rooms: ["Cabina 1", "Cabina 2", "Cabina VIP"],
      }),
    );
    await expect.element(screen.getByText("Centro actualizado correctamente.")).toBeVisible();
  });
});
