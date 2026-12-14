import { computeBbvaExpenseMeta } from "./expenseClassifier.js";
import { computeBbvaEntryTax } from "./vatCalculator.js";
import {
  addDaysToDateStr,
  adminDashboardOverviewResponseSchema,
  BANK_DEPOSIT_DESCRIPTION,
  bbvaEntryTypeSchema,
  bonusCardDocSchema,
  bonusDocSchema,
  bookingDocSchema,
  calendarDocSchema,
  cashDocSchema,
  centerDocSchema,
  closureDocSchema,
  DESKTOP_BUY_EXPIRATION_MS,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  legacyCenterIdSchema,
  MAX_DRAWER_CASH_EUR,
  orderDocSchema,
  settingsDocSchema,
  toMadridClosureDateSpan,
  treatmentDocSchema,
  workerDocSchema,
  type AdminBbvaEntry,
  type AdminClosureItem,
  type AdminDashboardAbsenceItem,
  type AdminDashboardCashDrawerCenter,
  type AdminDashboardOverviewResponse,
  type AdminDashboardQuarterVat,
  type AdminDashboardTodayCenter,
  type BbvaEntryType,
  type BonusDoc,
  type BookingDoc,
  type CalendarDoc,
  type CashDoc,
  type CenterDoc,
  type ClosureDoc,
  type LegacyCenterId,
  type OrderDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
} from "./adminFinance.js";
import { dateRangeOverlaps, resolveDayCalendarSlots } from "./booking.js";

const CASH_STARTING_DATE_MS = new Date("2021-10-12").getTime();
const HIGH_CASH_THRESHOLD_EUR = 1500;
const CARD_PAYMENT_TYPES = new Set(["tarjeta", "stripe", "sabadell"]);
const ONLINE_PAYMENT_TYPES = new Set(["stripe", "sabadell"]);

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateStr(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function clampDateInYear(targetYear: number, month: number, day: number): string {
  const maxDay = daysInMonth(targetYear, month);
  return formatDateStr(targetYear, month, Math.min(day, maxDay));
}

function getQuarterDateBounds(
  year: number,
  quarter: 1 | 2 | 3 | 4,
): { startDate: string; endDate: string } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  return {
    startDate: formatDateStr(year, startMonth, 1),
    endDate: formatDateStr(year, endMonth, daysInMonth(year, endMonth)),
  };
}

function isRealCashSale(c: CashDoc): boolean {
  if (c.amount <= 0) return false;
  if (c.isDeposit) return false;
  if (c.description.trim() === BANK_DEPOSIT_DESCRIPTION) return false;
  return true;
}

function isClientAppointment(b: BookingDoc): boolean {
  if (b.treatments.length > 0) return true;
  if (b.clientId && b.clientId.trim().length > 0) return true;
  if (b.email && b.email.trim().length > 0) return true;
  return false;
}

function getBookingDurationHours(b: BookingDoc): number {
  if (b.end > b.start) return (b.end - b.start) / 3_600_000;
  if (b.duration > 0) return b.duration / 60;
  return 0;
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function normalizeBbvaType(value: unknown, amount: number): BbvaEntryType {
  const parsed = bbvaEntryTypeSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return amount > 0 ? "generic-deposit" : "generic-payment";
}

function normalizeBbvaDoc(doc: Record<string, unknown>): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : Number.NaN;
  const amount =
    typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : Number.NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  const description = typeof doc.description === "string" ? doc.description : "";
  const type = normalizeBbvaType(doc.type, amount);
  const tax = computeBbvaEntryTax({ amount, type, description }, {});
  const expenseMeta = computeBbvaExpenseMeta({ amount, type, description }, {});
  return {
    id,
    date,
    description,
    amount,
    type,
    user: parsedUser.success ? parsedUser.data : null,
    ...tax,
    ...expenseMeta,
  };
}

function computeGiftRemainingEur(
  gift: OrderDoc["gifts"][number],
  priceById: ReadonlyMap<string, number>,
): { hasUnused: boolean; remainingEur: number } {
  const unusedCredit = !gift.credit.used && gift.credit.amount > 0 ? gift.credit.amount : 0;
  const unusedCartItems = gift.cart.filter((item) => !item.used);
  const hasUnused = unusedCredit > 0 || unusedCartItems.length > 0;
  if (!hasUnused) return { hasUnused: false, remainingEur: 0 };

  // If nothing has been used yet, the remaining liability is the exact gift amount
  const allCartUnused = unusedCartItems.length === gift.cart.length;
  const creditIntact = gift.credit.amount <= 0 || !gift.credit.used;
  if (allCartUnused && creditIntact) {
    return { hasUnused: true, remainingEur: Math.max(0, round2(gift.amount)) };
  }

  let catalogSum = 0;
  let missingCount = 0;
  for (const item of unusedCartItems) {
    const price = priceById.get(item.id);
    if (price !== undefined && price > 0) {
      catalogSum += price;
    } else {
      missingCount += 1;
    }
  }

  let estimated = unusedCredit + catalogSum;
  if (missingCount > 0 && gift.cart.length > 0) {
    const fallbackPerItem = Math.max(0, gift.amount - gift.credit.amount) / gift.cart.length;
    estimated += fallbackPerItem * missingCount;
  }

  const capped = gift.amount > 0 ? Math.min(gift.amount, estimated) : estimated;
  return { hasUnused: true, remainingEur: Math.max(0, round2(capped)) };
}

function computeBonusRemainingEur(bonus: BonusDoc, priceById: ReadonlyMap<string, number>): number {
  if (bonus.finished) return 0;

  let remaining = Math.max(0, bonus.credit);

  if (bonus.treatments.length > 0) {
    const usedTreatmentsCount = bonus.transactions.filter(
      (tx) => "treatmentId" in tx && typeof tx.treatmentId === "string",
    ).length;
    const remainingCount = Math.max(0, bonus.treatments.length - usedTreatmentsCount);

    if (remainingCount > 0) {
      const baseValue =
        typeof bonus.price === "number" && bonus.price > 0
          ? bonus.price
          : typeof bonus.payed === "number" && bonus.payed > 0
            ? bonus.payed
            : 0;

      if (baseValue > 0) {
        remaining += (baseValue / bonus.treatments.length) * remainingCount;
      } else {
        // Fallback: average catalog price of treatments in the bonus
        const catalogPrices = bonus.treatments
          .map((code) => priceById.get(code) ?? 0)
          .filter((p) => p > 0);
        if (catalogPrices.length > 0) {
          const avgPrice = catalogPrices.reduce((acc, p) => acc + p, 0) / catalogPrices.length;
          remaining += avgPrice * remainingCount;
        }
      }
    }
  }

  return Math.max(0, round2(remaining));
}

export async function getAdminDashboardOverview(
  db: Db,
  nowMs = Date.now(),
): Promise<AdminDashboardOverviewResponse> {
  const todayParts = getAdminMadridParts(nowMs);
  const todayDate = todayParts.dateStr;
  const currentYear = todayParts.year;
  const currentMonth = todayParts.month;
  const currentDay = todayParts.day;
  const currentQuarter = (Math.floor((currentMonth - 1) / 3) + 1) as 1 | 2 | 3 | 4;

  const todayRange = getMadridDateStartEndMs(todayDate);
  const lastWeekDate = addDaysToDateStr(todayDate, -7);
  const lastWeekRange = getMadridDateStartEndMs(lastWeekDate);
  const upcomingEndDate = addDaysToDateStr(todayDate, 7);

  const prevYearStartMs = getMadridDateStartEndMs(`${currentYear - 1}-01-01`).startMs;
  const currentYearStartMs = getMadridDateStartEndMs(`${currentYear}-01-01`).startMs;
  const currentYearEndMs = getMadridDateStartEndMs(`${currentYear}-12-31`).endMs;

  const [
    rawCenters,
    rawWorkers,
    rawSettings,
    rawCalendars,
    rawClosures,
    rawTodayBookings,
    rawCashWindow,
    rawDrawerAgg,
    rawBbvaYear,
    pendingProductOrdersCount,
    rawGiftOrders,
    rawOpenBonuses,
    rawTreatments,
    rawBonusCards,
  ] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("settings").findOne({}),
    db.collection("calendars").find({}).toArray(),
    db.collection("closures").find({}).sort({ from: 1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: todayRange.startMs, $lte: todayRange.endMs } })
      .toArray(),
    db
      .collection("cash")
      .find({ date: { $gte: prevYearStartMs, $lte: currentYearEndMs } })
      .toArray(),
    db
      .collection("cash")
      .aggregate<{ _id: string; total?: number }>([
        {
          $match: {
            type: "efectivo",
            date: { $gte: CASH_STARTING_DATE_MS, $lte: todayRange.endMs },
          },
        },
        {
          $group: {
            _id: "$user",
            total: { $sum: "$amount" },
          },
        },
      ])
      .toArray(),
    db
      .collection<Record<string, unknown>>("bbva")
      .find({ date: { $gte: currentYearStartMs, $lte: currentYearEndMs } })
      .toArray(),
    db.collection("orders").countDocuments({
      payed: true,
      cart: {
        $elemMatch: {
          used: false,
          id: { $regex: /^PRD-/ },
        },
      },
    }),
    db
      .collection("orders")
      .find({
        payed: true,
        "gifts.0": { $exists: true },
      })
      .toArray(),
    db.collection("bonus").find({ finished: false }).toArray(),
    db
      .collection("treatments")
      .find({}, { projection: { id: 1, price: 1 } })
      .toArray(),
    db
      .collection("bonusCards")
      .find({}, { projection: { id: 1, price: 1 } })
      .toArray(),
  ]);

  // Parse centers & workers
  const centers: CenterDoc[] = [];
  const centerById = new Map<LegacyCenterId, CenterDoc>();
  const centerByIndex = new Map<number, CenterDoc>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    centers.push(parsed.data);
    centerById.set(parsed.data.id, parsed.data);
    centerByIndex.set(parsed.data.index, parsed.data);
  }
  const activePhysicalCenters = centers
    .filter((c) => c.physical && !c.closed)
    .sort((a, b) => a.index - b.index);

  const workers: WorkerDoc[] = [];
  const workerById = new Map<string, WorkerDoc>();
  const workerByIndex = new Map<number, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workers.push(parsed.data);
    workerById.set(parsed.data.id, parsed.data);
    workerByIndex.set(parsed.data.index, parsed.data);
  }

  // Parse settings
  const parsedSettings = rawSettings ? settingsDocSchema.safeParse(rawSettings) : null;
  const bookingOnlineEnabled = parsedSettings?.success
    ? Boolean(parsedSettings.data.bookingOnlineEnabled)
    : true;
  const cashAdjustments: Record<string, number> = parsedSettings?.success
    ? parsedSettings.data.cashAdjustments
    : {};

  // Parse calendars
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }

  // Parse closures → pendingHolidays & upcomingAbsences + today's closed centers/workers
  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }

  const pendingHolidays: AdminClosureItem[] = [];
  const upcomingAbsences: AdminDashboardAbsenceItem[] = [];
  const closedCenterIndexesToday = new Set<number>();
  const closedWorkerIndexesToday = new Set<number>();

  for (const doc of closures) {
    const { fromDate, toDate } = toMadridClosureDateSpan(doc.from, doc.to);
    const daysCount = Math.max(1, diffCalendarDays(fromDate, toDate) + 1);
    const centerIndex = doc.centerIndex ?? null;
    const workerIndex = doc.workerIndex ?? null;
    const centerLabel =
      centerIndex !== null
        ? (centerByIndex.get(centerIndex)?.label ?? `Centro #${centerIndex}`)
        : null;
    const workerLabel =
      workerIndex !== null
        ? (workerByIndex.get(workerIndex)?.label ?? `Empleado #${workerIndex}`)
        : null;

    if (doc.type === "holiday" && doc.status === "pending") {
      const fromYear = Number(fromDate.slice(0, 4));
      if (fromYear >= currentYear) {
        pendingHolidays.push({
          id: doc._id,
          type: doc.type,
          description: doc.description,
          status: doc.status,
          centerIndex,
          centerLabel,
          workerIndex,
          workerLabel,
          from: doc.from,
          to: doc.to,
          fromDate,
          toDate,
          daysCount,
          created: doc.created,
        });
      }
      continue;
    }

    // Track closures active today for occupancy calculation
    const overlapsToday = dateRangeOverlaps(
      todayRange.startMs,
      todayRange.endMs + 1,
      doc.from,
      doc.to + 1,
    );
    if (overlapsToday) {
      if (doc.type === "bankHoliday" || doc.type === "closure") {
        if (doc.centerIndex !== undefined) {
          closedCenterIndexesToday.add(doc.centerIndex);
        } else if (doc.workerIndex === undefined) {
          for (const c of activePhysicalCenters) {
            closedCenterIndexesToday.add(c.index);
          }
        }
      } else if (
        (doc.type === "holiday" && doc.status !== "rejected") ||
        doc.type === "exception"
      ) {
        if (doc.workerIndex !== undefined) {
          closedWorkerIndexesToday.add(doc.workerIndex);
        }
      }
    }

    // Upcoming absences & center closures within [todayDate .. todayDate + 7 days]
    const isRejectedHoliday = doc.type === "holiday" && doc.status === "rejected";
    if (!isRejectedHoliday && toDate >= todayDate && fromDate <= upcomingEndDate) {
      const isToday = fromDate <= todayDate && toDate >= todayDate;
      const label =
        doc.type === "holiday" || doc.type === "exception"
          ? (workerLabel ?? doc.description)
          : (centerLabel ?? "Todos los centros");

      upcomingAbsences.push({
        id: doc._id,
        type: doc.type,
        label,
        description: doc.description,
        fromDate,
        toDate,
        daysCount,
        isToday,
      });
    }
  }

  pendingHolidays.sort((a, b) => a.from - b.from);
  upcomingAbsences.sort((a, b) => {
    if (a.isToday !== b.isToday) return a.isToday ? -1 : 1;
    return a.fromDate.localeCompare(b.fromDate);
  });

  // Parse cash window
  const cashDocs: CashDoc[] = [];
  for (const raw of rawCashWindow) {
    const parsed = cashDocSchema.safeParse(raw);
    if (parsed.success) cashDocs.push(parsed.data);
  }
  const realSales = cashDocs.filter(isRealCashSale);

  // Today's revenue & last-week same day revenue
  let todayRevenueTotal = 0;
  let todayRevenueCard = 0;
  let todayRevenueCash = 0;
  let todayRevenueOnline = 0;
  let lastWeekRevenueTotal = 0;

  const todayRevenueByCenter = new Map<
    LegacyCenterId,
    { total: number; card: number; cash: number }
  >();
  for (const c of activePhysicalCenters) {
    todayRevenueByCenter.set(c.id, { total: 0, card: 0, cash: 0 });
  }

  for (const sale of realSales) {
    if (sale.date >= todayRange.startMs && sale.date <= todayRange.endMs) {
      todayRevenueTotal += sale.amount;
      if (sale.user === "online" || ONLINE_PAYMENT_TYPES.has(sale.type)) {
        todayRevenueOnline += sale.amount;
      } else if (sale.type === "efectivo") {
        todayRevenueCash += sale.amount;
      } else if (sale.type === "tarjeta") {
        todayRevenueCard += sale.amount;
      }

      const bucket = todayRevenueByCenter.get(sale.user);
      if (bucket) {
        bucket.total += sale.amount;
        if (sale.type === "efectivo") {
          bucket.cash += sale.amount;
        } else if (CARD_PAYMENT_TYPES.has(sale.type)) {
          bucket.card += sale.amount;
        }
      }
    } else if (sale.date >= lastWeekRange.startMs && sale.date <= lastWeekRange.endMs) {
      lastWeekRevenueTotal += sale.amount;
    }
  }

  // Today's scheduled hours & appointments per center
  const daySlots = resolveDayCalendarSlots(calendars, todayDate);
  const scheduledHoursByCenterIndex = new Map<number, number>();
  const workerCenterIndexToday = new Map<number, number>();

  for (const slot of daySlots) {
    const worker = workerByIndex.get(slot.workerIndex);
    if (!worker || worker.deleted || worker.isWaitingList) continue;
    if (!workerCenterIndexToday.has(slot.workerIndex)) {
      workerCenterIndexToday.set(slot.workerIndex, slot.centerIndex);
    }
    if (closedCenterIndexesToday.has(slot.centerIndex)) continue;
    if (closedWorkerIndexesToday.has(slot.workerIndex)) continue;

    const hours = Math.max(0, slot.to - slot.from);
    scheduledHoursByCenterIndex.set(
      slot.centerIndex,
      (scheduledHoursByCenterIndex.get(slot.centerIndex) ?? 0) + hours,
    );
  }

  const todayAppointmentsByCenterIndex = new Map<number, { count: number; hours: number }>();
  let totalTodayAppointments = 0;
  let totalTodayBookedHours = 0;

  for (const raw of rawTodayBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const booking = parsed.data;
    if (!isClientAppointment(booking)) continue;

    const worker = workerById.get(booking.workerId);
    if (worker?.isWaitingList) continue;

    const durationHours = getBookingDurationHours(booking);
    totalTodayAppointments += 1;
    totalTodayBookedHours += durationHours;

    const centerIndex = worker ? workerCenterIndexToday.get(worker.index) : undefined;
    if (centerIndex !== undefined) {
      const prev = todayAppointmentsByCenterIndex.get(centerIndex) ?? { count: 0, hours: 0 };
      prev.count += 1;
      prev.hours += durationHours;
      todayAppointmentsByCenterIndex.set(centerIndex, prev);
    }
  }

  let totalTodayScheduledHours = 0;
  const todayCenters: AdminDashboardTodayCenter[] = activePhysicalCenters.map((center) => {
    const rev = todayRevenueByCenter.get(center.id) ?? { total: 0, card: 0, cash: 0 };
    const appt = todayAppointmentsByCenterIndex.get(center.index) ?? { count: 0, hours: 0 };
    const scheduled = scheduledHoursByCenterIndex.get(center.index) ?? 0;
    totalTodayScheduledHours += scheduled;

    return {
      centerId: center.id,
      centerIndex: center.index,
      label: center.label,
      color: center.color,
      revenueEur: round2(rev.total),
      cardEur: round2(rev.card),
      cashEur: round2(rev.cash),
      appointmentsCount: appt.count,
      bookedHours: round1(appt.hours),
      scheduledHours: round1(scheduled),
      occupancyPct: scheduled > 0 ? Math.min(100, round1((appt.hours / scheduled) * 100)) : null,
    };
  });

  // Cash drawers per active physical center
  const drawerRawByCenter = new Map<string, number>();
  for (const row of rawDrawerAgg) {
    if (
      typeof row._id === "string" &&
      typeof row.total === "number" &&
      Number.isFinite(row.total)
    ) {
      drawerRawByCenter.set(row._id, row.total);
    }
  }

  let totalDrawerCashEur = 0;
  let highCashCentersCount = 0;
  const cashDrawerCenters: AdminDashboardCashDrawerCenter[] = activePhysicalCenters.map(
    (center) => {
      const rawAdj = cashAdjustments[center.id];
      const adjustmentEur = typeof rawAdj === "number" && Number.isFinite(rawAdj) ? rawAdj : 0;
      const rawTotal = drawerRawByCenter.get(center.id) ?? 0;
      const drawerCashEur = Math.min(MAX_DRAWER_CASH_EUR, round2(rawTotal + adjustmentEur));
      const isHighCash = drawerCashEur >= HIGH_CASH_THRESHOLD_EUR;
      if (isHighCash) highCashCentersCount += 1;
      totalDrawerCashEur += drawerCashEur;

      return {
        centerId: center.id,
        label: center.label,
        color: center.color,
        drawerCashEur,
        adjustmentEur: round2(adjustmentEur),
        isHighCash,
      };
    },
  );

  // Quarterly VAT (Q1-Q4 of currentYear) reusing exact computeQuarterPreviewData
  const bbvaEntries: AdminBbvaEntry[] = [];
  for (const raw of rawBbvaYear) {
    const parsed = normalizeBbvaDoc(raw);
    if (parsed) bbvaEntries.push(parsed);
  }

  const financeCenters: FinanceCenterInfo[] = centers.map((c) => ({
    id: c.id,
    label: c.label,
    physical: c.physical,
    closed: c.closed,
    billRef: c.billRef,
  }));

  const currentYearFinanceCash: FinanceCashRow[] = cashDocs
    .filter((c) => c.date >= currentYearStartMs && c.date <= currentYearEndMs)
    .map((c) => ({
      id: c._id,
      date: c.date,
      amount: c.amount,
      type: c.type,
      user: c.user,
      clientId: c.clientId,
      description: c.description,
      billNumber: c.billNumber && c.billNumber.trim() ? c.billNumber.trim() : null,
      billInfo: c.billInfo,
    }));

  const quarters: AdminDashboardQuarterVat[] = ([1, 2, 3, 4] as const).map((q) => {
    const { startDate, endDate } = getQuarterDateBounds(currentYear, q);
    const qStartMs = getMadridDateStartEndMs(startDate).startMs;
    const qEndMs = getMadridDateStartEndMs(endDate).endMs;
    const isFuture = q > currentQuarter;

    if (isFuture) {
      return {
        quarter: q,
        label: `Q${q}`,
        isCurrent: false,
        isFuture: true,
        inputsEur: 0,
        deductibleOutputsEur: 0,
        vatPayableEur: 0,
      };
    }

    const preview = computeQuarterPreviewData({
      fromMs: qStartMs,
      toMs: qEndMs,
      centers: financeCenters,
      bbva: bbvaEntries.filter((e) => e.date >= qStartMs && e.date <= qEndMs),
      cash: currentYearFinanceCash.filter((c) => c.date >= qStartMs && c.date <= qEndMs),
      clients: [],
    });

    return {
      quarter: q,
      label: `Q${q}`,
      isCurrent: q === currentQuarter,
      isFuture: false,
      inputsEur: preview.totals.inputsEur,
      deductibleOutputsEur: preview.expensesByType.deductibleOutputsEur,
      vatPayableEur: preview.vatPayableEur,
    };
  });

  const totalVatPayableEur = round2(
    quarters.reduce((acc, q) => acc + (q.isFuture ? 0 : q.vatPayableEur), 0),
  );

  // Price map for partially-used gifts & bonuses
  const priceById = new Map<string, number>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.pick({ id: true, price: true }).safeParse(raw);
    if (parsed.success) priceById.set(parsed.data.id, parsed.data.price);
  }
  for (const raw of rawBonusCards) {
    const parsed = bonusCardDocSchema.pick({ id: true, price: true }).safeParse(raw);
    if (parsed.success) priceById.set(parsed.data.id, parsed.data.price);
  }

  // Liabilities: Online Gifts & Client Bonuses
  let giftsValidCount = 0;
  let giftsValidEur = 0;
  let giftsExpiredCount = 0;
  let giftsExpiredEur = 0;

  for (const raw of rawGiftOrders) {
    const parsed = orderDocSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.payed) continue;
    const order = parsed.data;
    const expired = nowMs - order.timestamp > DESKTOP_BUY_EXPIRATION_MS;

    for (const gift of order.gifts) {
      const { hasUnused, remainingEur } = computeGiftRemainingEur(gift, priceById);
      if (!hasUnused || remainingEur <= 0) continue;
      if (expired) {
        giftsExpiredCount += 1;
        giftsExpiredEur += remainingEur;
      } else {
        giftsValidCount += 1;
        giftsValidEur += remainingEur;
      }
    }
  }

  let bonusesValidCount = 0;
  let bonusesValidEur = 0;
  let bonusesExpiredCount = 0;
  let bonusesExpiredEur = 0;

  for (const raw of rawOpenBonuses) {
    const parsed = bonusDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.finished) continue;
    const bonus = parsed.data;
    const remainingEur = computeBonusRemainingEur(bonus, priceById);
    if (remainingEur <= 0) continue;
    const expired = nowMs - bonus.created > DESKTOP_BUY_EXPIRATION_MS;
    if (expired) {
      bonusesExpiredCount += 1;
      bonusesExpiredEur += remainingEur;
    } else {
      bonusesValidCount += 1;
      bonusesValidEur += remainingEur;
    }
  }

  giftsValidEur = round2(giftsValidEur);
  giftsExpiredEur = round2(giftsExpiredEur);
  bonusesValidEur = round2(bonusesValidEur);
  bonusesExpiredEur = round2(bonusesExpiredEur);

  // YoY Period Comparisons (fair same-day-elapsed YTD comparison)
  const sumSalesInRange = (startDate: string, endDate: string): number => {
    const startMs = getMadridDateStartEndMs(startDate).startMs;
    const endMs = getMadridDateStartEndMs(endDate).endMs;
    let total = 0;
    for (const sale of realSales) {
      if (sale.date >= startMs && sale.date <= endMs) {
        total += sale.amount;
      }
    }
    return round2(total);
  };

  const prevYearSameDate = clampDateInYear(currentYear - 1, currentMonth, currentDay);

  // Month
  const monthStart = formatDateStr(currentYear, currentMonth, 1);
  const prevMonthStart = formatDateStr(currentYear - 1, currentMonth, 1);
  const monthTotalDays = daysInMonth(currentYear, currentMonth);
  const monthElapsedDays = currentDay;
  const monthCurrentEur = sumSalesInRange(monthStart, todayDate);
  const monthPreviousEur = sumSalesInRange(prevMonthStart, prevYearSameDate);
  const monthProjectedEur =
    monthElapsedDays > 0 && monthElapsedDays < monthTotalDays
      ? round2((monthCurrentEur / monthElapsedDays) * monthTotalDays)
      : monthCurrentEur;

  // Quarter
  const { startDate: qStart, endDate: qEnd } = getQuarterDateBounds(currentYear, currentQuarter);
  const { startDate: prevQStart } = getQuarterDateBounds(currentYear - 1, currentQuarter);
  const qElapsedDays = Math.max(1, diffCalendarDays(qStart, todayDate) + 1);
  const qTotalDays = Math.max(1, diffCalendarDays(qStart, qEnd) + 1);
  const qCurrentEur = sumSalesInRange(qStart, todayDate);
  const qPreviousEur = sumSalesInRange(prevQStart, prevYearSameDate);

  // Year
  const yStart = `${currentYear}-01-01`;
  const yEnd = `${currentYear}-12-31`;
  const prevYStart = `${currentYear - 1}-01-01`;
  const yElapsedDays = Math.max(1, diffCalendarDays(yStart, todayDate) + 1);
  const yTotalDays = Math.max(1, diffCalendarDays(yStart, yEnd) + 1);
  const yCurrentEur = sumSalesInRange(yStart, todayDate);
  const yPreviousEur = sumSalesInRange(prevYStart, prevYearSameDate);

  return adminDashboardOverviewResponseSchema.parse({
    generatedAt: nowMs,
    todayDate,
    currentYear,
    currentQuarter,
    alerts: {
      bookingOnlineEnabled,
      pendingHolidaysCount: pendingHolidays.length,
      pendingProductOrdersCount,
      highCashThresholdEur: HIGH_CASH_THRESHOLD_EUR,
      highCashCentersCount,
    },
    pendingHolidays,
    today: {
      date: todayDate,
      revenueTotalEur: round2(todayRevenueTotal),
      revenueCardEur: round2(todayRevenueCard),
      revenueCashEur: round2(todayRevenueCash),
      revenueOnlineEur: round2(todayRevenueOnline),
      revenueLastWeekSameDayEur: round2(lastWeekRevenueTotal),
      revenueDeltaPct: computeDeltaPct(todayRevenueTotal, lastWeekRevenueTotal),
      appointmentsCount: totalTodayAppointments,
      bookedHours: round1(totalTodayBookedHours),
      scheduledHours: round1(totalTodayScheduledHours),
      occupancyPct:
        totalTodayScheduledHours > 0
          ? Math.min(100, round1((totalTodayBookedHours / totalTodayScheduledHours) * 100))
          : null,
      centers: todayCenters,
    },
    upcomingAbsences,
    cashDrawers: {
      totalDrawerCashEur: round2(totalDrawerCashEur),
      centers: cashDrawerCenters,
    },
    quarterlyVat: {
      year: currentYear,
      totalVatPayableEur,
      quarters,
    },
    liabilities: {
      giftsValidCount,
      giftsValidEur,
      giftsExpiredCount,
      giftsExpiredEur,
      bonusesValidCount,
      bonusesValidEur,
      bonusesExpiredCount,
      bonusesExpiredEur,
      totalActiveLiabilityEur: round2(giftsValidEur + bonusesValidEur),
    },
    comparisons: {
      month: {
        label: `${MONTH_NAMES_ES[currentMonth - 1] ?? "Mes"} ${currentYear}`,
        currentEur: monthCurrentEur,
        previousEur: monthPreviousEur,
        deltaPct: computeDeltaPct(monthCurrentEur, monthPreviousEur),
        projectedEur: monthProjectedEur,
        elapsedDays: monthElapsedDays,
        totalDays: monthTotalDays,
      },
      quarter: {
        label: `Q${currentQuarter} ${currentYear}`,
        currentEur: qCurrentEur,
        previousEur: qPreviousEur,
        deltaPct: computeDeltaPct(qCurrentEur, qPreviousEur),
        projectedEur: null,
        elapsedDays: qElapsedDays,
        totalDays: qTotalDays,
      },
      year: {
        label: `Año ${currentYear}`,
        currentEur: yCurrentEur,
        previousEur: yPreviousEur,
        deltaPct: computeDeltaPct(yCurrentEur, yPreviousEur),
        projectedEur: null,
        elapsedDays: yElapsedDays,
        totalDays: yTotalDays,
      },
    },
  });
}
