import {
  bonusCardDocSchema,
  bookingDocSchema,
  calendarDocSchema,
  cashDocSchema,
  centerDocSchema,
  closureDocSchema,
  settingsDocSchema,
  treatmentDocSchema,
  workerDocSchema,
  type BookingDoc,
  type CalendarDoc,
  type CashDoc,
  type CenterDoc,
  type ClosureDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { CASH_STARTING_DATE_MS, type DashboardTimeframe } from "./periodBounds.js";

export interface RawDrawerAggregateRow {
  _id: string;
  total?: number;
}

export interface DashboardSnapshot {
  centers: CenterDoc[];
  centerById: Map<string, CenterDoc>;
  centerByIndex: Map<number, CenterDoc>;
  activePhysicalCenters: CenterDoc[];
  workerById: Map<string, WorkerDoc>;
  workerByIndex: Map<number, WorkerDoc>;
  bookingOnlineEnabled: boolean;
  cashAdjustments: Record<string, number>;
  calendars: CalendarDoc[];
  closures: ClosureDoc[];
  todayBookings: BookingDoc[];
  rawWorktimes: unknown[];
  cashDocs: CashDoc[];
  rawDrawerAgg: RawDrawerAggregateRow[];
  rawBbvaYear: Record<string, unknown>[];
  pendingProductOrdersCount: number;
  rawGiftOrders: unknown[];
  rawOpenBonuses: unknown[];
  priceById: Map<string, number>;
}

interface OperationalRawCollections {
  rawCenters: unknown[];
  rawWorkers: unknown[];
  rawSettings: unknown;
  rawCalendars: unknown[];
  rawClosures: unknown[];
  rawTodayBookings: unknown[];
  rawWorktimes: unknown[];
}

interface FinancialRawCollections {
  rawCashWindow: unknown[];
  rawDrawerAgg: RawDrawerAggregateRow[];
  rawBbvaYear: Record<string, unknown>[];
  pendingProductOrdersCount: number;
  rawGiftOrders: unknown[];
  rawOpenBonuses: unknown[];
  rawTreatments: unknown[];
  rawBonusCards: unknown[];
}

async function fetchOperationalCollections(
  db: Db,
  timeframe: DashboardTimeframe,
): Promise<OperationalRawCollections> {
  const [
    rawCenters,
    rawWorkers,
    rawSettings,
    rawCalendars,
    rawClosures,
    rawTodayBookings,
    rawWorktimes,
  ] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("settings").findOne({}),
    db.collection("calendars").find({}).toArray(),
    db.collection("closures").find({}).sort({ from: 1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: timeframe.todayRange.startMs, $lte: timeframe.todayRange.endMs } })
      .toArray(),
    db
      .collection("worktime")
      .find({ from: { $gte: timeframe.prevYearStartMs, $lte: timeframe.nowMs } })
      .toArray(),
  ]);

  return {
    rawCenters,
    rawWorkers,
    rawSettings,
    rawCalendars,
    rawClosures,
    rawTodayBookings,
    rawWorktimes,
  };
}

function fetchCashDrawerAggregates(db: Db, todayEndMs: number): Promise<RawDrawerAggregateRow[]> {
  return db
    .collection("cash")
    .aggregate<RawDrawerAggregateRow>([
      {
        $match: {
          type: "efectivo",
          date: { $gte: CASH_STARTING_DATE_MS, $lte: todayEndMs },
        },
      },
      { $group: { _id: "$user", total: { $sum: "$amount" } } },
    ])
    .toArray();
}

async function fetchFinancialCollections(
  db: Db,
  timeframe: DashboardTimeframe,
): Promise<FinancialRawCollections> {
  const [
    rawCashWindow,
    rawDrawerAgg,
    rawBbvaYear,
    pendingProductOrdersCount,
    rawGiftOrders,
    rawOpenBonuses,
    rawTreatments,
    rawBonusCards,
  ] = await Promise.all([
    db
      .collection("cash")
      .find({ date: { $gte: timeframe.prevYearStartMs, $lte: timeframe.currentYearEndMs } })
      .toArray(),
    fetchCashDrawerAggregates(db, timeframe.todayRange.endMs),
    db
      .collection<Record<string, unknown>>("bbva")
      .find({ date: { $gte: timeframe.currentYearStartMs, $lte: timeframe.currentYearEndMs } })
      .toArray(),
    db.collection("orders").countDocuments({
      payed: true,
      cart: { $elemMatch: { used: false, id: { $regex: /^PRD-/ } } },
    }),
    db
      .collection("orders")
      .find({ payed: true, "gifts.0": { $exists: true } })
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

  return {
    rawCashWindow,
    rawDrawerAgg,
    rawBbvaYear,
    pendingProductOrdersCount,
    rawGiftOrders,
    rawOpenBonuses,
    rawTreatments,
    rawBonusCards,
  };
}

function parseCenters(rawCenters: unknown[]): {
  centers: CenterDoc[];
  centerById: Map<string, CenterDoc>;
  centerByIndex: Map<number, CenterDoc>;
  activePhysicalCenters: CenterDoc[];
} {
  const centers: CenterDoc[] = [];
  const centerById = new Map<string, CenterDoc>();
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
  return { centers, centerById, centerByIndex, activePhysicalCenters };
}

function parseWorkers(rawWorkers: unknown[]): {
  workerById: Map<string, WorkerDoc>;
  workerByIndex: Map<number, WorkerDoc>;
} {
  const workerById = new Map<string, WorkerDoc>();
  const workerByIndex = new Map<number, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerById.set(parsed.data.id, parsed.data);
    workerByIndex.set(parsed.data.index, parsed.data);
  }
  return { workerById, workerByIndex };
}

function parseSettings(rawSettings: unknown): {
  bookingOnlineEnabled: boolean;
  cashAdjustments: Record<string, number>;
} {
  const parsed = rawSettings ? settingsDocSchema.safeParse(rawSettings) : null;
  if (!parsed?.success) {
    return { bookingOnlineEnabled: true, cashAdjustments: {} };
  }
  return {
    bookingOnlineEnabled: Boolean(parsed.data.bookingOnlineEnabled),
    cashAdjustments: parsed.data.cashAdjustments,
  };
}

function parseValidDocs<T>(
  rawDocs: unknown[],
  safeParse: (value: unknown) => { success: true; data: T } | { success: false },
): T[] {
  const items: T[] = [];
  for (const raw of rawDocs) {
    const parsed = safeParse(raw);
    if (parsed.success) items.push(parsed.data);
  }
  return items;
}

function buildCatalogPriceMap(
  rawTreatments: unknown[],
  rawBonusCards: unknown[],
): Map<string, number> {
  const priceById = new Map<string, number>();
  const treatmentPriceSchema = treatmentDocSchema.pick({ id: true, price: true });
  const bonusCardPriceSchema = bonusCardDocSchema.pick({ id: true, price: true });

  for (const raw of rawTreatments) {
    const parsed = treatmentPriceSchema.safeParse(raw);
    if (parsed.success) priceById.set(parsed.data.id, parsed.data.price);
  }
  for (const raw of rawBonusCards) {
    const parsed = bonusCardPriceSchema.safeParse(raw);
    if (parsed.success) priceById.set(parsed.data.id, parsed.data.price);
  }
  return priceById;
}

export async function loadDashboardSnapshot(
  db: Db,
  timeframe: DashboardTimeframe,
): Promise<DashboardSnapshot> {
  const [operational, financial] = await Promise.all([
    fetchOperationalCollections(db, timeframe),
    fetchFinancialCollections(db, timeframe),
  ]);

  const { centers, centerById, centerByIndex, activePhysicalCenters } = parseCenters(
    operational.rawCenters,
  );
  const { workerById, workerByIndex } = parseWorkers(operational.rawWorkers);
  const { bookingOnlineEnabled, cashAdjustments } = parseSettings(operational.rawSettings);

  return {
    centers,
    centerById,
    centerByIndex,
    activePhysicalCenters,
    workerById,
    workerByIndex,
    bookingOnlineEnabled,
    cashAdjustments,
    calendars: parseValidDocs(operational.rawCalendars, (v) => calendarDocSchema.safeParse(v)),
    closures: parseValidDocs(operational.rawClosures, (v) => closureDocSchema.safeParse(v)),
    todayBookings: parseValidDocs(operational.rawTodayBookings, (v) =>
      bookingDocSchema.safeParse(v),
    ),
    rawWorktimes: operational.rawWorktimes,
    cashDocs: parseValidDocs(financial.rawCashWindow, (v) => cashDocSchema.safeParse(v)),
    rawDrawerAgg: financial.rawDrawerAgg,
    rawBbvaYear: financial.rawBbvaYear,
    pendingProductOrdersCount: financial.pendingProductOrdersCount,
    rawGiftOrders: financial.rawGiftOrders,
    rawOpenBonuses: financial.rawOpenBonuses,
    priceById: buildCatalogPriceMap(financial.rawTreatments, financial.rawBonusCards),
  };
}
