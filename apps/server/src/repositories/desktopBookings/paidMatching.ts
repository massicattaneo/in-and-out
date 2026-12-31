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

export interface PaidCheckableBooking {
  id: string;
  start?: number;
  clientId?: string | null;
  treatments?: readonly string[];
  isPaid?: boolean;
  paidVia?: "cash" | "bonus" | null;
}

interface DayPaymentPools {
  paidBookingIds: Set<string>;
  cashPoolByClient: Map<string, Map<string, number>>;
  bonusTreatmentPoolByClient: Map<string, Map<string, number>>;
  bonusCreditCountByClient: Map<string, number>;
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
    for (const item of payment.cart) {
      addToClientTreatmentPool(poolByClient, payment.clientId, item);
    }
  }
  return { paidBookingIds, poolByClient };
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

function consumePaidTreatments(
  counts: Map<string, number> | undefined,
  treatmentIds: readonly string[],
): boolean {
  if (!counts) return false;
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
        { projection: { bookingId: 1, clientId: 1, cart: 1, user: 1, amount: 1, deleted: 1 } },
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

function resolveBookingPaidSource(
  booking: PaidCheckableBooking,
  pools: DayPaymentPools,
): "cash" | "bonus" | null {
  if (pools.paidBookingIds.has(booking.id)) return "cash";
  const treatmentIds = booking.treatments ?? [];
  const clientId = booking.clientId ?? "";
  if (!clientId || treatmentIds.length === 0) return null;

  if (consumePaidTreatments(pools.cashPoolByClient.get(clientId), treatmentIds)) return "cash";
  if (consumePaidTreatments(pools.bonusTreatmentPoolByClient.get(clientId), treatmentIds)) {
    return "bonus";
  }

  const remainingCredits = pools.bonusCreditCountByClient.get(clientId) ?? 0;
  if (remainingCredits > 0) {
    pools.bonusCreditCountByClient.set(clientId, remainingCredits - 1);
    return "bonus";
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
    cashPoolByClient: cash.poolByClient,
    bonusTreatmentPoolByClient: bonus.treatmentPoolByClient,
    bonusCreditCountByClient: bonus.creditCountByClient,
  };

  const ordered = [...bookings].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  for (const booking of ordered) {
    const source = resolveBookingPaidSource(booking, pools);
    booking.isPaid = source !== null;
    booking.paidVia = source;
  }
}
