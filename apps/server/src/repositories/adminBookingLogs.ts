import type {
  AdminBookingLogItem,
  AdminBookingLogsSearchInput,
  AdminBookingLogsSearchOutput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { getMadridDayRange } from "./booking.js";

const BOOKINGS_LOGS_COLLECTION = "bookings-logs";

function asIdString(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (raw instanceof ObjectId) return raw.toHexString();
  if (typeof raw === "object" && "toString" in raw && typeof raw.toString === "function") {
    const str = raw.toString();
    return str === "[object Object]" ? "" : str.trim();
  }
  return "";
}

function asFiniteNumber(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function asTrimmedString(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

/** Matches both string and ObjectId representations stored across legacy and new `bookings-logs`. */
export function buildFlexibleIdMatch(rawId: string): unknown {
  const trimmed = rawId.trim();
  if (ObjectId.isValid(trimmed) && trimmed.length === 24) {
    return { $in: [trimmed, new ObjectId(trimmed)] };
  }
  return trimmed;
}

/** Builds the MongoDB filter for `bookings-logs` search queries. */
export function buildBookingLogsFilter(
  input: Partial<AdminBookingLogsSearchInput>,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (input.bookingId?.trim()) {
    filter["event._id"] = buildFlexibleIdMatch(input.bookingId);
  }
  if (input.clientId?.trim()) {
    filter["event.clientId"] = buildFlexibleIdMatch(input.clientId);
  }
  if (input.action && input.action !== "all") {
    filter.action = input.action;
  }

  const range: Record<string, number> = {};
  if (input.fromDate) {
    range.$gte = getMadridDayRange(input.fromDate).dayStartMs;
  }
  if (input.toDate) {
    range.$lte = getMadridDayRange(input.toDate).dayEndMs;
  }
  if (Object.keys(range).length > 0) {
    const field = input.dateField === "bookingStart" ? "event.start" : "timestamp";
    filter[field] = range;
  }

  return filter;
}

interface LookupMaps {
  clientNames: Map<string, { label: string; email: string }>;
  workerNames: Map<string, string>;
  centerLabels: Map<number, string>;
  treatmentNames: Map<string, string>;
}

function collectLookupIds(docs: readonly Record<string, unknown>[]) {
  const clientIdValues: unknown[] = [];
  const seenClientIds = new Set<string>();
  const workerIds = new Set<string>();
  const treatmentIds = new Set<string>();

  for (const doc of docs) {
    const event = asRecord(doc.event);
    const clientId = asIdString(event.clientId);
    if (clientId && !seenClientIds.has(clientId)) {
      seenClientIds.add(clientId);
      clientIdValues.push(clientId);
      if (ObjectId.isValid(clientId) && clientId.length === 24) {
        clientIdValues.push(new ObjectId(clientId));
      }
    }
    const workerId = asIdString(event.workerId);
    if (workerId) workerIds.add(workerId);
    const treatments = Array.isArray(event.treatments) ? event.treatments : [];
    for (const trt of treatments) {
      const id = asTrimmedString(trt);
      if (id) treatmentIds.add(id);
    }
  }

  return { clientIdValues, workerIds, treatmentIds };
}

function buildClientNameMap(users: readonly Record<string, unknown>[]) {
  const map = new Map<string, { label: string; email: string }>();
  for (const user of users) {
    const id = asIdString(user._id);
    if (!id) continue;
    const label = [asTrimmedString(user.name), asTrimmedString(user.surname)]
      .filter(Boolean)
      .join(" ");
    map.set(id, { label, email: asTrimmedString(user.email) });
  }
  return map;
}

function buildWorkerNameMap(workers: readonly Record<string, unknown>[]) {
  const map = new Map<string, string>();
  for (const worker of workers) {
    const name = asTrimmedString(worker.label) || asTrimmedString(worker.name);
    if (!name) continue;
    const id = asIdString(worker.id);
    if (id) map.set(id, name);
    if (typeof worker.index === "number") map.set(String(worker.index), name);
  }
  return map;
}

function buildCenterLabelMap(centers: readonly Record<string, unknown>[]) {
  const map = new Map<number, string>();
  for (const center of centers) {
    if (typeof center.index === "number") map.set(center.index, asTrimmedString(center.label));
  }
  return map;
}

function buildTreatmentNameMap(treatments: readonly Record<string, unknown>[]) {
  const map = new Map<string, string>();
  for (const trt of treatments) {
    const id = asTrimmedString(trt.id);
    const name = asTrimmedString(trt.name) || asTrimmedString(trt.label);
    if (id && name) map.set(id, name);
  }
  return map;
}

async function loadLookupMaps(
  db: Db,
  docs: readonly Record<string, unknown>[],
): Promise<LookupMaps> {
  const { clientIdValues, workerIds, treatmentIds } = collectLookupIds(docs);

  const [users, workers, centers, treatments] = await Promise.all([
    clientIdValues.length > 0
      ? db
          .collection<Record<string, unknown>>("users")
          .find(
            { _id: { $in: clientIdValues as ObjectId[] } },
            { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
          )
          .toArray()
      : Promise.resolve([]),
    workerIds.size > 0
      ? db
          .collection<Record<string, unknown>>("workers")
          .find({}, { projection: { id: 1, index: 1, name: 1, label: 1 } })
          .toArray()
      : Promise.resolve([]),
    db
      .collection<Record<string, unknown>>("centers")
      .find({}, { projection: { index: 1, label: 1 } })
      .toArray(),
    treatmentIds.size > 0
      ? db
          .collection<Record<string, unknown>>("treatments")
          .find({ id: { $in: [...treatmentIds] } }, { projection: { id: 1, name: 1, label: 1 } })
          .toArray()
      : Promise.resolve([]),
  ]);

  return {
    clientNames: buildClientNameMap(users),
    workerNames: buildWorkerNameMap(workers),
    centerLabels: buildCenterLabelMap(centers),
    treatmentNames: buildTreatmentNameMap(treatments),
  };
}

function sanitizeRawEvent(event: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) {
    if (key === "center") continue;
    if (value instanceof ObjectId) {
      safe[key] = value.toHexString();
    } else if (value instanceof Date) {
      safe[key] = value.toISOString();
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

function resolveActor(session: Record<string, unknown>): string {
  return (
    asTrimmedString(session.email) ||
    asTrimmedString(session.userId) ||
    asTrimmedString(session.user)
  );
}

function resolveCenterLabel(
  event: Record<string, unknown>,
  centerLabels: ReadonlyMap<number, string>,
): string {
  const embeddedCenter = asRecord(event.center);
  const direct = asTrimmedString(embeddedCenter.label);
  if (direct) return direct;
  const centerIndex = asFiniteNumber(event.centerIndex) ?? asFiniteNumber(embeddedCenter.index);
  return centerIndex !== null ? (centerLabels.get(centerIndex) ?? "") : "";
}

function resolveTreatments(
  event: Record<string, unknown>,
  treatmentNames: ReadonlyMap<string, string>,
): string[] {
  if (!Array.isArray(event.treatments)) return [];
  return event.treatments
    .map((t) => asTrimmedString(t))
    .filter(Boolean)
    .map((id) => treatmentNames.get(id) ?? id);
}

function resolveClientFields(
  event: Record<string, unknown>,
  clientNames: ReadonlyMap<string, { label: string; email: string }>,
): { clientId: string; clientLabel: string; clientEmail: string } {
  const clientId = asIdString(event.clientId);
  const clientInfo = clientId ? clientNames.get(clientId) : undefined;
  return {
    clientId,
    clientLabel: asTrimmedString(event.clientLabel) || clientInfo?.label || "",
    clientEmail: asTrimmedString(event.email) || clientInfo?.email || "",
  };
}

function mapLogDocument(doc: Record<string, unknown>, maps: LookupMaps): AdminBookingLogItem {
  const event = asRecord(doc.event);
  const workerId = asIdString(event.workerId);
  const client = resolveClientFields(event, maps.clientNames);

  return {
    id: asIdString(doc._id),
    timestamp: asFiniteNumber(doc.timestamp) ?? 0,
    action: asTrimmedString(doc.action) || "unknown",
    source: asTrimmedString(doc.source) || "unknown",
    actor: resolveActor(asRecord(doc.session)),
    bookingId: asIdString(event._id),
    ...client,
    workerId,
    workerName: maps.workerNames.get(workerId) ?? workerId,
    centerLabel: resolveCenterLabel(event, maps.centerLabels),
    startMs: asFiniteNumber(event.start),
    endMs: asFiniteNumber(event.end),
    previousStartMs: asFiniteNumber(doc.previousStart),
    durationHours: asFiniteNumber(event.duration),
    treatments: resolveTreatments(event, maps.treatmentNames),
    summary: asTrimmedString(event.summary) || asTrimmedString(event.label),
    motivation: asTrimmedString(doc.motivation) || null,
    rawEvent: sanitizeRawEvent(event),
  };
}

/** Searches `bookings-logs` by bookingId, clientId, date range, and action with pagination. */
export async function searchAdminBookingLogs(
  db: Db,
  input: Partial<AdminBookingLogsSearchInput> = {},
): Promise<AdminBookingLogsSearchOutput> {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  const offset = Math.max(input.offset ?? 0, 0);
  const filter = buildBookingLogsFilter(input);

  const col = db.collection<Record<string, unknown>>(BOOKINGS_LOGS_COLLECTION);
  const [totalCount, docs] = await Promise.all([
    col.countDocuments(filter),
    col.find(filter).sort({ timestamp: -1, _id: -1 }).skip(offset).limit(limit).toArray(),
  ]);

  const maps = docs.length > 0 ? await loadLookupMaps(db, docs) : {
    clientNames: new Map(),
    workerNames: new Map(),
    centerLabels: new Map(),
    treatmentNames: new Map(),
  };

  const items = docs.map((doc) => mapLogDocument(doc, maps));

  return {
    items,
    totalCount,
    limit,
    offset,
    hasMore: offset + items.length < totalCount,
  };
}
