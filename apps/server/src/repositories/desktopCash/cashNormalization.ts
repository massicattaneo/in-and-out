import {
  desktopCashEntrySchema,
  legacyCenterIdSchema,
  type DesktopCashEntry,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { getMadridDateParts } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { resolveDesktopAllowedCenters } from "../desktopAuth.js";

function readFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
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

export function buildMongoDocIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function normalizeCashType(value: unknown): DesktopCashEntry["type"] {
  if (value === "tarjeta" || value === "efectivo" || value === "stripe" || value === "sabadell") {
    return value;
  }
  return "efectivo";
}

export function normalizeCashUser(value: unknown): LegacyCenterId {
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : "salitre";
}

export interface CashLinkedBookingMeta {
  bookingId: string;
  workerId: string;
  workerLabel: string;
  timeLabel: string;
}

function extractLinkedBookingFields(
  rawBookingId: unknown,
  bookingMetaById?: ReadonlyMap<string, CashLinkedBookingMeta>,
) {
  const bookingId = asIdString(rawBookingId).trim() || null;
  const bookingMeta = bookingId ? (bookingMetaById?.get(bookingId) ?? null) : null;
  return {
    bookingId,
    bookingWorkerId: bookingMeta?.workerId ?? null,
    bookingWorkerLabel: bookingMeta?.workerLabel ?? null,
    bookingTimeLabel: bookingMeta?.timeLabel ?? null,
  };
}

export function mapRawCashDoc(
  raw: Record<string, unknown>,
  clientNameById: ReadonlyMap<string, string>,
  bookingMetaById?: ReadonlyMap<string, CashLinkedBookingMeta>,
): DesktopCashEntry | null {
  const id = asIdString(raw._id);
  const date = readFiniteNumber(raw.date, Number.NaN);
  const amount = readFiniteNumber(raw.amount, 0);
  if (!id || !Number.isFinite(date)) return null;

  const clientId = asIdString(raw.clientId);
  const user = normalizeCashUser(raw.user);
  const billNumber = normalizeBillNumber(raw.billNumber);
  const cart = Array.isArray(raw.cart)
    ? raw.cart.filter((item): item is string => typeof item === "string")
    : [];

  return desktopCashEntrySchema.parse({
    id,
    amount,
    clientId,
    clientName: clientId ? (clientNameById.get(clientId) ?? "") : "",
    date,
    timeLabel: getMadridDateParts(date).timeLabel,
    description: typeof raw.description === "string" ? raw.description : "",
    type: normalizeCashType(raw.type),
    user,
    billNumber,
    cart,
    canModify: user !== "online" && !billNumber,
    ...extractLinkedBookingFields(raw.bookingId, bookingMetaById),
  });
}

async function fetchWorkerLabelsByIds(
  db: Db,
  rawBookings: readonly Record<string, unknown>[],
): Promise<Map<string, string>> {
  const workerIds = Array.from(
    new Set(
      rawBookings
        .map((b) => (typeof b.workerId === "string" ? b.workerId.trim() : ""))
        .filter(Boolean),
    ),
  );
  const labels = new Map<string, string>();
  if (workerIds.length === 0) return labels;

  const rawWorkers = await db
    .collection("workers")
    .find({ id: { $in: workerIds } }, { projection: { id: 1, label: 1 } })
    .toArray();
  for (const w of rawWorkers) {
    const wid = typeof w.id === "string" ? w.id.trim() : "";
    const label = typeof w.label === "string" ? w.label.trim() : "";
    if (wid && label) labels.set(wid, label);
  }
  return labels;
}

export async function resolveBookingMetaByIds(
  db: Db,
  bookingIds: readonly string[],
): Promise<Map<string, CashLinkedBookingMeta>> {
  const cleanIds = Array.from(new Set(bookingIds.map((id) => id.trim()).filter(Boolean)));
  const result = new Map<string, CashLinkedBookingMeta>();
  if (cleanIds.length === 0) return result;

  const objectIds = cleanIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const orFilters: Array<Record<string, unknown>> = [{ _id: { $in: cleanIds } }];
  if (objectIds.length > 0) orFilters.push({ _id: { $in: objectIds } });

  const rawBookings = (await db
    .collection("bookings")
    .find({ $or: orFilters }, { projection: { _id: 1, workerId: 1, start: 1 } })
    .toArray()) as Record<string, unknown>[];
  if (rawBookings.length === 0) return result;

  const workerLabelById = await fetchWorkerLabelsByIds(db, rawBookings);
  for (const row of rawBookings) {
    const bookingId = asIdString(row._id).trim();
    if (!bookingId) continue;
    const workerId = typeof row.workerId === "string" ? row.workerId.trim() : "";
    const start = readFiniteNumber(row.start, Number.NaN);
    result.set(bookingId, {
      bookingId,
      workerId,
      workerLabel: workerLabelById.get(workerId) ?? "",
      timeLabel: Number.isFinite(start) ? getMadridDateParts(start).timeLabel : "",
    });
  }
  return result;
}

export async function resolveClientNamesByIds(
  db: Db,
  clientIds: readonly string[],
): Promise<Map<string, string>> {
  const cleanIds = Array.from(new Set(clientIds.map((id) => id.trim()).filter(Boolean)));
  const result = new Map<string, string>();
  if (cleanIds.length === 0) return result;

  const objectIds = cleanIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const orFilters: Array<Record<string, unknown>> = [{ _id: { $in: cleanIds } }];
  if (objectIds.length > 0) {
    orFilters.push({ _id: { $in: objectIds } });
  }

  const users = await db
    .collection("users")
    .find({ $or: orFilters }, { projection: { _id: 1, name: 1, surname: 1 } })
    .toArray();

  for (const user of users) {
    const row = user as Record<string, unknown>;
    const id = asIdString(row._id);
    if (!id) continue;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const surname = typeof row.surname === "string" ? row.surname.trim() : "";
    const fullName = [name, surname].filter(Boolean).join(" ");
    if (fullName) {
      result.set(id, fullName);
    }
  }
  return result;
}

export async function resolveVisibleCashCenters(db: Db, desktopUser: DesktopUser) {
  const allPhysicalCenters = await fetchActivePhysicalCenters(db);
  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);

  if (allowedCenters.length === 0) {
    return {
      physicalCenters: allPhysicalCenters,
      includeOnline: true,
    };
  }

  const allowedSet = new Set(allowedCenters);
  return {
    physicalCenters: allPhysicalCenters.filter((c) => allowedSet.has(c.id)),
    includeOnline: allowedSet.has("online"),
  };
}
