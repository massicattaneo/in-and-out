import type { Db } from "mongodb";
import { asCleanString, asIdString } from "./bookingNormalization.js";

export interface RawDayCashRow {
  bookingId?: unknown;
  clientId?: unknown;
  cart?: unknown;
  user?: unknown;
  amount?: unknown;
  description?: unknown;
  deleted?: unknown;
}

export interface RawDayBonusRow {
  clientId?: unknown;
  transactions?: unknown;
  deleted?: unknown;
}

export interface DayPaymentRows {
  cashRows: RawDayCashRow[];
  bonusRows: RawDayBonusRow[];
  dayStartMs: number;
  dayEndMs: number;
}

export type BookingPaidVia = "cash" | "bonus" | "clientCash";

export interface PaidCheckableBooking {
  id: string;
  start?: number;
  clientId?: string | null;
  treatments?: readonly string[];
  isPaid?: boolean;
  paidVia?: BookingPaidVia | null;
  paidHint?: string | null;
}

interface TrackedClientCashRow {
  amount: number;
  description: string;
  remainingCart: Map<string, number>;
  consumed: boolean;
}

interface DayPaymentPools {
  paidBookingIds: Set<string>;
  clientCashRows: Map<string, TrackedClientCashRow[]>;
  bonusTreatmentPoolByClient: Map<string, Map<string, number>>;
  bonusCreditCountByClient: Map<string, number>;
}

function isValidInCenterCashRow(row: RawDayCashRow): boolean {
  if (row.deleted === true) return false;
  if (typeof row.amount !== "number" || row.amount <= 0) return false;
  return asCleanString(row.user).toLowerCase() !== "online";
}

function buildCartCountMap(rawCart: unknown): Map<string, number> {
  const counts = new Map<string, number>();
  if (!Array.isArray(rawCart)) return counts;
  for (const item of rawCart) {
    if (typeof item !== "string") continue;
    const clean = item.trim();
    if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
  }
  return counts;
}

function addToClientTreatmentPool(
  poolByClient: Map<string, Map<string, number>>,
  clientId: string,
  treatmentId: string,
): void {
  const counts = poolByClient.get(clientId) ?? new Map<string, number>();
  poolByClient.set(clientId, counts);
  counts.set(treatmentId, (counts.get(treatmentId) ?? 0) + 1);
}

function collectDayCashPayments(cashRows: readonly RawDayCashRow[]): {
  paidBookingIds: Set<string>;
  clientCashRows: Map<string, TrackedClientCashRow[]>;
} {
  const paidBookingIds = new Set<string>();
  const clientCashRows = new Map<string, TrackedClientCashRow[]>();

  for (const row of cashRows) {
    if (!isValidInCenterCashRow(row)) continue;
    const bookingId = asIdString(row.bookingId).trim();
    if (bookingId) {
      paidBookingIds.add(bookingId);
      continue;
    }
    const clientId = asIdString(row.clientId).trim();
    if (!clientId) continue;
    const list = clientCashRows.get(clientId) ?? [];
    clientCashRows.set(clientId, list);
    list.push({
      amount: row.amount as number,
      description: asCleanString(row.description),
      remainingCart: buildCartCountMap(row.cart),
      consumed: false,
    });
  }
  return { paidBookingIds, clientCashRows };
}

function recordBonusTransactionInDay(params: {
  rawTx: unknown;
  clientId: string;
  dayStartMs: number;
  dayEndMs: number;
  treatmentPoolByClient: Map<string, Map<string, number>>;
  creditCountByClient: Map<string, number>;
}): void {
  if (!params.rawTx || typeof params.rawTx !== "object") return;
  const tx = params.rawTx as Record<string, unknown>;
  const created = typeof tx.created === "number" ? tx.created : Number.NaN;
  if (!Number.isFinite(created) || created < params.dayStartMs || created > params.dayEndMs) return;

  const treatmentId = asCleanString(tx.treatmentId);
  if (treatmentId) {
    addToClientTreatmentPool(params.treatmentPoolByClient, params.clientId, treatmentId);
  } else if (typeof tx.amount === "number" && tx.amount > 0) {
    params.creditCountByClient.set(
      params.clientId,
      (params.creditCountByClient.get(params.clientId) ?? 0) + 1,
    );
  }
}

function collectDayBonusRedemptions(
  bonusRows: readonly RawDayBonusRow[],
  dayStartMs: number,
  dayEndMs: number,
): {
  treatmentPoolByClient: Map<string, Map<string, number>>;
  creditCountByClient: Map<string, number>;
} {
  const treatmentPoolByClient = new Map<string, Map<string, number>>();
  const creditCountByClient = new Map<string, number>();

  for (const row of bonusRows) {
    if (row.deleted === true || !Array.isArray(row.transactions)) continue;
    const clientId = asIdString(row.clientId).trim();
    if (!clientId) continue;
    for (const rawTx of row.transactions) {
      recordBonusTransactionInDay({
        rawTx,
        clientId,
        dayStartMs,
        dayEndMs,
        treatmentPoolByClient,
        creditCountByClient,
      });
    }
  }

  return { treatmentPoolByClient, creditCountByClient };
}

function buildNeededCounts(treatmentIds: readonly string[]): Map<string, number> {
  const needed = new Map<string, number>();
  for (const id of treatmentIds) {
    needed.set(id, (needed.get(id) ?? 0) + 1);
  }
  return needed;
}

function consumeFromMap(counts: Map<string, number> | undefined, treatmentIds: readonly string[]) {
  if (!counts) return false;
  const needed = buildNeededCounts(treatmentIds);
  for (const [id, qty] of needed) {
    if ((counts.get(id) ?? 0) < qty) return false;
  }
  for (const [id, qty] of needed) {
    counts.set(id, (counts.get(id) ?? 0) - qty);
  }
  return true;
}

function consumeTreatmentsFromClientCashRows(
  rows: TrackedClientCashRow[] | undefined,
  treatmentIds: readonly string[],
): boolean {
  if (!rows || rows.length === 0) return false;
  const needed = buildNeededCounts(treatmentIds);

  for (const [id, qty] of needed) {
    const available = rows.reduce((sum, r) => sum + (r.remainingCart.get(id) ?? 0), 0);
    if (available < qty) return false;
  }

  for (const [id, qty] of needed) {
    let remaining = qty;
    for (const row of rows) {
      const has = row.remainingCart.get(id) ?? 0;
      if (has <= 0) continue;
      const take = Math.min(has, remaining);
      row.remainingCart.set(id, has - take);
      row.consumed = true;
      remaining -= take;
      if (remaining === 0) break;
    }
  }
  return true;
}

function formatCashHint(row: TrackedClientCashRow): string {
  const eur = `${row.amount.toFixed(2).replace(".", ",")} €`;
  return row.description ? `${eur} · ${row.description}` : eur;
}

export async function fetchDayPaymentRows(
  db: Db,
  dayStartMs: number,
  dayEndMs: number,
): Promise<DayPaymentRows> {
  const [cashRows, bonusRows] = await Promise.all([
    db
      .collection("cash")
      .find(
        { date: { $gte: dayStartMs, $lte: dayEndMs } },
        {
          projection: {
            bookingId: 1,
            clientId: 1,
            cart: 1,
            user: 1,
            amount: 1,
            description: 1,
            deleted: 1,
          },
        },
      )
      .toArray(),
    db
      .collection("bonus")
      .find(
        {
          deleted: { $ne: true },
          "transactions.created": { $gte: dayStartMs, $lte: dayEndMs },
        },
        { projection: { clientId: 1, transactions: 1, deleted: 1 } },
      )
      .toArray(),
  ]);
  return {
    cashRows: cashRows as RawDayCashRow[],
    bonusRows: bonusRows as RawDayBonusRow[],
    dayStartMs,
    dayEndMs,
  };
}

function matchExactPaidSource(
  booking: PaidCheckableBooking,
  pools: DayPaymentPools,
): "cash" | "bonus" | null {
  if (pools.paidBookingIds.has(booking.id)) return "cash";
  const treatmentIds = booking.treatments ?? [];
  const clientId = booking.clientId ?? "";
  if (!clientId || treatmentIds.length === 0) return null;

  if (consumeTreatmentsFromClientCashRows(pools.clientCashRows.get(clientId), treatmentIds)) {
    return "cash";
  }
  if (consumeFromMap(pools.bonusTreatmentPoolByClient.get(clientId), treatmentIds)) {
    return "bonus";
  }
  return null;
}

function matchClientFallbackSource(
  booking: PaidCheckableBooking,
  pools: DayPaymentPools,
): { via: "clientCash" | "bonus"; hint: string | null } | null {
  const clientId = booking.clientId ?? "";
  if (!clientId) return null;

  const remainingCredits = pools.bonusCreditCountByClient.get(clientId) ?? 0;
  if (remainingCredits > 0) {
    pools.bonusCreditCountByClient.set(clientId, remainingCredits - 1);
    return { via: "bonus", hint: null };
  }

  const unconsumedCash = pools.clientCashRows.get(clientId)?.find((r) => !r.consumed);
  if (unconsumedCash) {
    unconsumedCash.consumed = true;
    return { via: "clientCash", hint: formatCashHint(unconsumedCash) };
  }
  return null;
}

export function applyPaidFlagsToBookings<T extends PaidCheckableBooking>(
  bookings: readonly T[],
  payments: DayPaymentRows,
): void {
  const cash = collectDayCashPayments(payments.cashRows);
  const bonus = collectDayBonusRedemptions(
    payments.bonusRows,
    payments.dayStartMs,
    payments.dayEndMs,
  );
  const pools: DayPaymentPools = {
    paidBookingIds: cash.paidBookingIds,
    clientCashRows: cash.clientCashRows,
    bonusTreatmentPoolByClient: bonus.treatmentPoolByClient,
    bonusCreditCountByClient: bonus.creditCountByClient,
  };

  const ordered = [...bookings].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const unmatched: T[] = [];

  for (const booking of ordered) {
    const exact = matchExactPaidSource(booking, pools);
    if (exact) {
      booking.isPaid = true;
      booking.paidVia = exact;
      booking.paidHint = null;
    } else {
      unmatched.push(booking);
    }
  }

  for (const booking of unmatched) {
    const fallback = matchClientFallbackSource(booking, pools);
    booking.isPaid = fallback !== null;
    booking.paidVia = fallback?.via ?? null;
    booking.paidHint = fallback?.hint ?? null;
  }
}
