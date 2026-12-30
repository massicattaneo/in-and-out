import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDemandHeatmapResponse,
  AdminStatisticsOverviewResponse,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { AdminHeader } from "../shell/AdminHeader";
import { EstadisticasPage } from "./EstadisticasPage";

const MOCK_OVERVIEW: AdminStatisticsOverviewResponse = {
  period: {
    fromDate: "2026-05-01",
    toDate: "2026-05-31",
    previousFromDate: "2026-03-31",
    previousToDate: "2026-04-30",
    granularity: "day",
  },
  filters: {
    centers: [
      { id: "salitre", index: 0, label: "Salitre", isPhysical: true },
      { id: "buenaventura", index: 1, label: "Buenaventura", isPhysical: true },
    ],
    workers: [
      { id: "ana", index: 1, label: "Ana", fullName: "Ana Pérez" },
      { id: "lucia", index: 2, label: "Lucía", fullName: "Lucía Gómez" },
    ],
    treatments: [
      { id: "TRT-1", title: "Manicura Semipermanente", type: "Manicura" },
      { id: "TRT-2", title: "Higiene Facial", type: "Facial" },
    ],
  },
  kpis: {
    revenueEur: 14520,
    previousRevenueEur: 12100,
    revenueDeltaPct: 20,
    physicalRevenueEur: 12320,
    previousPhysicalRevenueEur: 10400,
    previousNormalizedPhysicalRevenueEur: 11093.33,
    normalizedRevenueDiffEur: 1226.67,
    avgTicketEur: 58.08,
    previousAvgTicketEur: 55,
    avgTicketDeltaPct: 5.6,
    appointmentsCount: 250,
    previousAppointmentsCount: 220,
    appointmentsDeltaPct: 13.6,
    bookedHours: 198.5,
    previousBookedHours: 180,
    teamShiftHours: 256,
    previousTeamShiftHours: 240,
    teamShiftHoursDeltaPct: 6.7,
    revenuePerShiftHourEur: 48.13,
    previousRevenuePerShiftHourEur: 43.33,
    revenuePerShiftHourDeltaPct: 11.1,
    appointmentsPerShiftHour: 0.98,
    previousAppointmentsPerShiftHour: 0.92,
    appointmentsPerShiftHourDeltaPct: 6.5,
    occupancyRatePct: 77.5,
    previousOccupancyRatePct: 75,
    occupancyDeltaPts: 2.5,
    onlineBookingRatePct: 64.2,
    previousOnlineBookingRatePct: 58.1,
    uniqueClients: 174,
    previousUniqueClients: 160,
    uniqueClientsDeltaPct: 8.8,
    newClientsCount: 29,
    returningClientRatePct: 71.5,
    avgLeadTimeDays: 4.3,
    salesCount: 250,
  },
  timeline: [
    {
      key: "2026-05-01",
      label: "1 May",
      revenueEur: 480,
      appointmentsCount: 8,
      salesCount: 8,
      avgTicketEur: 60,
    },
    {
      key: "2026-05-02",
      label: "2 May",
      revenueEur: 620,
      appointmentsCount: 11,
      salesCount: 11,
      avgTicketEur: 56.36,
    },
  ],
  paymentMix: [
    { method: "tarjeta", label: "Tarjeta (TPV)", amountEur: 9200, sharePct: 63.4, count: 160 },
    { method: "efectivo", label: "Efectivo", amountEur: 3120, sharePct: 21.5, count: 58 },
    { method: "online", label: "Online (Web)", amountEur: 2200, sharePct: 15.1, count: 32 },
  ],
  centersBreakdown: [
    {
      centerId: "salitre",
      label: "Salitre",
      isPhysical: true,
      revenueEur: 8320,
      sharePct: 57.3,
      appointmentsCount: 145,
      salesCount: 140,
      avgTicketEur: 59.43,
      shiftHours: 160,
      occupancyRatePct: 80.5,
      eurPerShiftHour: 52,
    },
    {
      centerId: "online",
      label: "Tienda Online",
      isPhysical: false,
      revenueEur: 2200,
      sharePct: 15.1,
      appointmentsCount: 0,
      salesCount: 32,
      avgTicketEur: 68.75,
      shiftHours: 0,
      occupancyRatePct: null,
      eurPerShiftHour: null,
    },
  ],
  workersRanking: [
    {
      workerId: "ana",
      label: "Ana",
      fullName: "Ana Pérez",
      appointmentsCount: 150,
      bookedHours: 120.5,
      shiftHours: 152,
      occupancyRatePct: 79.3,
      uniqueClients: 110,
      onlineBookingsCount: 96,
      onlineBookingRatePct: 64,
      estimatedRevenueEur: 6400,
      avgTicketEur: 42.67,
      eurPerHour: 53.11,
      eurPerShiftHour: 42.11,
      sharePct: 63.7,
    },
    {
      workerId: "lucia",
      label: "Lucía",
      fullName: "Lucía Gómez",
      appointmentsCount: 100,
      bookedHours: 78,
      shiftHours: 104,
      occupancyRatePct: 75,
      uniqueClients: 74,
      onlineBookingsCount: 64,
      onlineBookingRatePct: 64,
      estimatedRevenueEur: 3650,
      avgTicketEur: 36.5,
      eurPerHour: 46.79,
      eurPerShiftHour: 35.1,
      sharePct: 36.3,
    },
  ],
  categories: [
    {
      type: "Facial",
      appointmentsCount: 85,
      estimatedRevenueEur: 5100,
      totalHours: 85,
      eurPerHour: 60,
      sharePct: 34,
    },
    {
      type: "Manicura",
      appointmentsCount: 165,
      estimatedRevenueEur: 4950,
      totalHours: 123.8,
      eurPerHour: 40,
      sharePct: 66,
    },
  ],
  topTreatments: [
    {
      id: "TRT-2",
      title: "Higiene Facial",
      type: "Facial",
      price: 60,
      durationMin: 60,
      count: 85,
      estimatedRevenueEur: 5100,
      eurPerHour: 60,
      sharePct: 34,
    },
    {
      id: "TRT-1",
      title: "Manicura Semipermanente",
      type: "Manicura",
      price: 30,
      durationMin: 45,
      count: 165,
      estimatedRevenueEur: 4950,
      eurPerHour: 40,
      sharePct: 66,
    },
  ],
  topProducts: [
    {
      id: "PRD-1",
      title: "Aceite Cutículas",
      category: "Uñas",
      count: 14,
      estimatedRevenueEur: 252,
    },
  ],
  topBonuses: [
    {
      id: "TAR-1",
      title: "Bono 5 Manicuras",
      category: "Bono",
      count: 9,
      estimatedRevenueEur: 1080,
    },
  ],
  clients: {
    activeCount: 174,
    newCount: 29,
    returningCount: 124,
    returningRatePct: 71.5,
    avgVisitsPerClient: 1.44,
    segments: [
      { id: "vip", label: "VIP", count: 18, sharePct: 9.5 },
      { id: "recurrent", label: "Recurrentes", count: 106, sharePct: 55.8 },
      { id: "new", label: "1ª visita", count: 50, sharePct: 26.3 },
      { id: "at_risk", label: "En riesgo", count: 16, sharePct: 8.4 },
    ],
    topClients: [
      {
        clientId: "c1",
        name: "María López",
        email: "maria@example.com",
        tel: "600111222",
        visits: 6,
        spentEur: 540,
        avgTicketEur: 90,
        lastVisitMs: Date.UTC(2026, 4, 25),
      },
    ],
    atRiskClients: [
      {
        clientId: "c2",
        name: "Elena Torres",
        email: "elena@example.com",
        tel: "600555666",
        historicalVisits: 4,
        lastVisitMs: Date.UTC(2026, 1, 15),
        daysSinceLastVisit: 105,
      },
    ],
  },
};

const MOCK_HEATMAP: AdminDemandHeatmapResponse = {
  totalBookings: 250,
  totalHours: 198.5,
  hours: [10, 17],
  cells: [
    { dayOfWeek: 2, hour: 10, count: 6, hours: 4.5, estimatedRevenueEur: 180, sharePct: 2.4 },
    { dayOfWeek: 4, hour: 17, count: 28, hours: 24, estimatedRevenueEur: 1420, sharePct: 11.2 },
  ],
  byDay: [
    { dayOfWeek: 1, dayLabel: "Lunes", count: 35, hours: 28, sharePct: 14 },
    { dayOfWeek: 2, dayLabel: "Martes", count: 40, hours: 32, sharePct: 16 },
    { dayOfWeek: 3, dayLabel: "Miércoles", count: 45, hours: 36, sharePct: 18 },
    { dayOfWeek: 4, dayLabel: "Jueves", count: 65, hours: 52, sharePct: 26 },
    { dayOfWeek: 5, dayLabel: "Viernes", count: 65, hours: 50.5, sharePct: 26 },
    { dayOfWeek: 6, dayLabel: "Sábado", count: 0, hours: 0, sharePct: 0 },
    { dayOfWeek: 7, dayLabel: "Domingo", count: 0, hours: 0, sharePct: 0 },
  ],
  byHour: [
    { hour: 10, count: 60, hours: 45, sharePct: 24 },
    { hour: 17, count: 190, hours: 153.5, sharePct: 76 },
  ],
  insights: {
    peakSlot: { dayOfWeek: 4, dayLabel: "Jueves", hour: 17, count: 28, sharePct: 11.2 },
    quietestActiveSlot: { dayOfWeek: 2, dayLabel: "Martes", hour: 10, count: 6, sharePct: 2.4 },
    busiestDay: { dayOfWeek: 4, dayLabel: "Jueves", count: 65, hours: 52, sharePct: 26 },
  },
};

function createMockClient() {
  const overviewQuery = vi.fn().mockResolvedValue(MOCK_OVERVIEW);
  const demandHeatmapQuery = vi.fn().mockResolvedValue(MOCK_HEATMAP);
  const client = {
    statistics: {
      overview: { query: overviewQuery },
      demandHeatmap: { query: demandHeatmapQuery },
    },
  } as unknown as AdminApiClient;
  return { client, overviewQuery, demandHeatmapQuery };
}

function renderWithRouter(client: AdminApiClient, initialUrl = "/estadisticas") {
  const history = createMemoryHistory();
  history.set({ value: initialUrl });
  const screen = render(() => (
    <MemoryRouter
      history={history}
      root={(routeProps) => (
        <div class="flex h-screen flex-col">
          <AdminHeader authenticated={true} onSignOut={() => undefined} />
          <div class="min-h-0 flex-1">{routeProps.children}</div>
        </div>
      )}
    >
      <Route path="/estadisticas" component={() => <EstadisticasPage adminClient={client} />} />
    </MemoryRouter>
  ));
  return { screen, history };
}

describe("EstadisticasPage", () => {
  it("renders executive KPIs, trend chart, centers breakdown, payment mix, and Clientes dropdown", async () => {
    const { client, overviewQuery } = createMockClient();
    const { screen } = renderWithRouter(client);

    await expect.element(screen.getByRole("heading", { name: "Estadísticas" })).toBeVisible();
    await expect.element(screen.getByText("Evolución del periodo")).toBeVisible();
    await expect.element(screen.getByText("Rendimiento por Centro")).toBeVisible();
    await expect.element(screen.getByText("Mix de Métodos de Pago")).toBeVisible();
    await expect.element(screen.getByText("Facturación / Hora")).toBeVisible();
    await expect.element(screen.getByText("+1.227 € más")).toBeVisible();
    await expect.element(screen.getByText("48,13 €")).toBeVisible();
    await expect.element(screen.getByText("Ocupación y Turnos")).toBeVisible();
    await expect.element(screen.getByText("77,5%")).toBeVisible();
    await expect.element(screen.getByText("64,2%")).toBeVisible();
    expect(overviewQuery).toHaveBeenCalledTimes(1);

    await screen.getByRole("button", { name: /Clientes/i }).click();
    await expect.element(screen.getByRole("menuitem", { name: "Fidelización" })).toBeVisible();
    await expect.element(screen.getByRole("menuitem", { name: "Cartera y Stats" })).toBeVisible();
    await expect
      .element(screen.getByRole("menuitem", { name: "Newsletters" }))
      .not.toBeInTheDocument();

    await screen.getByRole("button", { name: /Marketing/i }).click();
    await expect.element(screen.getByRole("menuitem", { name: "Promociones" })).toBeVisible();
    await expect.element(screen.getByRole("menuitem", { name: "Novedades" })).toBeVisible();
    await expect.element(screen.getByRole("menuitem", { name: "Newsletters" })).toBeVisible();
  });

  it("loads demand heatmap on tab switch and filters by worker", async () => {
    const { client, demandHeatmapQuery } = createMockClient();
    const { screen, history } = renderWithRouter(client);

    await screen.getByRole("tab", { name: "Mapa de Demanda" }).click();

    await expect.element(screen.getByText("Mapa de Calor · Día × Hora")).toBeVisible();
    await expect.element(screen.getByText("Jueves · 17:00–18:00")).toBeVisible();
    await expect.element(screen.getByText("Martes · 10:00–11:00")).toBeVisible();
    expect(demandHeatmapQuery).toHaveBeenCalledTimes(1);
    expect(history.get()).toContain("tab=heatmap");

    await screen.getByRole("button", { name: "Ana", exact: true }).click();
    expect(demandHeatmapQuery).toHaveBeenCalledTimes(2);
    expect(demandHeatmapQuery.mock.calls[1]?.[0]).toMatchObject({ workerIds: ["ana"] });
  });

  it("renders services profitability tab", async () => {
    const { client } = createMockClient();
    const { screen, history } = renderWithRouter(client);

    await screen.getByRole("tab", { name: "Servicios y Catálogo" }).click();
    await expect.element(screen.getByText("Higiene Facial")).toBeVisible();
    await expect.element(screen.getByText("Aceite Cutículas")).toBeVisible();
    await expect.element(screen.getByText("Bono 5 Manicuras")).toBeVisible();
    expect(history.get()).toContain("tab=services");
  });

  it("hydrates and syncs date range, center, and tab with URL query string and renders Ranking de Equipo", async () => {
    const { client, overviewQuery } = createMockClient();
    // Return a fresh clone on each call (like real network responses) to ensure select stays synced
    overviewQuery.mockImplementation(() => Promise.resolve(structuredClone(MOCK_OVERVIEW)));

    const { screen, history } = renderWithRouter(
      client,
      "/estadisticas?from=2026-01-01&to=2026-03-31&center=salitre&tab=team",
    );

    await expect.element(screen.getByRole("heading", { name: "Ranking de Equipo" })).toBeVisible();
    await expect.element(screen.getByText("Ana Pérez")).toBeVisible();
    await expect.element(screen.getByText("Lucía Gómez")).toBeVisible();
    await expect.element(screen.getByText("6.400 €")).toBeVisible();
    await expect.element(screen.getByText("152,0 h")).toBeVisible();
    await expect.element(screen.getByText("79,3%")).toBeVisible();
    await expect.element(screen.getByText("42,11 €")).toBeVisible();
    await expect.element(screen.getByLabelText("Filtrar por centro")).toHaveValue("salitre");
    expect(overviewQuery).toHaveBeenCalledWith({
      fromDate: "2026-01-01",
      toDate: "2026-03-31",
      centerId: "salitre",
    });

    await screen.getByLabelText("Filtrar por centro").selectOptions("buenaventura");
    await expect.element(screen.getByLabelText("Filtrar por centro")).toHaveValue("buenaventura");
    expect(history.get()).toContain("center=buenaventura");
    expect(history.get()).toContain("from=2026-01-01");
    expect(history.get()).toContain("to=2026-03-31");
    expect(history.get()).toContain("tab=team");
  });
});
