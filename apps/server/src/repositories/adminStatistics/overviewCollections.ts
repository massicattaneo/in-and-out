import {
  bonusCardDocSchema,
  calendarDocSchema,
  centerDocSchema,
  legacyUserDocSchema,
  productDocSchema,
  treatmentDocSchema,
  workerDocSchema,
  type BonusCardDoc,
  type CalendarDoc,
  type CenterDoc,
  type LegacyUserDoc,
  type ProductDoc,
  type TreatmentDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { fetchClientsWithUpcomingBookings } from "../upcomingBookingClients.js";
import {
  createCalendarCenterResolver,
  type CalendarCenterResolver,
  type StatisticsTimeframe,
} from "./periodMetrics.js";

export interface OverviewSnapshot {
  centers: CenterDoc[];
  centerById: Map<string, CenterDoc>;
  centerByIndex: Map<number, CenterDoc>;
  workers: WorkerDoc[];
  workerById: Map<string, WorkerDoc>;
  workerByIndex: Map<number, WorkerDoc>;
  treatments: TreatmentDoc[];
  treatmentById: Map<string, TreatmentDoc>;
  productById: Map<string, ProductDoc>;
  bonusById: Map<string, BonusCardDoc>;
  calendars: CalendarDoc[];
  resolveCenterIndex: CalendarCenterResolver;
  userById: Map<string, LegacyUserDoc>;
  newClientsCount: number;
  rawBookings: unknown[];
  rawCash: unknown[];
  rawWorktimes: unknown[];
  rawClosures: unknown[];
  clientsWithUpcomingBookings: ReadonlySet<string>;
}

function parseCenters(rawCenters: unknown[]) {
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
  return { centers, centerById, centerByIndex };
}

function parseWorkers(rawWorkers: unknown[]) {
  const workers: WorkerDoc[] = [];
  const workerById = new Map<string, WorkerDoc>();
  const workerByIndex = new Map<number, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workers.push(parsed.data);
    workerById.set(parsed.data.id, parsed.data);
    workerById.set(String(parsed.data.index), parsed.data);
    workerByIndex.set(parsed.data.index, parsed.data);
  }
  return { workers, workerById, workerByIndex };
}

function parseTreatments(rawTreatments: unknown[]) {
  const treatments: TreatmentDoc[] = [];
  const treatmentById = new Map<string, TreatmentDoc>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    treatments.push(parsed.data);
    treatmentById.set(parsed.data.id, parsed.data);
  }
  return { treatments, treatmentById };
}

function parseProductsById(rawProducts: unknown[]): Map<string, ProductDoc> {
  const productById = new Map<string, ProductDoc>();
  for (const raw of rawProducts) {
    const parsed = productDocSchema.safeParse(raw);
    if (parsed.success) productById.set(parsed.data.id, parsed.data);
  }
  return productById;
}

function parseBonusesById(rawBonuses: unknown[]): Map<string, BonusCardDoc> {
  const bonusById = new Map<string, BonusCardDoc>();
  for (const raw of rawBonuses) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (parsed.success) bonusById.set(parsed.data.id, parsed.data);
  }
  return bonusById;
}

function parseCalendars(rawCalendars: unknown[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  return calendars;
}

function parseUsersForPeriod(
  rawUsers: unknown[],
  rangeStartMs: number,
  effectiveEndMs: number,
): { userById: Map<string, LegacyUserDoc>; newClientsCount: number } {
  const userById = new Map<string, LegacyUserDoc>();
  let newClientsCount = 0;
  for (const raw of rawUsers) {
    const parsed = legacyUserDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const user = parsed.data;
    userById.set(user._id, user);
    if (user.created >= rangeStartMs && user.created <= effectiveEndMs) {
      newClientsCount += 1;
    }
  }
  return { userById, newClientsCount };
}

async function fetchRawOverviewCollections(db: Db, timeframe: StatisticsTimeframe) {
  const notDeleted = { deleted: { $ne: true } };
  const [
    rawCenters,
    rawWorkers,
    rawTreatments,
    rawProducts,
    rawBonuses,
    rawCalendars,
    rawBookings,
    rawCash,
    rawUsers,
    rawWorktimes,
    rawClosures,
  ] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("treatments").find(notDeleted).toArray(),
    db.collection("products").find(notDeleted).toArray(),
    db.collection("bonusCards").find(notDeleted).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: timeframe.retentionLookbackStartMs, $lte: timeframe.effectiveEndMs } })
      .toArray(),
    db
      .collection("cash")
      .find({ date: { $gte: timeframe.prevStartMs, $lte: timeframe.effectiveEndMs } })
      .toArray(),
    db
      .collection("users")
      .find({ ...notDeleted, isSmartInactive: { $ne: true } })
      .toArray(),
    db
      .collection("worktime")
      .find({ from: { $gte: timeframe.prevStartMs, $lte: timeframe.effectiveEndMs } })
      .toArray(),
    db.collection("closures").find({}).toArray(),
  ]);

  return {
    rawCenters,
    rawWorkers,
    rawTreatments,
    rawProducts,
    rawBonuses,
    rawCalendars,
    rawBookings,
    rawCash,
    rawUsers,
    rawWorktimes,
    rawClosures,
  };
}

export async function loadOverviewSnapshot(
  db: Db,
  timeframe: StatisticsTimeframe,
): Promise<OverviewSnapshot> {
  const [raw, clientsWithUpcomingBookings] = await Promise.all([
    fetchRawOverviewCollections(db, timeframe),
    fetchClientsWithUpcomingBookings(db, timeframe.nowMs),
  ]);
  const { centers, centerById, centerByIndex } = parseCenters(raw.rawCenters);
  const { workers, workerById, workerByIndex } = parseWorkers(raw.rawWorkers);
  const { treatments, treatmentById } = parseTreatments(raw.rawTreatments);
  const calendars = parseCalendars(raw.rawCalendars);
  const { userById, newClientsCount } = parseUsersForPeriod(
    raw.rawUsers,
    timeframe.rangeStartMs,
    timeframe.effectiveEndMs,
  );

  return {
    centers,
    centerById,
    centerByIndex,
    workers,
    workerById,
    workerByIndex,
    treatments,
    treatmentById,
    productById: parseProductsById(raw.rawProducts),
    bonusById: parseBonusesById(raw.rawBonuses),
    calendars,
    resolveCenterIndex: createCalendarCenterResolver(calendars),
    userById,
    newClientsCount,
    rawBookings: raw.rawBookings,
    rawCash: raw.rawCash,
    rawWorktimes: raw.rawWorktimes,
    rawClosures: raw.rawClosures,
    clientsWithUpcomingBookings,
  };
}
