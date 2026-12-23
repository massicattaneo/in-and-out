import {
  bookingDocSchema,
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  equipmentDocSchema,
  processDocSchema,
  settingsDocSchema,
  treatmentDocSchema,
  workerDocSchema,
  type BookingAvailabilityResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  computeBookingAvailability,
  type ComputeBookingAvailabilityInput,
} from "./availabilityEngine.js";
import { getMadridDayRange } from "./madridTime.js";

function parseCollectionDocs<T>(rawDocs: readonly unknown[], parse: (doc: unknown) => T): T[] {
  const result: T[] = [];
  for (const raw of rawDocs) {
    try {
      result.push(parse(raw));
    } catch {
      // Skip malformed legacy records safely
    }
  }
  return result;
}

function resolveBookingOnlineEnabled(rawSettings: unknown): boolean {
  if (!rawSettings) return true;

  const parsedSettings = settingsDocSchema.safeParse(rawSettings);
  if (parsedSettings.success) {
    return parsedSettings.data.bookingOnlineEnabled;
  }

  if (
    typeof rawSettings === "object" &&
    "bookingOnlineEnabled" in rawSettings &&
    typeof rawSettings.bookingOnlineEnabled === "boolean"
  ) {
    return rawSettings.bookingOnlineEnabled;
  }

  return true;
}

function queryRawSchedulingCollections(db: Db, dayStartMs: number, dayEndMs: number) {
  return Promise.all([
    db.collection("settings").find({}).limit(1).next(),
    db.collection("centers").find({ closed: false, physical: true }).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ active: true, deleted: { $ne: true } })
      .toArray(),
    db
      .collection("workers")
      .find({ deleted: { $ne: true }, isWaitingList: { $ne: true } })
      .toArray(),
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("processes")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("closures")
      .find({ from: { $lte: dayEndMs }, to: { $gte: dayStartMs } })
      .toArray(),
    db
      .collection("bookings")
      .find({ start: { $lt: dayEndMs + 1 }, end: { $gt: dayStartMs } })
      .toArray(),
  ]);
}

export async function loadSchedulingSnapshot(
  db: Db,
  dateStr: string,
  treatmentIds: readonly string[],
  nowMs: number,
): Promise<ComputeBookingAvailabilityInput> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const [
    rawSettings,
    rawCenters,
    rawTreatments,
    rawWorkers,
    rawEquipments,
    rawProcesses,
    rawCalendars,
    rawClosures,
    rawBookings,
  ] = await queryRawSchedulingCollections(db, dayStartMs, dayEndMs);

  return {
    date: dateStr,
    treatmentIds,
    nowMs,
    bookingOnlineEnabled: resolveBookingOnlineEnabled(rawSettings),
    centers: parseCollectionDocs(rawCenters, (doc) => centerDocSchema.parse(doc)),
    treatments: parseCollectionDocs(rawTreatments, (doc) => treatmentDocSchema.parse(doc)),
    workers: parseCollectionDocs(rawWorkers, (doc) => workerDocSchema.parse(doc)),
    equipments: parseCollectionDocs(rawEquipments, (doc) => equipmentDocSchema.parse(doc)),
    processes: parseCollectionDocs(rawProcesses, (doc) => processDocSchema.parse(doc)),
    calendars: parseCollectionDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc)),
    closures: parseCollectionDocs(rawClosures, (doc) => closureDocSchema.parse(doc)),
    bookings: parseCollectionDocs(rawBookings, (doc) => bookingDocSchema.parse(doc)),
  };
}

/** Loads scheduling collections from MongoDB and computes live booking availability for a date & treatments. */
export async function fetchBookingAvailability(
  db: Db,
  dateStr: string,
  treatmentIds: readonly string[],
  nowMs = Date.now(),
): Promise<BookingAvailabilityResponse> {
  const snapshot = await loadSchedulingSnapshot(db, dateStr, treatmentIds, nowMs);
  return computeBookingAvailability(snapshot);
}
