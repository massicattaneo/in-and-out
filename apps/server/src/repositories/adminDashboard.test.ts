import { DESKTOP_BUY_EXPIRATION_MS, getMadridDateStartEndMs } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { getAdminDashboardOverview } from "./adminDashboard.js";

function createFakeDb(params: {
  collections: Record<string, Array<Record<string, unknown>>>;
  drawerAgg: Array<{ _id: string; total: number }>;
  pendingProductOrdersCount: number;
}): Db {
  return {
    collection(name: string) {
      const docs = params.collections[name] ?? [];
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
        findOne: () => Promise.resolve(docs[0] ?? null),
        countDocuments: () =>
          Promise.resolve(name === "orders" ? params.pendingProductOrdersCount : docs.length),
        aggregate() {
          return {
            toArray: () => Promise.resolve(name === "cash" ? params.drawerAgg : []),
          };
        },
      };
    },
  } as unknown as Db;
}

describe("getAdminDashboardOverview", () => {
  it("computes CEO morning briefing KPIs, occupancy, drawers, VAT, liabilities, and YoY comparisons", async () => {
    // Reference "now": Wednesday 2026-05-13 15:00 Madrid
    const nowMs = getMadridDateStartEndMs("2026-05-13").startMs + 15 * 3_600_000;
    const today10 = getMadridDateStartEndMs("2026-05-13").startMs + 10 * 3_600_000;
    const today12 = getMadridDateStartEndMs("2026-05-13").startMs + 12 * 3_600_000;
    const lastWeek11 = getMadridDateStartEndMs("2026-05-06").startMs + 11 * 3_600_000;
    const may2 = getMadridDateStartEndMs("2026-05-02").startMs + 11 * 3_600_000;
    const feb10 = getMadridDateStartEndMs("2026-02-10").startMs + 11 * 3_600_000;
    const prevYearMay5 = getMadridDateStartEndMs("2025-05-05").startMs + 11 * 3_600_000;
    const prevYearFeb5 = getMadridDateStartEndMs("2025-02-05").startMs + 11 * 3_600_000;

    // 2026-05-13 is Wednesday -> dayOfWeek = 3 (0=Sun, 1=Mon, 2=Tue, 3=Wed)
    const emptyDays: Array<Array<Record<string, unknown>>> = [[], [], [], [], [], [], []];
    emptyDays[3] = [
      { centerIndex: 0, workerIndex: 1, from: 10, to: 18, created: 1 }, // Ana 8h at Salitre
      { centerIndex: 1, workerIndex: 2, from: 10, to: 14, created: 1 }, // Eva 4h at Buenaventura (on holiday today!)
    ];

    const db = createFakeDb({
      pendingProductOrdersCount: 2,
      drawerAgg: [
        { _id: "salitre", total: 1400 },
        { _id: "buenaventura", total: 350 },
      ],
      collections: {
        centers: [
          {
            _id: "c1",
            id: "salitre",
            index: 0,
            label: "Salitre",
            address: "Calle Salitre 1",
            phone: "951000001",
            mobile: "600000001",
            color: "#86efac",
            physical: true,
            closed: false,
            rooms: ["Cabina 1", "Cabina 2"],
            billRef: "14",
            bbvaRef: null,
            google: { latitude: "36.7", longitude: "-4.4", placeId: "gp1", embedSrc: "" },
          },
          {
            _id: "c2",
            id: "buenaventura",
            index: 1,
            label: "Buenaventura",
            address: "Calle Buenaventura 2",
            phone: "951000002",
            mobile: "600000002",
            color: "#fda4af",
            physical: true,
            closed: false,
            rooms: ["Cabina 1"],
            billRef: "15",
            bbvaRef: null,
            google: { latitude: "36.7", longitude: "-4.4", placeId: "gp2", embedSrc: "" },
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
            autoAcceptHours: false,
          },
          {
            _id: "w2",
            id: "eva",
            index: 2,
            label: "Eva",
            fullName: "Eva Ruiz",
            email: "eva@test.com",
            photo: "",
            isWaitingList: false,
            deleted: false,
            treatments: [],
            breakTimeDuration: 0,
            autoAcceptHours: false,
          },
        ],
        settings: [
          {
            _id: "s1",
            bookingOnlineEnabled: false,
            cashAdjustments: { salitre: 200, buenaventura: 50 },
            minDaysHolidayRequest: 15,
            sendingCharge: 5,
            freeChargeLimit: 50,
          },
        ],
        calendars: [
          {
            _id: "cal1",
            from: getMadridDateStartEndMs("2026-01-01").startMs,
            to: getMadridDateStartEndMs("2026-12-31").endMs,
            weeks: [{ created: 1, days: emptyDays }],
            exceptions: [],
          },
        ],
        closures: [
          // Pending holiday request
          {
            _id: "cl-pending",
            type: "holiday",
            description: "Vacaciones verano",
            status: "pending",
            workerIndex: 1,
            from: getMadridDateStartEndMs("2026-07-01").startMs,
            to: getMadridDateStartEndMs("2026-07-05").endMs,
            created: nowMs - 1000,
          },
          // Accepted holiday covering today for Eva
          {
            _id: "cl-eva-today",
            type: "holiday",
            description: "Descanso Eva",
            status: "accepted",
            workerIndex: 2,
            from: getMadridDateStartEndMs("2026-05-12").startMs,
            to: getMadridDateStartEndMs("2026-05-14").endMs,
            created: nowMs - 100_000,
          },
          // Upcoming center closure in 3 days
          {
            _id: "cl-center-soon",
            type: "bankHoliday",
            description: "Festivo local",
            centerIndex: 0,
            from: getMadridDateStartEndMs("2026-05-16").startMs,
            to: getMadridDateStartEndMs("2026-05-16").endMs,
            created: nowMs - 200_000,
          },
        ],
        bookings: [
          // 2h booking for Ana today
          {
            _id: "b1",
            workerId: "ana",
            summary: "Manicura + Pedicura",
            start: today10,
            end: today12,
            duration: 120,
            label: "Cliente 1",
            processId: 0,
            clientId: "u1",
            treatments: ["TRT-1"],
            email: "c1@test.com",
            blockedWith: "",
            reminderSent: "",
            created: today10 - 86_400_000,
          },
        ],
        cash: [
          // Today: Salitre card 120 + Salitre cash 80 + Online stripe 100 = 300 EUR
          {
            _id: "ca1",
            amount: 120,
            clientId: "u1",
            date: today10,
            description: "Servicio",
            type: "tarjeta",
            user: "salitre",
            cart: ["TRT-1"],
          },
          {
            _id: "ca2",
            amount: 80,
            clientId: "u2",
            date: today12,
            description: "Servicio",
            type: "efectivo",
            user: "salitre",
            cart: ["TRT-1"],
          },
          {
            _id: "ca3",
            amount: 100,
            clientId: "u3",
            date: today12,
            description: "Pedido online",
            type: "stripe",
            user: "online",
            cart: [],
          },
          // Bank deposit today (must be excluded from sales!)
          {
            _id: "ca-dep",
            amount: -500,
            clientId: "",
            date: today12,
            description: "Deposito en Banco",
            type: "efectivo",
            user: "salitre",
            isDeposit: true,
            cart: [],
          },
          // Last week same day (May 6): 200 EUR -> delta +50%
          {
            _id: "ca-lw",
            amount: 200,
            clientId: "u1",
            date: lastWeek11,
            description: "Servicio",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
          // Earlier in May 2026: 500 EUR -> May 2026 total = 300 + 200 + 500 = 1000 EUR
          {
            _id: "ca-may2",
            amount: 500,
            clientId: "u1",
            date: may2,
            description: "Servicio",
            type: "tarjeta",
            user: "buenaventura",
            cart: [],
          },
          // Q1 2026: 1000 EUR -> 2026 YTD total = 2000 EUR
          {
            _id: "ca-feb",
            amount: 1000,
            clientId: "u1",
            date: feb10,
            description: "Servicio Q1",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
          // Prev year May 2025: 800 EUR
          {
            _id: "ca-prev-may",
            amount: 800,
            clientId: "u1",
            date: prevYearMay5,
            description: "Servicio 2025",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
          // Prev year Q1 2025: 800 EUR -> 2025 YTD = 1600 EUR
          {
            _id: "ca-prev-feb",
            amount: 800,
            clientId: "u1",
            date: prevYearFeb5,
            description: "Servicio Q1 2025",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
        ],
        bbva: [
          // Q1 deductible expense: -200 EUR -> VAT subject = 1000 - 200 = 800 -> VAT 21% = 168
          {
            _id: "bb1",
            type: "direct-bank-payment",
            amount: -200,
            date: feb10,
            user: "salitre",
            description: "Alquiler",
          },
        ],
        orders: [
          // Active unused gift (150 EUR)
          {
            _id: "ord1",
            amount: 150,
            cart: [],
            created: "2026-04-01",
            timestamp: nowMs - 30 * 86_400_000,
            email: "buyer@test.com",
            payed: true,
            userId: "u1",
            gifts: [
              {
                id: "G1",
                name: "Laura",
                amount: 150,
                cart: [{ id: "TRT-1", used: false }],
                credit: { amount: 0, used: false },
              },
            ],
          },
          // Expired unused gift (90 EUR)
          {
            _id: "ord2",
            amount: 90,
            cart: [],
            created: "2024-01-01",
            timestamp: nowMs - DESKTOP_BUY_EXPIRATION_MS - 10 * 86_400_000,
            email: "old@test.com",
            payed: true,
            userId: "u2",
            gifts: [
              {
                id: "G2",
                name: "Maria",
                amount: 90,
                cart: [],
                credit: { amount: 90, used: false },
              },
            ],
          },
        ],
        bonus: [
          // Active bonus with 50 EUR credit + 2 remaining treatments out of 4 (price 200 -> 100 remaining) = 150 EUR
          {
            _id: "bn1",
            clientId: "u1",
            created: nowMs - 20 * 86_400_000,
            credit: 50,
            finished: false,
            price: 200,
            transactionId: "",
            transactions: [
              { treatmentId: "TRT-1", created: nowMs - 10 * 86_400_000 },
              { treatmentId: "TRT-1", created: nowMs - 5 * 86_400_000 },
            ],
            treatments: ["TRT-1", "TRT-1", "TRT-1", "TRT-1"],
          },
          // Expired bonus with 60 EUR credit
          {
            _id: "bn2",
            clientId: "u2",
            created: nowMs - DESKTOP_BUY_EXPIRATION_MS - 5 * 86_400_000,
            credit: 60,
            finished: false,
            transactionId: "",
            transactions: [],
            treatments: [],
          },
        ],
        treatments: [{ _id: "t1", id: "TRT-1", price: 50 }],
        bonusCards: [],
      },
    });

    const result = await getAdminDashboardOverview(db, nowMs);

    expect(result.todayDate).toBe("2026-05-13");
    expect(result.currentYear).toBe(2026);
    expect(result.currentQuarter).toBe(2);

    // Alerts
    expect(result.alerts.bookingOnlineEnabled).toBe(false);
    expect(result.alerts.pendingHolidaysCount).toBe(1);
    expect(result.alerts.pendingProductOrdersCount).toBe(2);
    expect(result.alerts.highCashCentersCount).toBe(1); // Salitre: 1400 + 200 = 1600 >= 1500

    // Pending holidays & upcoming absences
    expect(result.pendingHolidays).toHaveLength(1);
    expect(result.pendingHolidays[0]?.workerLabel).toBe("Ana");
    expect(result.upcomingAbsences).toHaveLength(2);
    expect(result.upcomingAbsences[0]?.isToday).toBe(true);
    expect(result.upcomingAbsences[0]?.label).toBe("Eva");
    expect(result.upcomingAbsences[1]?.isToday).toBe(false);
    expect(result.upcomingAbsences[1]?.label).toBe("Salitre");

    // Today's revenue & occupancy
    expect(result.today.revenueTotalEur).toBe(300);
    expect(result.today.revenueCardEur).toBe(120);
    expect(result.today.revenueCashEur).toBe(80);
    expect(result.today.revenueOnlineEur).toBe(100);
    expect(result.today.revenueLastWeekSameDayEur).toBe(200);
    expect(result.today.revenueDeltaPct).toBe(50);
    expect(result.today.appointmentsCount).toBe(1);
    expect(result.today.bookedHours).toBe(2);
    // Eva is on holiday so only Ana's 8h count as scheduled!
    expect(result.today.scheduledHours).toBe(8);
    expect(result.today.occupancyPct).toBe(25);

    // Cash drawers
    expect(result.cashDrawers.totalDrawerCashEur).toBe(2000); // 1600 + 400
    expect(result.cashDrawers.centers[0]?.drawerCashEur).toBe(1600);
    expect(result.cashDrawers.centers[0]?.isHighCash).toBe(true);
    expect(result.cashDrawers.centers[1]?.drawerCashEur).toBe(400);
    expect(result.cashDrawers.centers[1]?.isHighCash).toBe(false);

    // Quarterly VAT (real Modelo 303 split: 1000 gross -> 173.55 repercutido, 200 rent/alquiler -> 41.18 soportado = 132.37)
    expect(result.quarterlyVat.quarters).toHaveLength(4);
    expect(result.quarterlyVat.quarters[0]?.vatPayableEur).toBe(132.37);
    expect(result.quarterlyVat.quarters[1]?.isCurrent).toBe(true);
    expect(result.quarterlyVat.quarters[2]?.isFuture).toBe(true);
    expect(result.quarterlyVat.quarters[3]?.isFuture).toBe(true);

    // Liabilities
    expect(result.liabilities.giftsValidCount).toBe(1);
    expect(result.liabilities.giftsValidEur).toBe(150);
    expect(result.liabilities.giftsExpiredCount).toBe(1);
    expect(result.liabilities.giftsExpiredEur).toBe(90);
    expect(result.liabilities.bonusesValidCount).toBe(1);
    expect(result.liabilities.bonusesValidEur).toBe(150);
    expect(result.liabilities.bonusesExpiredCount).toBe(1);
    expect(result.liabilities.bonusesExpiredEur).toBe(60);
    expect(result.liabilities.totalActiveLiabilityEur).toBe(300);

    // YoY comparisons (absolute + shift-hour normalized)
    expect(result.comparisons.month.currentEur).toBe(1000);
    expect(result.comparisons.month.previousEur).toBe(800);
    expect(result.comparisons.month.deltaPct).toBe(25);
    expect(result.comparisons.month.currentShiftHours).toBeGreaterThan(0);
    expect(result.comparisons.month.previousShiftHours).toBeGreaterThan(0);
    expect(result.comparisons.month.currentEurPerHour).not.toBeNull();
    expect(result.comparisons.month.previousEurPerHour).not.toBeNull();
    expect(result.comparisons.year.currentEur).toBe(2000);
    expect(result.comparisons.year.previousEur).toBe(1600);
    expect(result.comparisons.year.deltaPct).toBe(25);
  });

  it("normalizes homepage YoY comparisons by employee shift hours and excludes online sales from €/h", async () => {
    // Reference "now": 2026-05-05 (Tue) 23:00 Madrid -> May 1..5 (2026) vs May 1..5 (2025)
    const nowMs = getMadridDateStartEndMs("2026-05-05").endMs;
    const may4_2026 = getMadridDateStartEndMs("2026-05-04").startMs;
    const may4_2025 = getMadridDateStartEndMs("2025-05-04").startMs;

    const db = createFakeDb({
      pendingProductOrdersCount: 0,
      drawerAgg: [],
      collections: {
        centers: [
          {
            _id: "c1",
            id: "salitre",
            index: 0,
            label: "Salitre",
            address: "Calle Salitre",
            phone: "951000001",
            mobile: "600000001",
            color: "#86efac",
            physical: true,
            closed: false,
            rooms: [],
            billRef: "14",
            bbvaRef: null,
            google: { latitude: "36.7", longitude: "-4.4", placeId: "gp1", embedSrc: "" },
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
        settings: [],
        calendars: [],
        closures: [],
        bookings: [],
        worktime: [
          // 2026: 10h worked, physical revenue 500€ + 200€ online -> 50€/h physical
          {
            _id: "wt-2026",
            status: "worked",
            created: may4_2026,
            from: may4_2026 + 9 * 3_600_000,
            to: may4_2026 + 19 * 3_600_000,
            workerIndex: 1,
            centerIndex: 0,
          },
          // 2025: 20h worked, physical revenue 800€ -> 40€/h physical
          {
            _id: "wt-2025-1",
            status: "worked",
            created: may4_2025,
            from: may4_2025 + 9 * 3_600_000,
            to: may4_2025 + 19 * 3_600_000,
            workerIndex: 1,
            centerIndex: 0,
          },
          {
            _id: "wt-2025-2",
            status: "worked",
            created: may4_2025,
            from: getMadridDateStartEndMs("2025-05-05").startMs + 9 * 3_600_000,
            to: getMadridDateStartEndMs("2025-05-05").startMs + 19 * 3_600_000,
            workerIndex: 1,
            centerIndex: 0,
          },
        ],
        cash: [
          {
            _id: "cs-2026-phys",
            amount: 500,
            clientId: "c1",
            date: may4_2026 + 12 * 3_600_000,
            description: "Venta",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
          {
            _id: "cs-2026-online",
            amount: 200,
            clientId: "c1",
            date: may4_2026 + 13 * 3_600_000,
            description: "Online",
            type: "stripe",
            user: "online",
            cart: [],
          },
          {
            _id: "cs-2025-phys",
            amount: 800,
            clientId: "c1",
            date: may4_2025 + 12 * 3_600_000,
            description: "Venta",
            type: "tarjeta",
            user: "salitre",
            cart: [],
          },
        ],
        bbva: [],
        orders: [],
        bonus: [],
        treatments: [],
        bonusCards: [],
      },
    });

    const res = await getAdminDashboardOverview(db, nowMs);

    // Absolute total dropped: 700€ vs 800€ (-12.5%)
    expect(res.comparisons.month.currentEur).toBe(700);
    expect(res.comparisons.month.previousEur).toBe(800);
    expect(res.comparisons.month.deltaPct).toBe(-12.5);

    // Shift hours halved: 10h vs 20h (-50%)
    expect(res.comparisons.month.currentShiftHours).toBe(10);
    expect(res.comparisons.month.previousShiftHours).toBe(20);
    expect(res.comparisons.month.shiftHoursDeltaPct).toBe(-50);

    // Physical €/h actually grew: 500/10 = 50€/h vs 800/20 = 40€/h (+25%)
    // Equivalent previous physical revenue at 10h = 800 * (10 / 20) = 400€ -> +100€ more!
    expect(res.comparisons.month.currentPhysicalEur).toBe(500);
    expect(res.comparisons.month.previousNormalizedEur).toBe(400);
    expect(res.comparisons.month.normalizedDiffEur).toBe(100);
    expect(res.comparisons.month.currentEurPerHour).toBe(50);
    expect(res.comparisons.month.previousEurPerHour).toBe(40);
    expect(res.comparisons.month.eurPerHourDeltaPct).toBe(25);
  });
});
