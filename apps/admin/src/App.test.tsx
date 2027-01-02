import type { AdminApiClient } from "@in-and-out/api-client";
import {
  DEFAULT_SEASONAL_ANIMATIONS,
  type AdminBeautyPartyDetail,
  type AdminBonusDetail,
  type AdminCalendarDetail,
  type AdminCenterDetail,
  type AdminClosureItem,
  type AdminEquipmentDetail,
  type AdminHolidaySummaryOutput,
  type AdminNewsDetail,
  type AdminProcessDetail,
  type AdminProductDetail,
  type AdminPromotionDetail,
  type AdminSettingsOutput,
  type AdminTreatmentDetail,
  type AdminWorkerDetail,
  type DesktopAuthMeResponse,
  type DesktopUser,
  type ListAdminClosuresOutput,
  type ListAdminWorkersOutput,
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
    {
      id: "teatinos",
      index: 1,
      label: "TEATINOS",
      color: "#fde68a",
      closed: false,
      physical: true,
    },
  ];
  let adminSettings: AdminSettingsOutput = {
    bookingOnlineEnabled: true,
    aiModeEnabled: true,
    cashAdjustments: { salitre: 100, buenaventura: 50 },
    cashDrawerRawTotals: { salitre: 250.75, buenaventura: -50 },
    minDaysHolidayRequest: 15,
    sendingCharge: 4.95,
    freeChargeLimit: 50,
    seasonalAnimations: { ...DEFAULT_SEASONAL_ANIMATIONS },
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
  let adminEquipments: AdminEquipmentDetail[] = [
    {
      id: "EQUI-1",
      label: "Indiba",
      installations: [{ centerId: "salitre", quantity: 1, rooms: ["Cabina 1"] }],
      linkedTreatments: ["Facial: Indiba Facial"],
    },
  ];
  let adminProcesses: AdminProcessDetail[] = [
    {
      processId: 1,
      summary: "Limpieza cabina",
      duration: 0.25,
      treatments: ["TRT-1"],
    },
  ];
  let adminCalendars: AdminCalendarDetail[] = [
    {
      id: "cal-1",
      from: Date.UTC(2026, 0, 5, 0, 0, 0),
      to: Date.UTC(2026, 11, 31, 22, 59, 59),
      fromDate: "2026-01-05",
      toDate: "2026-12-31",
      weeks: [
        {
          created: 1001,
          days: [[], [], [], [], [], [], []],
        },
      ],
      exceptions: [],
    },
  ];
  let adminTreatments: AdminTreatmentDetail[] = [
    {
      id: "TRT-1",
      type: "Facial",
      title: "Indiba Facial",
      price: 65,
      position: 1,
      photo: "",
      description: "<p>Tratamiento facial</p>",
      canBookOnline: true,
      active: true,
      averageDuration: 60,
      equipments: ["EQUI-1"],
      needRoom: true,
      creation: 1700000000000,
    },
  ];
  let adminProducts: AdminProductDetail[] = [
    {
      id: "PRD-1",
      brand: "Natura Bissé",
      category: "Facial",
      title: "Crema Vitamina C",
      quantity: "50 ml",
      price: 89,
      position: 2,
      photo: "",
      description: "<p>Antioxidante</p>",
      online: true,
      available: true,
      created: 1700000000000,
    },
  ];
  let adminBonuses: AdminBonusDetail[] = [
    {
      id: "TAR-1",
      position: 1,
      title: "Bono 5 Indiba",
      description: "<p>Pack 5</p>",
      price: 280,
      credit: 0,
      from: Date.UTC(2026, 0, 1),
      to: Date.UTC(2026, 11, 31),
      fromDate: "2026-01-01",
      toDate: "2026-12-31",
      treatments: [{ id: "TRT-1", quantity: 5 }],
    },
  ];
  let adminBeautyParties: AdminBeautyPartyDetail[] = [
    {
      id: "BEA-1",
      title: "Beauty Party Gold",
      price: 199,
      photo: "",
      description: "<p>Gold</p>",
      created: 1700000000000,
    },
  ];
  let adminPromotions: AdminPromotionDetail[] = [
    {
      id: "PROM-1",
      title: "Promo Verano",
      description: "<p>Verano</p>",
      photo: "",
      from: Date.UTC(2026, 5, 1),
      to: Date.UTC(2026, 7, 31),
      fromDate: "2026-06-01",
      toDate: "2026-08-31",
      discounts: [{ id: "TRT-1", quantity: 1, multiplier: 0.8, operator: "and" }],
      created: 1700000000000,
    },
  ];
  let adminNews: AdminNewsDetail[] = [
    {
      id: "NOV-1",
      title: "Nueva tecnología Indiba",
      description: "<p>Ya disponible</p>",
      photo: "",
      date: Date.UTC(2026, 4, 15),
      dateStr: "2026-05-15",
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
      accessBlocked: false,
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
    dashboard: {
      overview: {
        query: vi.fn(async () => {
          const pendingHolidays = closures.filter(
            (item) => item.type === "holiday" && item.status === "pending",
          );
          return {
            generatedAt: Date.now(),
            todayDate: "2026-05-13",
            currentYear: 2026,
            currentQuarter: 2 as const,
            alerts: {
              bookingOnlineEnabled: true,
              pendingHolidaysCount: pendingHolidays.length,
              pendingProductOrdersCount: 0,
              highCashThresholdEur: 1500,
              highCashCentersCount: 0,
            },
            pendingHolidays,
            today: {
              date: "2026-05-13",
              revenueTotalEur: 620,
              revenueCardEur: 400,
              revenueCashEur: 120,
              revenueOnlineEur: 100,
              revenueLastWeekSameDayEur: 500,
              revenueDeltaPct: 24,
              appointmentsCount: 14,
              bookedHours: 16.5,
              scheduledHours: 24,
              occupancyPct: 68.8,
              centers: centers.map((c) => ({
                centerId: c.id,
                centerIndex: c.index,
                label: c.label,
                color: c.color,
                revenueEur: 310,
                cardEur: 200,
                cashEur: 110,
                appointmentsCount: 7,
                bookedHours: 8.2,
                scheduledHours: 12,
                occupancyPct: 68.3,
              })),
            },
            upcomingAbsences: [],
            cashDrawers: {
              totalDrawerCashEur: 850,
              centers: centers.map((c) => ({
                centerId: c.id,
                label: c.label,
                color: c.color,
                drawerCashEur: 425,
                adjustmentEur: 0,
                isHighCash: false,
              })),
            },
            quarterlyVat: {
              year: 2026,
              totalVatPayableEur: 4200,
              quarters: [
                {
                  quarter: 1 as const,
                  label: "Q1",
                  isCurrent: false,
                  isFuture: false,
                  inputsEur: 15000,
                  deductibleOutputsEur: 5000,
                  vatPayableEur: 2100,
                },
                {
                  quarter: 2 as const,
                  label: "Q2",
                  isCurrent: true,
                  isFuture: false,
                  inputsEur: 14000,
                  deductibleOutputsEur: 4000,
                  vatPayableEur: 2100,
                },
                {
                  quarter: 3 as const,
                  label: "Q3",
                  isCurrent: false,
                  isFuture: true,
                  inputsEur: 0,
                  deductibleOutputsEur: 0,
                  vatPayableEur: 0,
                },
                {
                  quarter: 4 as const,
                  label: "Q4",
                  isCurrent: false,
                  isFuture: true,
                  inputsEur: 0,
                  deductibleOutputsEur: 0,
                  vatPayableEur: 0,
                },
              ],
            },
            liabilities: {
              giftsValidCount: 4,
              giftsValidEur: 480,
              giftsExpiredCount: 1,
              giftsExpiredEur: 80,
              bonusesValidCount: 6,
              bonusesValidEur: 920,
              bonusesExpiredCount: 0,
              bonusesExpiredEur: 0,
              totalActiveLiabilityEur: 1400,
            },
            comparisons: {
              month: {
                label: "Mayo 2026",
                currentEur: 18500,
                previousEur: 16000,
                deltaPct: 15.6,
                currentPhysicalEur: 17460,
                previousNormalizedEur: 14400,
                normalizedDiffEur: 3060,
                currentShiftHours: 360,
                previousShiftHours: 380,
                shiftHoursDeltaPct: -5.3,
                currentEurPerHour: 48.5,
                previousEurPerHour: 40,
                eurPerHourDeltaPct: 21.3,
                projectedEur: 44115,
                elapsedDays: 13,
                totalDays: 31,
              },
              quarter: {
                label: "Q2 2026",
                currentEur: 52000,
                previousEur: 48000,
                deltaPct: 8.3,
                currentPhysicalEur: 49088,
                previousNormalizedEur: 43784,
                normalizedDiffEur: 5304,
                currentShiftHours: 1040,
                previousShiftHours: 1080,
                shiftHoursDeltaPct: -3.7,
                currentEurPerHour: 47.2,
                previousEurPerHour: 42.1,
                eurPerHourDeltaPct: 12.1,
                projectedEur: null,
                elapsedDays: 43,
                totalDays: 91,
              },
              year: {
                label: "Año 2026",
                currentEur: 148000,
                previousEur: 135000,
                deltaPct: 9.6,
                currentPhysicalEur: 141810,
                previousNormalizedEur: 125280,
                normalizedDiffEur: 16530,
                currentShiftHours: 2900,
                previousShiftHours: 3000,
                shiftHoursDeltaPct: -3.3,
                currentEurPerHour: 48.9,
                previousEurPerHour: 43.2,
                eurPerHourDeltaPct: 13.2,
                projectedEur: null,
                elapsedDays: 133,
                totalDays: 365,
              },
            },
          };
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
              workerEmail: "elena@inandoutbelleza.es",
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
              pendingDateList: ["2026-05-12"],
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
      sendWorktimeReminder: {
        mutate: vi.fn(async (input: { recipientEmail: string }) => ({
          sentTo: input.recipientEmail,
          sentAt: Date.now(),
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
    equipments: {
      list: {
        query: vi.fn(async () => ({
          equipments: adminEquipments,
          centers: adminCenters.map((c) => ({
            id: c.id,
            index: c.index,
            label: c.label,
            color: c.color,
            rooms: c.rooms,
          })),
        })),
      },
      create: {
        mutate: vi.fn(
          async (input: {
            label: string;
            installations: AdminEquipmentDetail["installations"];
          }) => {
            const created: AdminEquipmentDetail = {
              id: `EQUI-${adminEquipments.length + 1}`,
              label: input.label,
              installations: input.installations,
              linkedTreatments: [],
            };
            adminEquipments = [...adminEquipments, created];
            return created;
          },
        ),
      },
      update: {
        mutate: vi.fn(
          async (input: {
            id: AdminEquipmentDetail["id"];
            label: string;
            installations: AdminEquipmentDetail["installations"];
          }) => {
            const updated: AdminEquipmentDetail = {
              ...(adminEquipments.find((e) => e.id === input.id) ?? {
                id: input.id,
                linkedTreatments: [],
              }),
              label: input.label,
              installations: input.installations,
            };
            adminEquipments = adminEquipments.map((e) => (e.id === input.id ? updated : e));
            return updated;
          },
        ),
      },
      delete: {
        mutate: vi.fn(async (input: { id: string }) => {
          adminEquipments = adminEquipments.filter((e) => e.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    processes: {
      list: {
        query: vi.fn(async () => ({
          processes: adminProcesses,
          treatments: [
            { id: "TRT-1", type: "Facial", title: "Indiba Facial" },
            { id: "TRT-2", type: "Manicura", title: "Manicura Semipermanente" },
          ],
        })),
      },
      create: {
        mutate: vi.fn(
          async (input: { summary: string; duration: number; treatments: string[] }) => {
            const created: AdminProcessDetail = {
              processId: adminProcesses.length + 1,
              ...input,
            };
            adminProcesses = [...adminProcesses, created];
            return created;
          },
        ),
      },
      update: {
        mutate: vi.fn(async (input: AdminProcessDetail) => {
          adminProcesses = adminProcesses.map((p) => (p.processId === input.processId ? input : p));
          return input;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { processId: number }) => {
          adminProcesses = adminProcesses.filter((p) => p.processId !== input.processId);
          return { deleted: true as const, processId: input.processId };
        }),
      },
    },
    calendars: {
      list: {
        query: vi.fn(async () => ({
          calendars: adminCalendars,
          centers: adminSettings.physicalCenters,
          workers: [{ id: "1", index: 1, label: "Elena", fullName: "Elena Ruiz", deleted: false }],
        })),
      },
      create: {
        mutate: vi.fn(async (input: { fromDate: string; toDate: string }) => {
          const created: AdminCalendarDetail = {
            id: `cal-${adminCalendars.length + 1}`,
            from: Date.parse(input.fromDate),
            to: Date.parse(input.toDate),
            fromDate: input.fromDate,
            toDate: input.toDate,
            weeks: [],
            exceptions: [],
          };
          adminCalendars = [created, ...adminCalendars];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(
          async (input: {
            id: string;
            fromDate?: string;
            toDate?: string;
            weeks?: AdminCalendarDetail["weeks"];
            exceptions?: AdminCalendarDetail["exceptions"];
          }) => {
            const prev = adminCalendars.find((c) => c.id === input.id)!;
            const updated: AdminCalendarDetail = {
              ...prev,
              fromDate: input.fromDate ?? prev.fromDate,
              toDate: input.toDate ?? prev.toDate,
              weeks: input.weeks ?? prev.weeks,
              exceptions: input.exceptions ?? prev.exceptions,
            };
            adminCalendars = adminCalendars.map((c) => (c.id === input.id ? updated : c));
            return updated;
          },
        ),
      },
      clone: {
        mutate: vi.fn(async (input: { id: string; changeDate: string }) => {
          const prev = adminCalendars.find((c) => c.id === input.id)!;
          const created: AdminCalendarDetail = {
            ...prev,
            id: `cal-clone-${adminCalendars.length + 1}`,
            fromDate: input.changeDate,
          };
          adminCalendars = [created, ...adminCalendars];
          return { closed: prev, created };
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: string }) => {
          adminCalendars = adminCalendars.filter((c) => c.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    treatments: {
      list: {
        query: vi.fn(async () => ({
          treatments: adminTreatments,
          equipments: [{ id: "EQUI-1" as const, label: "Indiba" }],
          types: ["Facial"],
        })),
      },
      create: {
        mutate: vi.fn(async (input: Omit<AdminTreatmentDetail, "id" | "creation">) => {
          const created: AdminTreatmentDetail = {
            ...input,
            id: `TRT-${adminTreatments.length + 1}` as AdminTreatmentDetail["id"],
            creation: Date.now(),
          };
          adminTreatments = [...adminTreatments, created];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminTreatmentDetail, "creation">) => {
          const prev = adminTreatments.find((t) => t.id === input.id)!;
          const updated: AdminTreatmentDetail = { ...prev, ...input };
          adminTreatments = adminTreatments.map((t) => (t.id === input.id ? updated : t));
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminTreatmentDetail["id"] }) => {
          adminTreatments = adminTreatments.filter((t) => t.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    products: {
      list: {
        query: vi.fn(async () => ({
          products: adminProducts,
          brands: ["Natura Bissé"],
          categories: ["Facial"],
        })),
      },
      create: {
        mutate: vi.fn(async (input: Omit<AdminProductDetail, "id" | "created">) => {
          const created: AdminProductDetail = {
            ...input,
            id: `PRD-${adminProducts.length + 1}` as AdminProductDetail["id"],
            created: Date.now(),
          };
          adminProducts = [...adminProducts, created];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminProductDetail, "created">) => {
          const prev = adminProducts.find((p) => p.id === input.id)!;
          const updated: AdminProductDetail = { ...prev, ...input };
          adminProducts = adminProducts.map((p) => (p.id === input.id ? updated : p));
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminProductDetail["id"] }) => {
          adminProducts = adminProducts.filter((p) => p.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    bonuses: {
      list: {
        query: vi.fn(async () => ({
          bonuses: adminBonuses,
          treatments: [{ id: "TRT-1" as const, type: "Facial", title: "Indiba Facial", price: 65 }],
        })),
      },
      create: {
        mutate: vi.fn(async (input: Omit<AdminBonusDetail, "id" | "from" | "to">) => {
          const created: AdminBonusDetail = {
            ...input,
            id: `TAR-${adminBonuses.length + 1}` as AdminBonusDetail["id"],
            from: Date.parse(input.fromDate),
            to: Date.parse(input.toDate),
          };
          adminBonuses = [...adminBonuses, created];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminBonusDetail, "from" | "to">) => {
          const prev = adminBonuses.find((b) => b.id === input.id)!;
          const updated: AdminBonusDetail = { ...prev, ...input };
          adminBonuses = adminBonuses.map((b) => (b.id === input.id ? updated : b));
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminBonusDetail["id"] }) => {
          adminBonuses = adminBonuses.filter((b) => b.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    beautyParties: {
      list: {
        query: vi.fn(async () => ({ beautyParties: adminBeautyParties })),
      },
      create: {
        mutate: vi.fn(async (input: Omit<AdminBeautyPartyDetail, "id" | "created">) => {
          const created: AdminBeautyPartyDetail = {
            ...input,
            id: `BEA-${adminBeautyParties.length + 1}` as AdminBeautyPartyDetail["id"],
            created: Date.now(),
          };
          adminBeautyParties = [...adminBeautyParties, created];
          return created;
        }),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminBeautyPartyDetail, "created">) => {
          const prev = adminBeautyParties.find((b) => b.id === input.id)!;
          const updated: AdminBeautyPartyDetail = { ...prev, ...input };
          adminBeautyParties = adminBeautyParties.map((b) => (b.id === input.id ? updated : b));
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminBeautyPartyDetail["id"] }) => {
          adminBeautyParties = adminBeautyParties.filter((b) => b.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    promotions: {
      list: {
        query: vi.fn(async () => ({
          promotions: adminPromotions,
          targets: [
            {
              id: "TRT-1",
              kind: "treatment" as const,
              groupLabel: "Tratamientos",
              label: "Facial: Indiba Facial",
              price: 65,
            },
          ],
        })),
      },
      create: {
        mutate: vi.fn(
          async (input: Omit<AdminPromotionDetail, "id" | "from" | "to" | "created">) => {
            const created: AdminPromotionDetail = {
              ...input,
              id: `PROM-${adminPromotions.length + 1}` as AdminPromotionDetail["id"],
              from: Date.parse(input.fromDate),
              to: Date.parse(input.toDate),
              created: Date.now(),
            };
            adminPromotions = [...adminPromotions, created];
            return created;
          },
        ),
      },
      update: {
        mutate: vi.fn(async (input: Omit<AdminPromotionDetail, "from" | "to" | "created">) => {
          const prev = adminPromotions.find((p) => p.id === input.id)!;
          const updated: AdminPromotionDetail = { ...prev, ...input };
          adminPromotions = adminPromotions.map((p) => (p.id === input.id ? updated : p));
          return updated;
        }),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminPromotionDetail["id"] }) => {
          adminPromotions = adminPromotions.filter((p) => p.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
      },
    },
    news: {
      list: {
        query: vi.fn(async () => ({ news: adminNews })),
      },
      create: {
        mutate: vi.fn(
          async (input: {
            title: string;
            description: string;
            photo: string;
            dateStr?: string;
          }) => {
            const created: AdminNewsDetail = {
              id: `NOV-${adminNews.length + 1}` as AdminNewsDetail["id"],
              title: input.title,
              description: input.description,
              photo: input.photo,
              date: Date.now(),
              dateStr: input.dateStr ?? "2026-05-15",
            };
            adminNews = [created, ...adminNews];
            return created;
          },
        ),
      },
      update: {
        mutate: vi.fn(
          async (input: {
            id: AdminNewsDetail["id"];
            title: string;
            description: string;
            photo: string;
            dateStr?: string;
          }) => {
            const prev = adminNews.find((n) => n.id === input.id)!;
            const updated: AdminNewsDetail = {
              ...prev,
              title: input.title,
              description: input.description,
              photo: input.photo,
              dateStr: input.dateStr ?? prev.dateStr,
            };
            adminNews = adminNews.map((n) => (n.id === input.id ? updated : n));
            return updated;
          },
        ),
      },
      delete: {
        mutate: vi.fn(async (input: { id: AdminNewsDetail["id"] }) => {
          adminNews = adminNews.filter((n) => n.id !== input.id);
          return { deleted: true as const, id: input.id };
        }),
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
          workers = workers.map((w) =>
            w.id === id ? { ...w, deleted: true, accessBlocked: true } : w,
          );
          return {
            id,
            deleted: true as const,
            confirmedPendingWorktimes: 0,
            closedOpenBajas: 0,
          };
        }),
      },
      sendAppGuide: {
        mutate: vi.fn(async (input: { workerIds: string[] }) => ({
          sentCount: input.workerIds.length,
          failedCount: 0,
          results: input.workerIds.map((workerId) => ({
            workerId,
            workerLabel: workers.find((w) => w.id === workerId)?.label ?? workerId,
            email: workers.find((w) => w.id === workerId)?.email ?? null,
            ok: true,
            error: null,
          })),
        })),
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

    // Open worker app guide modal and send instructions with link
    await screen.getByRole("button", { name: "Enviar guía app ✉" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Enviar guía de la App de Empleadas" }))
      .toBeVisible();
    await expect
      .element(screen.getByLabelText("Enlace de la App de Empleadas"))
      .toHaveValue("https://www.inandoutbelleza.es/worker/");
    await screen.getByRole("button", { name: "Enviar guía (1)" }).click();
    expect(adminClient.workers.sendAppGuide.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerIds: ["1"],
        appUrl: "https://www.inandoutbelleza.es/worker/",
      }),
    );
    await expect
      .element(screen.getByText("Guía de la App enviada correctamente a 1 empleada."))
      .toBeVisible();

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
    await expect.element(screen.getByText("81,5%")).toBeVisible();
    await expect.element(screen.getByText("Rendimiento por empleada")).toBeVisible();
    await expect.element(screen.getByText("Rendimiento por centro")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Descargar PDF Libro Firmas" }))
      .toBeVisible();
    await expect.element(screen.getByRole("button", { name: "PDF", exact: true })).toBeVisible();

    // Clicking the pending count opens the reminder modal and sends an email
    await screen.getByTitle("Enviar recordatorio a Elena para marcar horas pendientes").click();
    await expect
      .element(screen.getByRole("dialog", { name: "Recordatorio de horas pendientes" }))
      .toBeVisible();
    await expect
      .element(screen.getByLabelText("Email de la empleada"))
      .toHaveValue("elena@inandoutbelleza.es");
    await screen.getByRole("button", { name: "Enviar recordatorio" }).click();
    expect(adminClient.hr.sendWorktimeReminder.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        workerId: "1",
        recipientEmail: "elena@inandoutbelleza.es",
        bodyText: expect.stringContaining("https://www.inandoutbelleza.es/worker/"),
      }),
    );
    await expect
      .element(
        screen.getByText("Recordatorio de fichaje enviado a Elena (elena@inandoutbelleza.es)."),
      )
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
    await expect.element(screen.getByText("Envía Documentos (Nóminas / PDFs)")).toBeVisible();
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
      .element(screen.getByText("1 solicitud de vacaciones pendiente de revisar"))
      .toBeVisible();
    await expect.element(screen.getByText("06/07/2026 – 10/07/2026")).toBeVisible();

    await screen.getByRole("link", { name: /Gestionar en Empleados/ }).click();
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
    await screen.getByRole("link", { name: "Ajustes", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "Ajustes Generales" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "AI Mode en la web" })).toBeVisible();

    await screen.getByLabelText("Habilitado").click();
    await expect.element(screen.getByLabelText("Deshabilitado")).toBeVisible();
    await expect.element(screen.getByText("350,75 €")).toBeVisible();
    await screen.getByRole("button", { name: "Poner a 0" }).first().click();
    await screen.getByLabelText("Días de antelación para pedir vacaciones").fill("20");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.settings.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        aiModeEnabled: false,
        minDaysHolidayRequest: 20,
        cashAdjustments: { salitre: -250.75, buenaventura: 50 },
      }),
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

  it("manages equipments in /equipos (view linked treatments, create new equipment)", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/equipos" />);

    await expect.element(screen.getByRole("heading", { name: "Indiba" })).toBeVisible();
    await expect.element(screen.getByText(/Facial: Indiba Facial/)).toBeVisible();

    await screen.getByLabelText("Nombre del equipo *").fill("Indiba Elite");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();
    expect(adminClient.equipments.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "EQUI-1", label: "Indiba Elite" }),
    );
    await expect.element(screen.getByText("Equipo actualizado correctamente.")).toBeVisible();
  });

  it("manages quick appointments in /citas-rapidas", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/citas-rapidas" />);

    await expect.element(screen.getByRole("heading", { name: "Limpieza cabina" })).toBeVisible();
    await screen.getByLabelText("Duración *").selectOptions("0.5");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();
    expect(adminClient.processes.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ processId: 1, duration: 0.5 }),
    );
    await expect.element(screen.getByText("Cita rápida actualizada correctamente.")).toBeVisible();
  });

  it("manages shifts in full-width /calendario matrix (add worker L-V, inline edit, coverage view, save)", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/calendario" />);

    await expect.element(screen.getByLabelText("Seleccionar horario")).toBeVisible();

    // Add Elena to SALITRE across L-V via modal
    await screen.getByRole("button", { name: "+ Añadir empleada" }).first().click();
    await expect
      .element(screen.getByRole("dialog", { name: "Añadir empleada a SALITRE" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Añadir turno" }).click();

    // Verify Elena row appears with 42.5h (5 * 8.5h)
    await expect.element(screen.getByText("42.5h")).toBeVisible();

    // Click Monday cell to edit inline and apply 12:00-20:00 across L-V
    await screen.getByRole("button", { name: "Elena SALITRE Lunes" }).click();
    await expect
      .element(screen.getByRole("dialog", { name: "Editar turno de Elena" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "12:00–20:00" }).click();
    await screen.getByRole("button", { name: "Aplicar a L–V" }).click();
    await expect.element(screen.getByText("40h")).toBeVisible();

    // Switch center tab to BUENAVENTURA and back to SALITRE
    await screen.getByRole("tab", { name: /BUENAVENTURA/ }).click();
    await expect.element(screen.getByRole("heading", { name: "BUENAVENTURA" })).toBeVisible();
    await screen.getByRole("tab", { name: /SALITRE/ }).click();

    // Switch to Cobertura view
    await screen.getByRole("button", { name: "Cobertura" }).click();
    await expect.element(screen.getByText("Cobertura horaria (09:00 – 21:00)")).toBeVisible();

    // Save changes
    await screen.getByRole("button", { name: "Guardar cambios" }).click();
    expect(adminClient.calendars.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "cal-1" }),
    );
    await expect.element(screen.getByText("Cambios guardados correctamente.")).toBeVisible();
  });

  it("edits a treatment in /tratamientos including EN translation tab", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/tratamientos" />);

    await expect.element(screen.getByRole("heading", { name: /Indiba Facial/ })).toBeVisible();
    await screen.getByRole("tab", { name: /EN · English/ }).click();
    await screen.getByLabelText("Title (EN)").fill("Indiba Facial EN");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.treatments.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "TRT-1",
        translations: expect.objectContaining({
          en: expect.objectContaining({ title: "Indiba Facial EN" }),
        }),
      }),
    );
    await expect.element(screen.getByText("Tratamiento actualizado correctamente.")).toBeVisible();
  });

  it("edits a product in /productos and saves price changes", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/productos" />);

    await expect.element(screen.getByRole("heading", { name: "Crema Vitamina C" })).toBeVisible();
    await screen.getByLabelText("Precio (€) *").fill("95");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.products.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "PRD-1", price: 95 }),
    );
    await expect.element(screen.getByText("Producto actualizado correctamente.")).toBeVisible();
  });

  it("displays real total price in /bonos and saves bonus updates", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/bonos" />);

    await expect.element(screen.getByRole("heading", { name: "Bono 5 Indiba" })).toBeVisible();
    await expect.element(screen.getByText("325,00 €")).toBeVisible();
    const saveButton = screen.getByRole("button", { name: "Guardar cambios" });
    const resetButton = screen.getByRole("button", { name: "Deshacer cambios" });
    await expect.element(saveButton).toBeDisabled();
    await expect.element(resetButton).toBeDisabled();

    // Edit price, verify Deshacer cambios restores original value and disables both buttons
    const priceInput = screen.getByLabelText("Precio (€) *");
    await priceInput.fill("290");
    await expect.element(saveButton).toBeEnabled();
    await expect.element(resetButton).toBeEnabled();
    await resetButton.click();
    await expect.element(priceInput).toHaveValue(280);
    await expect.element(saveButton).toBeDisabled();
    await expect.element(resetButton).toBeDisabled();

    // Edit again and save
    await priceInput.fill("290");
    await saveButton.click();
    await expect.element(screen.getByText("Bono actualizado correctamente.")).toBeVisible();
    await expect.element(saveButton).toBeDisabled();
    await expect.element(resetButton).toBeDisabled();
  });

  it("edits a beauty party in /beauty-parties", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => (
      <AdminApp adminClient={adminClient} initialUrl="/beauty-parties" />
    ));

    await expect.element(screen.getByRole("heading", { name: "Beauty Party Gold" })).toBeVisible();
    await screen.getByLabelText("Precio (€) *").fill("220");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();
    expect(adminClient.beautyParties.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "BEA-1", price: 220 }),
    );
    await expect.element(screen.getByText("Beauty Party actualizada correctamente.")).toBeVisible();
  });

  it("updates operator consistently across promotion discounts in /promociones", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/promociones" />);

    await expect.element(screen.getByRole("heading", { name: "Promo Verano" })).toBeVisible();
    await screen.getByLabelText("Tipo de promo:").selectOptions("or");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.promotions.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "PROM-1",
        discounts: [expect.objectContaining({ id: "TRT-1", operator: "or" })],
      }),
    );
    await expect.element(screen.getByText("Promoción actualizada correctamente.")).toBeVisible();
  });

  it("edits promotion discount using discounted unit price instead of percentage in /promociones", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/promociones" />);

    await expect.element(screen.getByRole("heading", { name: "Promo Verano" })).toBeVisible();
    const priceInput = screen.getByLabelText("Precio promocional (€) para Facial: Indiba Facial");
    await expect.element(priceInput).toHaveValue(52);
    await expect.element(priceInput).toHaveAttribute("step", "1");
    await expect.element(screen.getByText(/−20%/)).toBeVisible();
    await expect.element(screen.getByText("13,00 € (20%)")).toBeVisible();

    const inputElement = priceInput.element();
    await priceInput.click();
    await priceInput.fill("4");
    expect(document.activeElement).toBe(inputElement);
    await priceInput.fill("45");
    expect(document.activeElement).toBe(inputElement);
    await expect.element(screen.getByText(/−31%/)).toBeVisible();
    await expect.element(screen.getByText("20,00 € (31%)")).toBeVisible();

    await screen.getByRole("button", { name: "Guardar cambios" }).click();
    expect(adminClient.promotions.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "PROM-1",
        discounts: [
          expect.objectContaining({
            id: "TRT-1",
            multiplier: expect.closeTo(45 / 65, 6),
          }),
        ],
      }),
    );
    await expect.element(screen.getByText("Promoción actualizada correctamente.")).toBeVisible();
  });

  it("edits a news item in /novedades", async () => {
    const adminClient = createMockAdminClient({
      authenticated: true,
      user: MOCK_ACCOUNTS[1]!,
    });
    const screen = render(() => <AdminApp adminClient={adminClient} initialUrl="/novedades" />);

    await expect
      .element(screen.getByRole("heading", { name: "Nueva tecnología Indiba" }))
      .toBeVisible();
    await screen.getByLabelText("Título *").fill("Indiba 2026");
    await screen.getByRole("button", { name: "Guardar cambios" }).click();

    expect(adminClient.news.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "NOV-1", title: "Indiba 2026" }),
    );
    await expect.element(screen.getByText("Novedad actualizada correctamente.")).toBeVisible();
  });
});
