import type { Db } from "mongodb";
import { asCleanString, asIdString } from "./bookingNormalization.js";

export interface RawDayCashRow {
  bookingId?: unknown;
  clientId?: unknown;
  cart?: unknown;
  user?: unknown;
  amount?: unknown;
  deleted?: unknown;
}

export interface PaidCheckableBooking {
  id: string;
  start?: number;
  clientId?: string | null;
  treatments?: readonly string[];
  isPaid?: boolean;
}

function isValidInCenterCashRow(row: RawDayCashRow): boolean {
  if (row.deleted === true) return false;
  if (typeof row.amount !== "number" || row.amount <= 0) return false;
  return asCleanString(row.user).toLowerCase() !== "online";
}

function extractFallbackCashPayment(
  row: RawDayCashRow,
): { clientId: string; cart: string[] } | null {
  const clientId = asIdString(row.clientId).trim();
  if (!clientId || !Array.isArray(row.cart)) return null;
  const cart = row.cart.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0,
  );
  return cart.length > 0 ? { clientId, cart } : null;
}

function collectDayCashPayments(cashRows: readonly RawDayCashRow[]): {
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

export async function fetchDayCashRows(
  db: Db,
  dayStartMs: number,
  dayEndMs: number,
): Promise<RawDayCashRow[]> {
  const rows = await db
    .collection("cash")
    .find(
      { date: { $gte: dayStartMs, $lte: dayEndMs } },
      { projection: { bookingId: 1, clientId: 1, cart: 1, user: 1, amount: 1, deleted: 1 } },
    )
    .toArray();
  return rows as RawDayCashRow[];
}

export function applyPaidFlagsToBookings<T extends PaidCheckableBooking>(
  bookings: readonly T[],
  cashRows: readonly RawDayCashRow[],
): void {
  const { paidBookingIds, poolByClient } = collectDayCashPayments(cashRows);
  const ordered = [...bookings].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  for (const booking of ordered) {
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
