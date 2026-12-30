import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminDashboardOverviewResponse, DesktopUser } from "@in-and-out/domain";
import { MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { HomePage } from "./HomePage";

const MOCK_USER: DesktopUser = {
  id: "maxi",
  name: "Maxi",
  subject: "maxi@inandoutbelleza.es",
  adminLevel: 2,
  kind: "admin",
  permissions: { pages: [], centers: [] },
  otp: [],
};

function buildMockOverview(hasPendingHoliday = true): AdminDashboardOverviewResponse {
  return {
    generatedAt: Date.now(),
    todayDate: "2026-05-13",
    currentYear: 2026,
    currentQuarter: 2,
    alerts: {
      bookingOnlineEnabled: false,
      pendingHolidaysCount: hasPendingHoliday ? 1 : 0,
      pendingProductOrdersCount: 2,
      highCashThresholdEur: 1500,
      highCashCentersCount: 1,
    },
    pendingHolidays: hasPendingHoliday
      ? [
          {
            id: "hol-1",
            type: "holiday",
            description: "Vacaciones julio",
            status: "pending",
            centerIndex: null,
            centerLabel: null,
            workerIndex: 1,
            workerLabel: "Ana",
            from: 1782864000000,
            to: 1783295999999,
            fromDate: "2026-07-01",
            toDate: "2026-07-05",
            daysCount: 5,
            created: 1778000000000,
          },
        ]
      : [],
    today: {
      date: "2026-05-13",
      revenueTotalEur: 950.5,
      revenueCardEur: 600,
      revenueCashEur: 200.5,
      revenueOnlineEur: 150,
      revenueLastWeekSameDayEur: 800,
      revenueDeltaPct: 18.8,
      appointmentsCount: 18,
      bookedHours: 22.5,
      scheduledHours: 30,
      occupancyPct: 75,
      centers: [
        {
          centerId: "salitre",
          centerIndex: 0,
          label: "Salitre",
          color: "#86efac",
          revenueEur: 550.5,
          cardEur: 350,
          cashEur: 200.5,
          appointmentsCount: 11,
          bookedHours: 14,
          scheduledHours: 16,
          occupancyPct: 87.5,
        },
        {
          centerId: "buenaventura",
          centerIndex: 1,
          label: "Buenaventura",
          color: "#fda4af",
          revenueEur: 250,
          cardEur: 250,
          cashEur: 0,
          appointmentsCount: 7,
          bookedHours: 8.5,
          scheduledHours: 14,
          occupancyPct: 60.7,
        },
      ],
    },
    upcomingAbsences: [
      {
        id: "abs-1",
        type: "holiday",
        label: "Eva",
        description: "Descanso",
        fromDate: "2026-05-12",
        toDate: "2026-05-14",
        daysCount: 3,
        isToday: true,
      },
    ],
    cashDrawers: {
      totalDrawerCashEur: 2050,
      centers: [
        {
          centerId: "salitre",
          label: "Salitre",
          color: "#86efac",
          drawerCashEur: 1650,
          adjustmentEur: 200,
          isHighCash: true,
        },
        {
          centerId: "buenaventura",
          label: "Buenaventura",
          color: "#fda4af",
          drawerCashEur: 400,
          adjustmentEur: 0,
          isHighCash: false,
        },
      ],
    },
    quarterlyVat: {
      year: 2026,
      totalVatPayableEur: 5300,
      quarters: [
        {
          quarter: 1,
          label: "Q1",
          isCurrent: false,
          isFuture: false,
          inputsEur: 18000,
          deductibleOutputsEur: 5000,
          vatPayableEur: 2730,
        },
        {
          quarter: 2,
          label: "Q2",
          isCurrent: true,
          isFuture: false,
          inputsEur: 17000,
          deductibleOutputsEur: 4762,
          vatPayableEur: 2570,
        },
        {
          quarter: 3,
          label: "Q3",
          isCurrent: false,
          isFuture: true,
          inputsEur: 0,
          deductibleOutputsEur: 0,
          vatPayableEur: 0,
        },
        {
          quarter: 4,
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
      giftsValidCount: 3,
      giftsValidEur: 450,
      giftsExpiredCount: 1,
      giftsExpiredEur: 90,
      bonusesValidCount: 5,
      bonusesValidEur: 750,
      bonusesExpiredCount: 2,
      bonusesExpiredEur: 120,
      totalActiveLiabilityEur: 1200,
    },
    comparisons: {
      month: {
        label: "Mayo 2026",
        currentEur: 15000,
        previousEur: 12000,
        deltaPct: 25,
        currentPhysicalEur: 13950,
        previousNormalizedEur: 10500,
        normalizedDiffEur: 3450,
        currentShiftHours: 300,
        previousShiftHours: 320,
        shiftHoursDeltaPct: -6.3,
        currentEurPerHour: 46.5,
        previousEurPerHour: 35,
        eurPerHourDeltaPct: 32.9,
        projectedEur: 35769,
        elapsedDays: 13,
        totalDays: 31,
      },
      quarter: {
        label: "Q2 2026",
        currentEur: 45000,
        previousEur: 40000,
        deltaPct: 12.5,
        currentPhysicalEur: 41584,
        previousNormalizedEur: 36616,
        normalizedDiffEur: 4968,
        currentShiftHours: 920,
        previousShiftHours: 960,
        shiftHoursDeltaPct: -4.2,
        currentEurPerHour: 45.2,
        previousEurPerHour: 39.8,
        eurPerHourDeltaPct: 13.6,
        projectedEur: null,
        elapsedDays: 43,
        totalDays: 91,
      },
      year: {
        label: "Año 2026",
        currentEur: 120000,
        previousEur: 100000,
        deltaPct: 20,
        currentPhysicalEur: 113040,
        previousNormalizedEur: 91680,
        normalizedDiffEur: 21360,
        currentShiftHours: 2400,
        previousShiftHours: 2500,
        shiftHoursDeltaPct: -4,
        currentEurPerHour: 47.1,
        previousEurPerHour: 38.2,
        eurPerHourDeltaPct: 23.3,
        projectedEur: null,
        elapsedDays: 133,
        totalDays: 365,
      },
    },
  };
}

describe("HomePage", () => {
  it("renders CEO executive dashboard sections and alerts", async () => {
    const overviewQuery = vi.fn(async () => buildMockOverview(true));
    const client = {
      dashboard: { overview: { query: overviewQuery } },
      closures: { updateStatus: { mutate: vi.fn() } },
    } as unknown as AdminApiClient;

    const screen = render(() => (
      <MemoryRouter>
        <Route path="/" component={() => <HomePage user={MOCK_USER} adminClient={client} />} />
      </MemoryRouter>
    ));

    await expect.element(screen.getByText("Hola, Maxi")).toBeVisible();
    await expect.element(screen.getByText("Reservas online desactivadas")).toBeVisible();
    await expect.element(screen.getByText("2 pedidos online pendientes de envío")).toBeVisible();
    await expect.element(screen.getByText("Pulso de Hoy")).toBeVisible();
    await expect.element(screen.getByText("75% ocupado")).toBeVisible();
    await expect.element(screen.getByText("Efectivo en Caja")).toBeVisible();
    await expect.element(screen.getByText("Depositar")).toBeVisible();
    await expect.element(screen.getByText("IVA Estimado 2026")).toBeVisible();
    await expect.element(screen.getByText("Pasivos Online Activos")).toBeVisible();
    await expect
      .element(screen.getByText("Ritmo del Negocio (Comparativa Interanual)"))
      .toBeVisible();
    await expect.element(screen.getByText("+3.450 € más")).toBeVisible();
    await expect.element(screen.getByText("Proyección cierre")).toBeVisible();
  });

  it("allows approving a pending holiday inline and refreshes dashboard", async () => {
    let pending = true;
    const overviewQuery = vi.fn(async () => buildMockOverview(pending));
    const updateStatus = vi.fn(async () => {
      pending = false;
      return { ok: true as const };
    });

    const client = {
      dashboard: { overview: { query: overviewQuery } },
      closures: { updateStatus: { mutate: updateStatus } },
    } as unknown as AdminApiClient;

    const screen = render(() => (
      <MemoryRouter>
        <Route path="/" component={() => <HomePage user={MOCK_USER} adminClient={client} />} />
      </MemoryRouter>
    ));

    const approveBtn = screen.getByRole("button", { name: "Aprobar" });
    await expect.element(approveBtn).toBeVisible();
    await approveBtn.click();

    await expect.element(screen.getByText("Vacaciones de Ana aprobadas.")).toBeVisible();
    expect(updateStatus).toHaveBeenCalledWith({ id: "hol-1", status: "accepted" });
    expect(overviewQuery).toHaveBeenCalledTimes(2);
  });
});
