import { getMadridDateStartEndMs } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { getAdminDemandHeatmap, getAdminStatisticsOverview } from "./adminStatistics.js";

function createFakeDb(collections: Record<string, Array<Record<string, unknown>>>): Db {
  return {
    collection(name: string) {
      const docs = collections[name] ?? [];
      return {
        find() {
          const cursor = {
            sort() {
              return cursor;
            },
            toArray: () => Promise.resolve(docs),
          };
          return cursor;
        },
      };
    },
  } as unknown as Db;
}

const BASE_COLLECTIONS = () => {
  // Reference "now": 2026-05-31 20:00 Madrid
  const nowMs = getMadridDateStartEndMs("2026-05-31").endMs;

  // Current period: 2026-05-01 .. 2026-05-31
  // Previous period: 2026-03-31 .. 2026-04-30
  const may5At10 = getMadridDateStartEndMs("2026-05-05").startMs + 10 * 3_600_000; // Tuesday 10:00
  const may7At17 = getMadridDateStartEndMs("2026-05-07").startMs + 17 * 3_600_000; // Thursday 17:00
  const may14At17 = getMadridDateStartEndMs("2026-05-14").startMs + 17 * 3_600_000; // Thursday 17:00
  const apr10At11 = getMadridDateStartEndMs("2026-04-10").startMs + 11 * 3_600_000;
  const feb15At12 = getMadridDateStartEndMs("2026-02-15").startMs + 12 * 3_600_000; // ~105 days before May 31
  const jan15At12 = getMadridDateStartEndMs("2026-01-15").startMs + 12 * 3_600_000;

  const db = createFakeDb({
    centers: [
      {
        _id: "c1",
        id: "salitre",
        index: 0,
        label: "Salitre",
        address: "Calle Salitre",
        city: "Málaga",
        cap: "29002",
        tel: "951000001",
        isPhysical: true,
        closed: false,
      },
      {
        _id: "c2",
        id: "buenaventura",
        index: 1,
        label: "Buenaventura",
        address: "Calle Buenaventura",
        city: "Málaga",
        cap: "29002",
        tel: "951000002",
        isPhysical: true,
        closed: false,
      },
    ],
    workers: [
      {
        _id: "w1",
        id: "ana",
        index: 1,
        label: "Ana",
        fullName: "Ana Pérez",
        email: "ana@test.com",
        isWaitingList: false,
        deleted: false,
        treatments: [],
        breakTimeDuration: 0,
        autoAcceptHours: 0,
      },
      {
        _id: "w2",
        id: "lucia",
        index: 2,
        label: "Lucía",
        fullName: "Lucía Gómez",
        email: "lucia@test.com",
        isWaitingList: false,
        deleted: false,
        treatments: [],
        breakTimeDuration: 0,
        autoAcceptHours: 0,
      },
    ],
    treatments: [
      {
        _id: "t1",
        id: "TRT-1",
        type: "Manicura",
        title: "Manicura Semipermanente",
        price: 30,
        position: 1,
        photo: "",
        description: "",
        canBookOnline: true,
        active: true,
        averageDuration: 45,
        equipments: [],
        needRoom: false,
        creation: 1,
      },
      {
        _id: "t2",
        id: "TRT-2",
        type: "Facial",
        title: "Higiene Facial",
        price: 60,
        position: 1,
        photo: "",
        description: "",
        canBookOnline: true,
        active: true,
        averageDuration: 60,
        equipments: [],
        needRoom: true,
        creation: 1,
      },
    ],
    products: [
      {
        _id: "p1",
        id: "PRD-1",
        brand: "OPI",
        category: "Uñas",
        title: "Aceite Cutículas",
        quantity: "15ml",
        price: 18,
        position: 1,
        photo: "",
        description: "",
        online: true,
        available: true,
        color: "",
        launchDate: 1,
        visibility: true,
        created: 1,
      },
    ],
    bonusCards: [
      {
        _id: "b1",
        id: "TAR-1",
        position: 1,
        title: "Bono 5 Manicuras",
        description: "",
        price: 120,
        credit: 0,
        from: 1,
        to: 9999999999999,
        treatments: [{ id: "TRT-1", quantity: 5 }],
      },
    ],
    calendars: [],
    users: [
      {
        _id: "client-1",
        created: jan15At12,
        email: "maria@example.com",
        name: "María",
        surname: "López",
        tel: "600111222",
        notifications: { bookReminder: "email", promotions: "email" },
      },
      {
        _id: "client-2",
        created: may5At10,
        email: "sofia@example.com",
        name: "Sofía",
        surname: "Ruiz",
        tel: "600333444",
        notifications: { bookReminder: "email", promotions: "email" },
      },
      {
        _id: "client-risk",
        created: jan15At12,
        email: "elena@example.com",
        name: "Elena",
        surname: "Torres",
        tel: "600555666",
        notifications: { bookReminder: "email", promotions: "email" },
      },
    ],
    bookings: [
      // Current period bookings
      {
        _id: "bk1",
        workerId: "ana",
        summary: "Manicura",
        start: may5At10,
        end: may5At10 + 45 * 60_000,
        duration: 45,
        label: "María",
        processId: 1,
        clientId: "client-1",
        treatments: ["TRT-1"],
        email: "maria@example.com",
        blockedWith: "",
        reminderSent: "",
        created: may5At10 - 3 * 86_400_000,
        source: "client",
      },
      {
        _id: "bk2",
        workerId: "ana",
        summary: "Facial",
        start: may7At17,
        end: may7At17 + 60 * 60_000,
        duration: 60,
        label: "Sofía",
        processId: 1,
        clientId: "client-2",
        treatments: ["TRT-2"],
        email: "sofia@example.com",
        blockedWith: "",
        reminderSent: "",
        created: may7At17 - 1 * 86_400_000,
        source: "admin",
      },
      {
        _id: "bk3",
        workerId: "lucia",
        summary: "Manicura",
        start: may14At17,
        end: may14At17 + 45 * 60_000,
        duration: 45,
        label: "María",
        processId: 1,
        clientId: "client-1",
        treatments: ["TRT-1"],
        email: "maria@example.com",
        blockedWith: "",
        reminderSent: "",
        created: may14At17 - 5 * 86_400_000,
        source: "client",
      },
      // Previous period booking
      {
        _id: "bk-prev",
        workerId: "ana",
        summary: "Manicura",
        start: apr10At11,
        end: apr10At11 + 45 * 60_000,
        duration: 45,
        label: "María",
        processId: 1,
        clientId: "client-1",
        treatments: ["TRT-1"],
        email: "maria@example.com",
        blockedWith: "",
        reminderSent: "",
        created: apr10At11 - 2 * 86_400_000,
        source: "admin",
      },
      // Historical bookings for at-risk client (2 visits, last 105 days ago)
      {
        _id: "bk-risk-1",
        workerId: "ana",
        summary: "Manicura",
        start: jan15At12,
        end: jan15At12 + 45 * 60_000,
        duration: 45,
        label: "Elena",
        processId: 1,
        clientId: "client-risk",
        treatments: ["TRT-1"],
        email: "elena@example.com",
        blockedWith: "",
        reminderSent: "",
        created: jan15At12 - 86_400_000,
        source: "client",
      },
      {
        _id: "bk-risk-2",
        workerId: "ana",
        summary: "Manicura",
        start: feb15At12,
        end: feb15At12 + 45 * 60_000,
        duration: 45,
        label: "Elena",
        processId: 1,
        clientId: "client-risk",
        treatments: ["TRT-1"],
        email: "elena@example.com",
        blockedWith: "",
        reminderSent: "",
        created: feb15At12 - 86_400_000,
        source: "client",
      },
    ],
    cash: [
      {
        _id: "cs1",
        amount: 48,
        clientId: "client-1",
        date: may5At10,
        description: "Venta",
        type: "tarjeta",
        user: "salitre",
        cart: ["TRT-1", "PRD-1"],
      },
      {
        _id: "cs2",
        amount: 60,
        clientId: "client-2",
        date: may7At17,
        description: "Venta",
        type: "efectivo",
        user: "buenaventura",
        cart: ["TRT-2"],
      },
      {
        _id: "cs3",
        amount: 120,
        clientId: "client-1",
        date: may14At17,
        description: "Compra online",
        type: "stripe",
        user: "online",
        cart: ["TAR-1"],
      },
      // Bank deposit should be ignored
      {
        _id: "cs-dep",
        amount: 500,
        clientId: "",
        date: may14At17,
        description: "Deposito en Banco",
        type: "efectivo",
        user: "salitre",
        cart: [],
      },
      // Previous period sale
      {
        _id: "cs-prev",
        amount: 100,
        clientId: "client-1",
        date: apr10At11,
        description: "Venta",
        type: "tarjeta",
        user: "salitre",
        cart: ["TRT-1"],
      },
    ],
  });

  return { db, nowMs };
};

describe("adminStatistics repository", () => {
  it("computes overview KPIs, payment mix, profitability, catalog sales, and retention", async () => {
    const { db, nowMs } = BASE_COLLECTIONS();
    const res = await getAdminStatisticsOverview(
      db,
      { fromDate: "2026-05-01", toDate: "2026-05-31" },
      nowMs,
    );

    expect(res.kpis.revenueEur).toBe(228);
    expect(res.kpis.previousRevenueEur).toBe(100);
    expect(res.kpis.revenueDeltaPct).toBe(128);
    expect(res.kpis.physicalRevenueEur).toBe(108);
    expect(res.kpis.previousPhysicalRevenueEur).toBe(100);
    expect(res.kpis.teamShiftHours).toBe(0);
    expect(res.kpis.previousTeamShiftHours).toBe(0);
    expect(res.kpis.revenuePerShiftHourEur).toBeNull();
    expect(res.kpis.occupancyRatePct).toBeNull();
    expect(res.kpis.salesCount).toBe(3);
    expect(res.kpis.avgTicketEur).toBe(76);
    expect(res.kpis.appointmentsCount).toBe(3);
    expect(res.kpis.previousAppointmentsCount).toBe(1);
    expect(res.kpis.onlineBookingRatePct).toBe(66.7);
    expect(res.kpis.avgLeadTimeDays).toBe(3);
    expect(res.kpis.uniqueClients).toBe(2);
    expect(res.kpis.newClientsCount).toBe(1);

    const tarjeta = res.paymentMix.find((p) => p.method === "tarjeta");
    const efectivo = res.paymentMix.find((p) => p.method === "efectivo");
    const online = res.paymentMix.find((p) => p.method === "online");
    expect(tarjeta?.amountEur).toBe(48);
    expect(efectivo?.amountEur).toBe(60);
    expect(online?.amountEur).toBe(120);

    // Profitability €/h: Facial is 60€/1h = 60€/h; Manicura is 30€/0.75h = 40€/h
    const facial = res.topTreatments.find((t) => t.id === "TRT-2");
    const manicura = res.topTreatments.find((t) => t.id === "TRT-1");
    expect(facial?.eurPerHour).toBe(60);
    expect(manicura?.count).toBe(2);
    expect(manicura?.eurPerHour).toBe(40);

    // Products & bonuses
    expect(res.topProducts[0]?.id).toBe("PRD-1");
    expect(res.topBonuses[0]?.id).toBe("TAR-1");

    // Top client & at-risk client
    expect(res.clients.topClients[0]?.name).toBe("María López");
    expect(res.clients.topClients[0]?.spentEur).toBe(168);
    expect(res.clients.atRiskClients).toHaveLength(1);
    expect(res.clients.atRiskClients[0]?.name).toBe("Elena Torres");
    expect(res.clients.atRiskClients[0]?.historicalVisits).toBe(2);
  });

  it("computes demand heatmap with peak/quiet insights and filters", async () => {
    const { db, nowMs } = BASE_COLLECTIONS();
    const res = await getAdminDemandHeatmap(
      db,
      { fromDate: "2026-05-01", toDate: "2026-05-31" },
      nowMs,
    );

    expect(res.totalBookings).toBe(3);
    // Peak slot should be Thursday (4) at 17:00 with 2 bookings
    expect(res.insights.peakSlot?.dayOfWeek).toBe(4);
    expect(res.insights.peakSlot?.hour).toBe(17);
    expect(res.insights.peakSlot?.count).toBe(2);
    expect(res.insights.busiestDay?.dayOfWeek).toBe(4);

    // Filter by worker lucia -> only 1 booking
    const filtered = await getAdminDemandHeatmap(
      db,
      { fromDate: "2026-05-01", toDate: "2026-05-31", workerIds: ["lucia"] },
      nowMs,
    );
    expect(filtered.totalBookings).toBe(1);
  });

  it("computes worker shift hours, occupancy, online-excluded €/h, and calendar fallback for historical comparisons", async () => {
    // Current period: 2026-05-04 (Mon) .. 2026-05-05 (Tue)  [2 days]
    // Previous period: 2026-05-02 (Sat) .. 2026-05-03 (Sun) -> let's use Mon-Tue previous week?
    // Span = 2 days: 2026-05-04..2026-05-05 => previous is 2026-05-02..2026-05-03.
    const nowMs = getMadridDateStartEndMs("2026-05-05").endMs;
    const may4Start = getMadridDateStartEndMs("2026-05-04").startMs;
    const may5Start = getMadridDateStartEndMs("2026-05-05").startMs;
    const may2Start = getMadridDateStartEndMs("2026-05-02").startMs;

    const db = createFakeDb({
      centers: [
        {
          _id: "c1",
          id: "salitre",
          index: 0,
          label: "Salitre",
          color: "#56ab29",
          address: "Calle Salitre",
          phone: "951000001",
          mobile: "600000001",
          physical: true,
          closed: false,
          billRef: "SAL",
          bbvaRef: null,
          rooms: [],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "" },
        },
      ],
      workers: [
        {
          _id: "w1",
          id: "ana",
          index: 1,
          label: "Ana",
          fullName: "Ana Pérez",
          email: "ana@test.com",
          photo: "",
          isWaitingList: false,
          deleted: false,
          treatments: [],
          breakTimeDuration: 1,
          autoAcceptHours: true,
        },
        {
          _id: "w2",
          id: "lucia",
          index: 2,
          label: "Lucía",
          fullName: "Lucía Gómez",
          email: "lucia@test.com",
          photo: "",
          isWaitingList: false,
          deleted: false,
          treatments: [],
          breakTimeDuration: 0,
          autoAcceptHours: false,
        },
      ],
      treatments: [
        {
          _id: "t1",
          id: "TRT-1",
          type: "Facial",
          title: "Higiene Facial",
          price: 60,
          position: 1,
          photo: "",
          description: "",
          canBookOnline: true,
          active: true,
          averageDuration: 60,
          equipments: [],
          needRoom: false,
          creation: 1,
        },
      ],
      products: [],
      bonusCards: [],
      users: [],
      calendars: [
        {
          _id: "cal1",
          from: getMadridDateStartEndMs("2026-05-01").startMs,
          to: getMadridDateStartEndMs("2026-05-31").endMs,
          exceptions: [],
          weeks: [
            {
              created: 1,
              days: [
                // 0 Sun: nobody
                [],
                // 1 Mon (May 4): Ana 10-18 (overridden by worktime), Lucía 10-14 (fallback 4h)
                [
                  { centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 },
                  { centerIndex: 0, workerIndex: 2, from: 10, to: 14, created: 1 },
                ],
                // 2 Tue (May 5): Ana 10-18 (overridden by not-worked worktime -> 0h), Lucía 10-14 (closed by holiday -> 0h)
                [
                  { centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 },
                  { centerIndex: 0, workerIndex: 2, from: 10, to: 14, created: 1 },
                ],
                [],
                [],
                [],
                // 6 Sat (May 2, previous period, no worktime): Ana 10-18 with 1h break => 7h fallback
                [{ centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 }],
              ],
            },
          ],
        },
      ],
      closures: [
        {
          _id: "cl-hol",
          type: "holiday",
          description: "Vacaciones Lucía",
          status: "accepted",
          workerIndex: 2,
          from: may5Start,
          to: getMadridDateStartEndMs("2026-05-05").endMs,
          created: 1,
        },
      ],
      worktime: [
        // Ana worked 6h on May 4
        {
          _id: "wt1",
          status: "worked",
          created: may4Start,
          from: may4Start + 10 * 3_600_000,
          to: may4Start + 16 * 3_600_000,
          workerIndex: 1,
          centerIndex: 0,
        },
        // Ana marked not-worked on May 5 -> must NOT fall back to calendar!
        {
          _id: "wt2",
          status: "not-worked",
          created: may5Start,
          from: may5Start + 10 * 3_600_000,
          to: may5Start + 18 * 3_600_000,
          workerIndex: 1,
          centerIndex: 0,
        },
      ],
      bookings: [
        // Current: Ana has two overlapping 1h bookings 10:00-11:00 and 10:30-11:30 => raw 2h, merged 1.5h
        {
          _id: "bk1",
          workerId: "ana",
          summary: "Facial",
          start: may4Start + 10 * 3_600_000,
          end: may4Start + 11 * 3_600_000,
          duration: 60,
          label: "C1",
          processId: 1,
          clientId: "c1",
          treatments: ["TRT-1"],
          email: "c1@test.com",
          blockedWith: "",
          reminderSent: "",
          created: may4Start - 86_400_000,
          source: "client",
        },
        {
          _id: "bk2",
          workerId: "ana",
          summary: "Facial",
          start: may4Start + 10.5 * 3_600_000,
          end: may4Start + 11.5 * 3_600_000,
          duration: 60,
          label: "C2",
          processId: 1,
          clientId: "c2",
          treatments: ["TRT-1"],
          email: "c2@test.com",
          blockedWith: "",
          reminderSent: "",
          created: may4Start - 86_400_000,
          source: "admin",
        },
        // Current: Lucía has 1 booking (1h) during her 4h calendar fallback shift => 25% occupancy
        {
          _id: "bk3",
          workerId: "lucia",
          summary: "Facial",
          start: may4Start + 11 * 3_600_000,
          end: may4Start + 12 * 3_600_000,
          duration: 60,
          label: "C3",
          processId: 1,
          clientId: "c3",
          treatments: ["TRT-1"],
          email: "c3@test.com",
          blockedWith: "",
          reminderSent: "",
          created: may4Start - 86_400_000,
          source: "admin",
        },
        // Previous: Ana had 1 booking (1.4h -> 84 min) during her 7h fallback shift => 20% occupancy
        {
          _id: "bk-prev",
          workerId: "ana",
          summary: "Facial",
          start: may2Start + 11 * 3_600_000,
          end: may2Start + 12.4 * 3_600_000,
          duration: 84,
          label: "C1",
          processId: 1,
          clientId: "c1",
          treatments: ["TRT-1"],
          email: "c1@test.com",
          blockedWith: "",
          reminderSent: "",
          created: may2Start - 86_400_000,
          source: "admin",
        },
      ],
      cash: [
        // Current: 500 € physical (salitre) + 300 € online (excluded from €/h!)
        {
          _id: "cs-phys",
          amount: 500,
          clientId: "c1",
          date: may4Start + 12 * 3_600_000,
          description: "Venta",
          type: "tarjeta",
          user: "salitre",
          cart: ["TRT-1"],
        },
        {
          _id: "cs-online",
          amount: 300,
          clientId: "c1",
          date: may4Start + 13 * 3_600_000,
          description: "Online",
          type: "stripe",
          user: "online",
          cart: [],
        },
        // Previous: 280 € physical on 7h fallback => 40 €/h
        {
          _id: "cs-prev",
          amount: 280,
          clientId: "c1",
          date: may2Start + 12 * 3_600_000,
          description: "Venta",
          type: "tarjeta",
          user: "salitre",
          cart: ["TRT-1"],
        },
      ],
    });

    const res = await getAdminStatisticsOverview(
      db,
      { fromDate: "2026-05-04", toDate: "2026-05-05" },
      nowMs,
    );

    // Current shift hours: Ana 6h (worktime; May 5 not-worked = 0) + Lucía 4h (calendar fallback; May 5 holiday = 0) = 10h
    expect(res.kpis.teamShiftHours).toBe(10);
    // Previous shift hours: Ana Sat May 2 calendar 10-18 minus 1h break = 7h
    expect(res.kpis.previousTeamShiftHours).toBe(7);
    expect(res.kpis.teamShiftHoursDeltaPct).toBe(42.9);

    // Total revenue includes online (800€), physical revenue excludes online (500€)
    expect(res.kpis.revenueEur).toBe(800);
    expect(res.kpis.physicalRevenueEur).toBe(500);
    expect(res.kpis.previousPhysicalRevenueEur).toBe(280);
    // 500€ / 10h = 50€/h vs 280€ / 7h = 40€/h => +25% (+100€ at equal hours: 500 vs 400)
    expect(res.kpis.previousNormalizedPhysicalRevenueEur).toBe(400);
    expect(res.kpis.normalizedRevenueDiffEur).toBe(100);
    expect(res.kpis.revenuePerShiftHourEur).toBe(50);
    expect(res.kpis.previousRevenuePerShiftHourEur).toBe(40);
    expect(res.kpis.revenuePerShiftHourDeltaPct).toBe(25);

    // Appointments per shift hour: 3 / 10 = 0.3 vs 1 / 7 = 0.14 => +114.3%
    expect(res.kpis.appointmentsPerShiftHour).toBe(0.3);
    expect(res.kpis.previousAppointmentsPerShiftHour).toBe(0.14);
    expect(res.kpis.appointmentsPerShiftHourDeltaPct).toBe(114.3);

    // Occupancy uses merged intervals: (1.5h + 1h) / 10h = 25% vs 1.4h / 7h = 20% => +5 pts
    expect(res.kpis.occupancyRatePct).toBe(25);
    expect(res.kpis.previousOccupancyRatePct).toBe(20);
    expect(res.kpis.occupancyDeltaPts).toBe(5);

    // Worker ranking includes shift hours, occupancy, and €/h turno vs €/h cabina
    const ana = res.workersRanking.find((w) => w.workerId === "ana");
    const lucia = res.workersRanking.find((w) => w.workerId === "lucia");
    expect(ana?.shiftHours).toBe(6);
    expect(ana?.bookedHours).toBe(2);
    expect(ana?.occupancyRatePct).toBe(25); // 1.5h merged / 6h
    expect(ana?.eurPerHour).toBe(60); // 120€ / 2h booked
    expect(ana?.eurPerShiftHour).toBe(20); // 120€ / 6h shift

    expect(lucia?.shiftHours).toBe(4);
    expect(lucia?.occupancyRatePct).toBe(25); // 1h / 4h
    expect(lucia?.eurPerShiftHour).toBe(15); // 60€ / 4h

    // Centers breakdown: physical center has shift metrics, online center has null
    const salitre = res.centersBreakdown.find((c) => c.centerId === "salitre");
    const onlineCenter = res.centersBreakdown.find((c) => c.centerId === "online");
    expect(salitre?.shiftHours).toBe(10);
    expect(salitre?.occupancyRatePct).toBe(25);
    expect(salitre?.eurPerShiftHour).toBe(50);
    expect(onlineCenter?.shiftHours).toBe(0);
    expect(onlineCenter?.occupancyRatePct).toBeNull();
    expect(onlineCenter?.eurPerShiftHour).toBeNull();
  });

  it("clamps ongoing today calendar fallback shifts at nowMs and respects center closures", async () => {
    // Now: 2026-05-04 (Mon) at 14:00 Madrid
    const may4Start = getMadridDateStartEndMs("2026-05-04").startMs;
    const nowMs = may4Start + 14 * 3_600_000;
    const may3Start = getMadridDateStartEndMs("2026-05-03").startMs;

    const db = createFakeDb({
      centers: [
        {
          _id: "c1",
          id: "salitre",
          index: 0,
          label: "Salitre",
          color: "#56ab29",
          address: "Calle Salitre",
          phone: "951000001",
          mobile: "600000001",
          physical: true,
          closed: false,
          billRef: "SAL",
          bbvaRef: null,
          rooms: [],
          google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "" },
        },
      ],
      workers: [
        {
          _id: "w1",
          id: "ana",
          index: 1,
          label: "Ana",
          fullName: "Ana Pérez",
          email: "ana@test.com",
          photo: "",
          isWaitingList: false,
          deleted: false,
          treatments: [],
          breakTimeDuration: 0,
          autoAcceptHours: true,
        },
      ],
      treatments: [],
      products: [],
      bonusCards: [],
      users: [],
      calendars: [
        {
          _id: "cal1",
          from: getMadridDateStartEndMs("2026-05-01").startMs,
          to: getMadridDateStartEndMs("2026-05-31").endMs,
          exceptions: [],
          weeks: [
            {
              created: 1,
              days: [
                // 0 Sun (May 3, previous period): closed by bankHoliday -> 0h
                [{ centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 }],
                // 1 Mon (May 4, today): 10-18 clamped at 14:00 -> 4h elapsed
                [{ centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 }],
                [],
                [],
                [],
                [],
                [],
              ],
            },
          ],
        },
      ],
      closures: [
        {
          _id: "cl-bank",
          type: "bankHoliday",
          description: "Festivo local",
          centerIndex: 0,
          from: may3Start,
          to: getMadridDateStartEndMs("2026-05-03").endMs,
          created: 1,
        },
      ],
      worktime: [],
      bookings: [],
      cash: [],
    });

    const res = await getAdminStatisticsOverview(
      db,
      { fromDate: "2026-05-04", toDate: "2026-05-04" },
      nowMs,
    );

    expect(res.kpis.teamShiftHours).toBe(4);
    expect(res.kpis.previousTeamShiftHours).toBe(0);
    expect(res.workersRanking).toHaveLength(1);
    expect(res.workersRanking[0]?.workerId).toBe("ana");
    expect(res.workersRanking[0]?.shiftHours).toBe(4);
    expect(res.workersRanking[0]?.occupancyRatePct).toBe(0);
    expect(res.workersRanking[0]?.eurPerShiftHour).toBe(0);
  });
});
