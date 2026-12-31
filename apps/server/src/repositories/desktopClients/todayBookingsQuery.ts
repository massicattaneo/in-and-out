import {
  calendarDocSchema,
  desktopTodayBookingsResponseSchema,
  type CalendarDoc,
  type CenterDoc,
  type DesktopClientSummary,
  type DesktopTodayBooking,
  type DesktopTodayBookingsResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { getMadridDateParts, getMadridDayRange, resolveDayCalendarSlots } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { asCleanString, asIdString, normalizeClientDoc } from "./clientRecordParsing.js";
import {
  buildDesktopTodayBooking,
  compareTodayBookings,
  type RawBookingCategoryRow,
  type RawBookingRow,
  type RawTreatmentRow,
  type RawWorkerRow,
} from "./todayBookingResolution.js";

function buildClientLookupOrFilters(
  bookings: readonly RawBookingRow[],
): Array<Record<string, unknown>> {
  const objectIds: ObjectId[] = [];
  const stringIds = new Set<string>();
  const emails = new Set<string>();

  for (const booking of bookings) {
    const clientId = asIdString(booking.clientId).trim();
    if (clientId) {
      stringIds.add(clientId);
      if (ObjectId.isValid(clientId)) {
        objectIds.push(new ObjectId(clientId));
      }
    }
    const email = asCleanString(booking.email).toLowerCase();
    if (email) {
      emails.add(email);
    }
  }

  const orFilters: Array<Record<string, unknown>> = [];
  if (objectIds.length > 0) orFilters.push({ _id: { $in: objectIds } });
  if (stringIds.size > 0) orFilters.push({ _id: { $in: Array.from(stringIds) } });
  if (emails.size > 0) orFilters.push({ email: { $in: Array.from(emails) } });
  return orFilters;
}

async function fetchClientsForBookings(
  db: Db,
  bookings: readonly RawBookingRow[],
): Promise<DesktopClientSummary[]> {
  const orFilters = buildClientLookupOrFilters(bookings);
  if (orFilters.length === 0) return [];

  const rawMatched = await db
    .collection("users")
    .find(
      { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
      { projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1, user: 1 } },
    )
    .toArray();

  const clients: DesktopClientSummary[] = [];
  for (const raw of rawMatched) {
    const normalized = normalizeClientDoc(raw as Record<string, unknown>);
    if (normalized) clients.push(normalized);
  }
  return clients;
}

function indexClientsByIdAndEmail(clients: readonly DesktopClientSummary[]): {
  clientById: Map<string, DesktopClientSummary>;
  clientByEmail: Map<string, DesktopClientSummary>;
} {
  const clientById = new Map<string, DesktopClientSummary>();
  const clientByEmail = new Map<string, DesktopClientSummary>();
  for (const client of clients) {
    clientById.set(client.id, client);
    if (client.email) clientByEmail.set(client.email.toLowerCase(), client);
  }
  return { clientById, clientByEmail };
}

function buildCenterIndexByWorkerIndex(
  rawCalendars: readonly unknown[],
  dateStr: string,
): Map<number, number> {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }

  const centerIndexByWorkerIndex = new Map<number, number>();
  for (const slot of resolveDayCalendarSlots(calendars, dateStr)) {
    if (!centerIndexByWorkerIndex.has(slot.workerIndex)) {
      centerIndexByWorkerIndex.set(slot.workerIndex, slot.centerIndex);
    }
  }
  return centerIndexByWorkerIndex;
}

function buildTreatmentTitleById(treatments: readonly RawTreatmentRow[]): Map<string, string> {
  const treatmentTitleById = new Map<string, string>();
  for (const trt of treatments) {
    if (typeof trt.id === "string" && typeof trt.title === "string") {
      treatmentTitleById.set(trt.id, trt.title);
    }
  }
  return treatmentTitleById;
}

function resolveVisibleCenters(
  allCenters: readonly CenterDoc[],
  allowedCenters?: readonly string[],
): { visibleCenters: CenterDoc[]; visibleCenterIds: Set<string> } {
  const allowedSet = allowedCenters && allowedCenters.length > 0 ? new Set(allowedCenters) : null;
  const visibleCenters = allowedSet
    ? allCenters.filter((c) => allowedSet.has(c.id))
    : [...allCenters];
  return {
    visibleCenters,
    visibleCenterIds: new Set(visibleCenters.map((c) => c.id)),
  };
}

interface RawTodayCashRow {
  bookingId?: unknown;
  clientId?: unknown;
  cart?: unknown;
  user?: unknown;
  amount?: unknown;
  deleted?: unknown;
}

function isValidInCenterCashRow(row: RawTodayCashRow): boolean {
  if (row.deleted === true) return false;
  if (typeof row.amount !== "number" || row.amount <= 0) return false;
  return asCleanString(row.user).toLowerCase() !== "online";
}

function extractFallbackCashPayment(
  row: RawTodayCashRow,
): { clientId: string; cart: string[] } | null {
  const clientId = asIdString(row.clientId).trim();
  if (!clientId || !Array.isArray(row.cart)) return null;
  const cart = row.cart.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0,
  );
  return cart.length > 0 ? { clientId, cart } : null;
}

function collectTodayCashPayments(cashRows: readonly RawTodayCashRow[]): {
  paidBookingIds: Set<string>;
  poolByClient: Map<string, Map<string, number>>;
} {
  const paidBookingIds = new Set<string>();
  const poolByClient = new Map<string, Map<string, number>>();
  for (const row of cashRows) {
    if (!isValidInCenterCashRow(row)) continue;
    const bookingId = asIdString(row.bookingId).trim();
    if (bookingId) {
      paidBookingIds.add(bookingId);
      continue;
    }
    const payment = extractFallbackCashPayment(row);
    if (!payment) continue;
    const counts = poolByClient.get(payment.clientId) ?? new Map<string, number>();
    poolByClient.set(payment.clientId, counts);
    for (const item of payment.cart) {
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
  }
  return { paidBookingIds, poolByClient };
}

function consumePaidTreatments(
  counts: Map<string, number>,
  treatmentIds: readonly string[],
): boolean {
  const needed = new Map<string, number>();
  for (const id of treatmentIds) {
    needed.set(id, (needed.get(id) ?? 0) + 1);
  }
  for (const [id, qty] of needed) {
    if ((counts.get(id) ?? 0) < qty) return false;
  }
  for (const [id, qty] of needed) {
    counts.set(id, (counts.get(id) ?? 0) - qty);
  }
  return true;
}

function applyPaidFlagsToTodayBookings(
  bookings: DesktopTodayBooking[],
  cashRows: readonly RawTodayCashRow[],
): void {
  const { paidBookingIds, poolByClient } = collectTodayCashPayments(cashRows);
  for (const booking of bookings) {
    if (paidBookingIds.has(booking.id)) {
      booking.isPaid = true;
      continue;
    }
    const treatmentIds = booking.treatments ?? [];
    if (!booking.clientId || treatmentIds.length === 0) {
      booking.isPaid = false;
      continue;
    }
    const clientPool = poolByClient.get(booking.clientId);
    booking.isPaid = clientPool ? consumePaidTreatments(clientPool, treatmentIds) : false;
  }
}

async function fetchTodayBookingsSnapshots(db: Db, dayStartMs: number, dayEndMs: number) {
  const [
    allCenters,
    rawWorkers,
    rawTreatments,
    rawCategories,
    rawCalendars,
    rawBookings,
    rawCash,
  ] = await Promise.all([
    fetchActivePhysicalCenters(db),
    db
      .collection("workers")
      .find({ deleted: { $ne: true } })
      .sort({ index: 1 })
      .toArray(),
    db
      .collection("treatments")
      .find(
        { deleted: { $ne: true } },
        { projection: { id: 1, title: 1, equipments: 1, needRoom: 1 } },
      )
      .toArray(),
    db
      .collection("processes")
      .find({ deleted: { $ne: true } }, { projection: { processId: 1, treatments: 1 } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("bookings")
      .find({
        start: { $lt: dayEndMs + 1 },
        end: { $gt: dayStartMs },
      })
      .toArray(),
    db
      .collection("cash")
      .find(
        { date: { $gte: dayStartMs, $lte: dayEndMs } },
        { projection: { bookingId: 1, clientId: 1, cart: 1, user: 1, amount: 1, deleted: 1 } },
      )
      .toArray(),
  ]);

  return {
    allCenters,
    workers: rawWorkers as RawWorkerRow[],
    treatments: rawTreatments as RawTreatmentRow[],
    categories: rawCategories as RawBookingCategoryRow[],
    rawCalendars,
    bookings: rawBookings as RawBookingRow[],
    cash: rawCash as RawTodayCashRow[],
  };
}

/** Fetches today's active/upcoming appointments across the authorized physical beauty centers. */
export async function fetchDesktopTodayBookings(
  db: Db,
  options: { nowMs?: number; allowedCenters?: readonly string[] } = {},
): Promise<DesktopTodayBookingsResponse> {
  const nowMs = options.nowMs ?? Date.now();
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const snapshots = await fetchTodayBookingsSnapshots(db, dayStartMs, dayEndMs);
  const { visibleCenters, visibleCenterIds } = resolveVisibleCenters(
    snapshots.allCenters,
    options.allowedCenters,
  );
  const matchedClients = await fetchClientsForBookings(db, snapshots.bookings);
  const { clientById, clientByEmail } = indexClientsByIdAndEmail(matchedClients);

  const mappingContext = {
    nowMs,
    allCenters: snapshots.allCenters,
    visibleCenterIds,
    centerIndexByWorkerIndex: buildCenterIndexByWorkerIndex(snapshots.rawCalendars, dateStr),
    workers: snapshots.workers,
    treatments: snapshots.treatments,
    categories: snapshots.categories,
    treatmentTitleById: buildTreatmentTitleById(snapshots.treatments),
    clientById,
    clientByEmail,
  };

  const resultBookings: DesktopTodayBooking[] = [];
  for (const raw of snapshots.bookings) {
    const mapped = buildDesktopTodayBooking(raw, mappingContext);
    if (mapped) resultBookings.push(mapped);
  }
  resultBookings.sort(compareTodayBookings);
  applyPaidFlagsToTodayBookings(resultBookings, snapshots.cash);

  return desktopTodayBookingsResponseSchema.parse({
    centers: visibleCenters.map((c) => ({
      id: c.id,
      index: c.index,
      label: c.label,
      color: c.color,
      totalRooms: c.rooms.length,
    })),
    bookings: resultBookings,
  });
}
