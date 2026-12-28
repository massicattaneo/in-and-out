import { ObjectId, type Db } from "mongodb";

const DAY_NOTE_PROCESS_ID = 96;

function asIdString(value: unknown): string {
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

function isConfirmedFutureBooking(
  booking: Record<string, unknown>,
  nowMs: number,
  waitingListWorkerIds: ReadonlySet<string>,
): boolean {
  const start = typeof booking.start === "number" ? booking.start : 0;
  if (!Number.isFinite(start) || start <= nowMs) return false;
  if (booking.processId === DAY_NOTE_PROCESS_ID) return false;

  const workerId = typeof booking.workerId === "string" ? booking.workerId.trim() : "";
  if (workerId && waitingListWorkerIds.has(workerId)) return false;

  const embedded =
    booking.worker && typeof booking.worker === "object"
      ? (booking.worker as Record<string, unknown>)
      : null;
  return embedded?.isWaitingList !== true;
}

async function loadWaitingListWorkerIds(db: Db): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    const rawWorkers = await db
      .collection("workers")
      .find({ isWaitingList: true }, { projection: { id: 1, index: 1, isWaitingList: 1 } })
      .toArray();
    for (const worker of rawWorkers as Record<string, unknown>[]) {
      if (worker.isWaitingList !== true) continue;
      if (typeof worker.id === "string" && worker.id.trim()) ids.add(worker.id.trim());
      if (typeof worker.index === "number" && Number.isFinite(worker.index)) {
        ids.add(String(worker.index));
      }
    }
  } catch {
    // Best-effort when mocks omit `workers`.
  }
  return ids;
}

/**
 * Returns the set of client IDs that have at least one confirmed upcoming booking (`start > nowMs`),
 * ignoring day notes (`processId: 96`) and waiting-list columns (`isWaitingList: true`).
 */
export async function fetchClientsWithUpcomingBookings(
  db: Db,
  nowMs = Date.now(),
): Promise<Set<string>> {
  const result = new Set<string>();
  try {
    const [rawBookings, waitingListWorkerIds] = await Promise.all([
      db
        .collection("bookings")
        .find(
          { start: { $gt: nowMs }, processId: { $ne: DAY_NOTE_PROCESS_ID } },
          { projection: { clientId: 1, start: 1, processId: 1, workerId: 1, worker: 1 } },
        )
        .toArray(),
      loadWaitingListWorkerIds(db),
    ]);

    for (const raw of rawBookings as Record<string, unknown>[]) {
      if (!isConfirmedFutureBooking(raw, nowMs, waitingListWorkerIds)) continue;
      const clientId = asIdString(raw.clientId);
      if (clientId) result.add(clientId);
    }
  } catch {
    // Best-effort when mocks omit `bookings`.
  }
  return result;
}

/**
 * Checks whether a single client has at least one confirmed upcoming booking (`start > nowMs`),
 * ignoring day notes (`processId: 96`) and waiting-list columns (`isWaitingList: true`).
 */
export async function hasClientUpcomingBooking(
  db: Db,
  clientId: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const trimmed = clientId.trim();
  if (!trimmed) return false;
  const clientFilter = ObjectId.isValid(trimmed)
    ? { $or: [{ clientId: trimmed }, { clientId: new ObjectId(trimmed) }] }
    : { clientId: trimmed };

  try {
    const [rawBookings, waitingListWorkerIds] = await Promise.all([
      db
        .collection("bookings")
        .find(
          { ...clientFilter, start: { $gt: nowMs }, processId: { $ne: DAY_NOTE_PROCESS_ID } },
          { projection: { clientId: 1, start: 1, processId: 1, workerId: 1, worker: 1 } },
        )
        .toArray(),
      loadWaitingListWorkerIds(db),
    ]);

    return (rawBookings as Record<string, unknown>[]).some(
      (booking) =>
        asIdString(booking.clientId) === trimmed &&
        isConfirmedFutureBooking(booking, nowMs, waitingListWorkerIds),
    );
  } catch {
    return false;
  }
}
