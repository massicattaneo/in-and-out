import { calendarDocSchema, type CalendarDoc, type CenterDoc } from "@in-and-out/domain";
import { ObjectId, type Db, type WithId } from "mongodb";
import { fetchActivePhysicalCenters } from "../../repositories/centers.js";
import type { ReminderWorker } from "./centerResolution.js";

export interface ReminderClient {
  name: string;
  email: string;
  emailBounced: boolean;
  bookReminderDisabled: boolean;
}

export type RawBookingDocument = WithId<Record<string, unknown>>;

export interface BookingReminderContext {
  rawBookings: RawBookingDocument[];
  centers: CenterDoc[];
  calendars: CalendarDoc[];
  workersById: Map<string, ReminderWorker>;
  treatmentTitleById: Map<string, string>;
  clientsById: Map<string, ReminderClient>;
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString().trim();
  }
  return "";
}

export function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseDocs<T>(rawDocs: readonly unknown[], parse: (doc: unknown) => T): T[] {
  const out: T[] = [];
  for (const raw of rawDocs) {
    try {
      out.push(parse(raw));
    } catch {
      // Skip malformed legacy docs
    }
  }
  return out;
}

function buildWorkersById(
  rawWorkers: readonly Record<string, unknown>[],
): Map<string, ReminderWorker> {
  const workersById = new Map<string, ReminderWorker>();
  for (const raw of rawWorkers) {
    const id = asCleanString(raw.id);
    if (!id) continue;
    const index = typeof raw.index === "number" && Number.isFinite(raw.index) ? raw.index : -1;
    workersById.set(id, {
      id,
      index,
      isWaitingList: raw.isWaitingList === true,
    });
  }
  return workersById;
}

function buildTreatmentTitleById(
  rawTreatments: readonly Record<string, unknown>[],
): Map<string, string> {
  const treatmentTitleById = new Map<string, string>();
  for (const treatment of rawTreatments) {
    const id = asCleanString(treatment.id);
    const title = asCleanString(treatment.title);
    if (id && title) {
      treatmentTitleById.set(id, title);
    }
  }
  return treatmentTitleById;
}

function collectBookingClientIds(rawBookings: readonly Record<string, unknown>[]): {
  clientStringIds: string[];
  clientObjectIds: ObjectId[];
} {
  const clientObjectIds: ObjectId[] = [];
  const clientStringIds: string[] = [];
  const seenClientIds = new Set<string>();

  for (const raw of rawBookings) {
    const cid = asIdString(raw.clientId);
    if (!cid || seenClientIds.has(cid)) continue;
    seenClientIds.add(cid);
    clientStringIds.push(cid);
    if (ObjectId.isValid(cid)) {
      clientObjectIds.push(new ObjectId(cid));
    }
  }

  return { clientStringIds, clientObjectIds };
}

/** Batch-loads referenced clients from `users` to avoid N+1 queries. */
async function loadClientsById(
  db: Db,
  rawBookings: readonly Record<string, unknown>[],
): Promise<Map<string, ReminderClient>> {
  const clientsById = new Map<string, ReminderClient>();
  const { clientStringIds, clientObjectIds } = collectBookingClientIds(rawBookings);
  if (clientStringIds.length === 0) return clientsById;

  const orClauses: Record<string, unknown>[] = [{ _id: { $in: clientStringIds } }];
  if (clientObjectIds.length > 0) {
    orClauses.push({ _id: { $in: clientObjectIds } });
  }

  const rawClients = await db
    .collection<Record<string, unknown>>("users")
    .find(
      { $or: orClauses },
      {
        projection: { _id: 1, name: 1, email: 1, emailBounced: 1, "notifications.bookReminder": 1 },
      },
    )
    .toArray();

  for (const client of rawClients) {
    const cid = asIdString(client._id);
    if (!cid) continue;
    const notifications =
      client.notifications && typeof client.notifications === "object"
        ? (client.notifications as Record<string, unknown>)
        : null;
    clientsById.set(cid, {
      name: asCleanString(client.name),
      email: asCleanString(client.email).toLowerCase(),
      emailBounced: client.emailBounced === true,
      bookReminderDisabled: notifications?.bookReminder === "none",
    });
  }

  return clientsById;
}

export async function loadBookingReminderContext(
  db: Db,
  dayStartMs: number,
  dayEndMs: number,
): Promise<BookingReminderContext> {
  const [rawBookings, rawWorkers, rawCalendars, rawTreatments, centers] = await Promise.all([
    db
      .collection<Record<string, unknown>>("bookings")
      .find({ start: { $gte: dayStartMs, $lte: dayEndMs } })
      .sort({ start: 1 })
      .toArray(),
    db.collection<Record<string, unknown>>("workers").find({}).toArray(),
    db.collection<Record<string, unknown>>("calendars").find({}).toArray(),
    db
      .collection<Record<string, unknown>>("treatments")
      .find({}, { projection: { id: 1, title: 1 } })
      .toArray(),
    fetchActivePhysicalCenters(db),
  ]);

  const clientsById = await loadClientsById(db, rawBookings);

  return {
    rawBookings,
    centers,
    calendars: parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc)),
    workersById: buildWorkersById(rawWorkers),
    treatmentTitleById: buildTreatmentTitleById(rawTreatments),
    clientsById,
  };
}
