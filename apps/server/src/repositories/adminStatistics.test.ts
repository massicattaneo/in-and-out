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
});
