import {
  desktopBookingBonusCardSchema,
  desktopBookingEventSchema,
  desktopBookingTreatmentSchema,
  processDocSchema,
  resolveAdminEventProcessId,
  type DesktopBookingBonusCard,
  type DesktopBookingEvent,
  type DesktopBookingTreatment,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";

export interface MatchedClientRow {
  id: string;
  name: string;
  surname: string;
  tel: string;
  email: string;
}

export interface ClientLookups {
  byId: Map<string, MatchedClientRow>;
  byEmail: Map<string, MatchedClientRow>;
}

export interface ProcessTreatmentLink {
  processId: number;
  treatments: string[];
}

export function asIdString(value: unknown): string {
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

export function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function toStoredClientId(clientId: string): ObjectId | string {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) return "";
  return ObjectId.isValid(cleanClientId) ? new ObjectId(cleanClientId) : cleanClientId;
}

export function computeDurationHours(start: number, end: number): number {
  return Math.max(0.25, (end - start) / (60 * 60 * 1000));
}

export function parseCollectionDocs<T>(
  rawDocs: readonly unknown[],
  parse: (doc: unknown) => T,
): T[] {
  const parsed: T[] = [];
  for (const raw of rawDocs) {
    try {
      parsed.push(parse(raw));
    } catch {
      // Skip malformed legacy docs
    }
  }
  return parsed;
}

function collectClientLookupFilters(
  rawBookings: readonly Record<string, unknown>[],
): Array<Record<string, unknown>> {
  const objectIds: ObjectId[] = [];
  const stringIds = new Set<string>();
  const emails = new Set<string>();

  for (const raw of rawBookings) {
    const cid = asIdString(raw.clientId).trim();
    if (cid) stringIds.add(cid);
    if (cid && ObjectId.isValid(cid)) objectIds.push(new ObjectId(cid));

    const email = asCleanString(raw.email).toLowerCase();
    if (email) emails.add(email);
  }

  const orFilters: Array<Record<string, unknown>> = [];
  if (objectIds.length > 0) orFilters.push({ _id: { $in: objectIds } });
  if (stringIds.size > 0) orFilters.push({ _id: { $in: Array.from(stringIds) } });
  if (emails.size > 0) orFilters.push({ email: { $in: Array.from(emails) } });
  return orFilters;
}

function indexMatchedClients(rows: readonly unknown[]): ClientLookups {
  const byId = new Map<string, MatchedClientRow>();
  const byEmail = new Map<string, MatchedClientRow>();

  for (const raw of rows) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    if (!id) continue;
    const item: MatchedClientRow = {
      id,
      name: asCleanString(row.name),
      surname: asCleanString(row.surname),
      tel: asCleanString(row.tel),
      email: asCleanString(row.email).toLowerCase(),
    };
    byId.set(id, item);
    if (item.email) byEmail.set(item.email, item);
  }

  return { byId, byEmail };
}

export async function fetchClientsLookupForBookings(
  db: Db,
  rawBookings: readonly Record<string, unknown>[],
): Promise<ClientLookups> {
  const orFilters = collectClientLookupFilters(rawBookings);
  if (orFilters.length === 0) {
    return { byId: new Map(), byEmail: new Map() };
  }

  const rows = await db
    .collection("users")
    .find(
      { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
      { projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1 } },
    )
    .toArray();

  return indexMatchedClients(rows);
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function readStringOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function readBlockedWith(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && value > 0) return String(value);
  return "";
}

function resolveBookingDuration(rawDuration: unknown, start: number, end: number): number {
  const numericDuration = readFiniteNumber(rawDuration);
  return numericDuration !== null && numericDuration > 0
    ? numericDuration
    : computeDurationHours(start, end);
}

function resolveMatchedClient(
  clientIdStr: string,
  emailStr: string,
  clientLookups: ClientLookups,
): MatchedClientRow | undefined {
  if (clientIdStr) {
    const byId = clientLookups.byId.get(clientIdStr);
    if (byId) return byId;
  }
  return emailStr ? clientLookups.byEmail.get(emailStr) : undefined;
}

function buildClientContactFields(
  matchedClient: MatchedClientRow | undefined,
  clientIdStr: string,
  emailStr: string,
) {
  if (!matchedClient) {
    return {
      clientId: clientIdStr,
      clientName: "",
      clientSurname: "",
      clientTel: "",
      clientEmail: emailStr,
    };
  }
  return {
    clientId: matchedClient.id,
    clientName: matchedClient.name,
    clientSurname: matchedClient.surname,
    clientTel: matchedClient.tel,
    clientEmail: matchedClient.email,
  };
}

export function normalizeBookingEvent(
  raw: Record<string, unknown>,
  clientLookups: ClientLookups,
  treatments: readonly DesktopBookingTreatment[],
  processes: readonly ProcessTreatmentLink[],
): DesktopBookingEvent | null {
  const id = asIdString(raw._id);
  const start = readFiniteNumber(raw.start);
  const end = readFiniteNumber(raw.end);
  if (!id || start === null || end === null) return null;

  const rawProcessId = typeof raw.processId === "number" ? raw.processId : 98;
  const treatmentIds = readStringArray(raw.treatments);
  const clientIdStr = asIdString(raw.clientId).trim();
  const emailStr = asCleanString(raw.email).toLowerCase();
  const matchedClient = resolveMatchedClient(clientIdStr, emailStr, clientLookups);

  return desktopBookingEventSchema.parse({
    id,
    workerId: asCleanString(raw.workerId),
    summary: readStringOrFallback(raw.summary, ""),
    start,
    end,
    duration: resolveBookingDuration(raw.duration, start, end),
    label: readStringOrFallback(raw.label, ""),
    processId: rawProcessId,
    resolvedProcessId: resolveAdminEventProcessId(
      treatmentIds,
      rawProcessId,
      treatments,
      processes,
    ),
    ...buildClientContactFields(matchedClient, clientIdStr, emailStr),
    treatments: treatmentIds,
    email: emailStr,
    blockedWith: readBlockedWith(raw.blockedWith),
    reminderSent: readStringOrFallback(raw.reminderSent, "none"),
    created: typeof raw.created === "number" ? raw.created : 0,
    source: raw.source === "admin" ? "admin" : "client",
  });
}

function parseSingleTreatment(raw: unknown): DesktopBookingTreatment | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return null;

  return desktopBookingTreatmentSchema.parse({
    id: record.id,
    title: readStringOrFallback(record.title, record.id),
    type: readStringOrFallback(record.type, ""),
    price: readFiniteNumber(record.price) ?? 0,
    averageDuration: readFiniteNumber(record.averageDuration) ?? 30,
    needRoom: Boolean(record.needRoom),
    equipments: readStringArray(record.equipments),
  });
}

export function mapRawTreatments(rawDocs: readonly unknown[]): DesktopBookingTreatment[] {
  const result: DesktopBookingTreatment[] = [];
  for (const raw of rawDocs) {
    const parsed = parseSingleTreatment(raw);
    if (parsed) result.push(parsed);
  }
  return result;
}

function parseBonusCardTreatment(raw: unknown): { id: string; quantity: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Record<string, unknown>;
  if (typeof entry.id !== "string" || typeof entry.quantity !== "number") return null;
  return { id: entry.id, quantity: entry.quantity };
}

function parseSingleBonusCard(raw: unknown): DesktopBookingBonusCard | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return null;

  const treatments = Array.isArray(record.treatments)
    ? record.treatments
        .map(parseBonusCardTreatment)
        .filter((item): item is { id: string; quantity: number } => item !== null)
    : [];

  return desktopBookingBonusCardSchema.parse({
    id: record.id,
    title: readStringOrFallback(record.title, record.id),
    price: typeof record.price === "number" ? record.price : 0,
    from: typeof record.from === "number" ? record.from : 0,
    to: typeof record.to === "number" ? record.to : Date.now() + 86_400_000,
    credit: typeof record.credit === "number" ? record.credit : 0,
    treatments,
  });
}

export function mapRawBonusCards(rawDocs: readonly unknown[]): DesktopBookingBonusCard[] {
  const result: DesktopBookingBonusCard[] = [];
  for (const raw of rawDocs) {
    const parsed = parseSingleBonusCard(raw);
    if (parsed) result.push(parsed);
  }
  return result;
}

export async function loadBookingNormalizationCatalog(
  db: Db,
  rawBookings: readonly Record<string, unknown>[],
): Promise<{
  treatments: DesktopBookingTreatment[];
  processes: ProcessTreatmentLink[];
  clientLookups: ClientLookups;
}> {
  const [rawTreatments, rawProcesses, clientLookups] = await Promise.all([
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("processes")
      .find({ deleted: { $ne: true } })
      .toArray(),
    fetchClientsLookupForBookings(db, rawBookings),
  ]);

  const treatments = mapRawTreatments(rawTreatments);
  const processes = parseCollectionDocs(rawProcesses, (doc) => processDocSchema.parse(doc)).map(
    (item) => ({
      processId: item.processId,
      treatments: item.treatments,
    }),
  );

  return { treatments, processes, clientLookups };
}
