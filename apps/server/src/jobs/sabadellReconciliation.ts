import { ObjectId, type Db, type Document } from "mongodb";
import type { AuthMailer } from "../auth/mailer.js";
import type { SabadellClient, SabadellOrderInfoResponse } from "../payments/sabadell.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import { CheckoutError, confirmSabadellOrder } from "../repositories/checkout.js";
import type { JobLogger } from "./dailyScheduler.js";
import {
  sendWebmasterMismatchAlert,
  sendWebmasterReconciledAlert,
} from "./sabadellReconciliation/webmasterAlerts.js";

const DEFAULT_MIN_AGE_MS = 5 * 60 * 1000; // 5 minutes grace period for 3DS & normal return/webhook
const DEFAULT_ABANDON_AFTER_MS = 2 * 60 * 60 * 1000; // 2 hours before marking unpaid order closed
const DEFAULT_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000; // 7 days max lookback window
const DEFAULT_BATCH_LIMIT = 50;

export interface ReconcileSabadellPaymentsOptions {
  db: Db;
  sabadell: SabadellClient;
  mailer?: AuthMailer;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin: string;
  apiOrigin?: string;
  webmasterEmail?: string;
  logger?: JobLogger;
  nowMs?: number;
  minAgeMs?: number;
  abandonAfterMs?: number;
  lookbackMs?: number;
  batchLimit?: number;
  dryRun?: boolean;
}

export interface ReconcileSabadellPaymentsResult {
  skipped: boolean;
  scanned: number;
  confirmed: number;
  markedUnpaid: number;
  deferred: number;
  mismatches: number;
  errors: number;
  confirmedOrderIds: string[];
}

interface ReconciliationWindow {
  nowMs: number;
  minAgeMs: number;
  abandonAfterMs: number;
  lookbackMs: number;
  batchLimit: number;
}

interface CandidateOrder {
  orderId: string;
  orderAgeMs: number;
  orderUserId: string;
}

interface ReconciliationContext {
  options: ReconcileSabadellPaymentsOptions;
  nowMs: number;
  abandonAfterMs: number;
}

function buildOrderIdFilter(orderId: string): Record<string, unknown> {
  if (ObjectId.isValid(orderId)) {
    return { $or: [{ _id: new ObjectId(orderId) }, { _id: orderId as unknown as ObjectId }] };
  }
  return { _id: orderId as unknown as ObjectId };
}

function createEmptyReconciliationResult(): ReconcileSabadellPaymentsResult {
  return {
    skipped: false,
    scanned: 0,
    confirmed: 0,
    markedUnpaid: 0,
    deferred: 0,
    mismatches: 0,
    errors: 0,
    confirmedOrderIds: [],
  };
}

function resolveReconciliationWindow(
  options: ReconcileSabadellPaymentsOptions,
): ReconciliationWindow {
  const nowMs = options.nowMs ?? Date.now();
  const minAgeMs = Math.max(0, options.minAgeMs ?? DEFAULT_MIN_AGE_MS);
  const abandonAfterMs = Math.max(minAgeMs, options.abandonAfterMs ?? DEFAULT_ABANDON_AFTER_MS);
  const lookbackMs = Math.max(abandonAfterMs, options.lookbackMs ?? DEFAULT_LOOKBACK_MS);
  const batchLimit = Math.max(1, options.batchLimit ?? DEFAULT_BATCH_LIMIT);
  return { nowMs, minAgeMs, abandonAfterMs, lookbackMs, batchLimit };
}

function mapOrderDocToCandidate(orderDoc: Document, nowMs: number): CandidateOrder {
  const orderTimestamp =
    typeof orderDoc.timestamp === "number" && Number.isFinite(orderDoc.timestamp)
      ? orderDoc.timestamp
      : 0;
  return {
    orderId: String(orderDoc._id),
    orderAgeMs: nowMs - orderTimestamp,
    orderUserId: orderDoc.userId ? String(orderDoc.userId) : "",
  };
}

async function fetchUnpaidCandidateOrders(
  db: Db,
  window: ReconciliationWindow,
): Promise<CandidateOrder[]> {
  const orderDocs = await db
    .collection("orders")
    .find({
      payed: false,
      payedCheckTimestamp: { $exists: false },
      timestamp: {
        $gte: window.nowMs - window.lookbackMs,
        $lte: window.nowMs - window.minAgeMs,
      },
    })
    .sort({ timestamp: 1 })
    .limit(window.batchLimit)
    .toArray();

  return orderDocs.map((orderDoc) => mapOrderDocToCandidate(orderDoc, window.nowMs));
}

function isCompletedGatewayPayment(gatewayResponse: SabadellOrderInfoResponse): boolean {
  const payment = gatewayResponse.payment;
  return Boolean(
    gatewayResponse.errorCode === 0 &&
    payment &&
    payment.state === 1 &&
    (payment.response === "OK" || payment.stateName === "Completado"),
  );
}

async function reconcileDryRunCandidate(
  candidate: CandidateOrder,
  ctx: ReconciliationContext,
  result: ReconcileSabadellPaymentsResult,
): Promise<void> {
  try {
    const gatewayResponse = await ctx.options.sabadell.orderInfo(candidate.orderId);
    if (isCompletedGatewayPayment(gatewayResponse)) {
      result.confirmed += 1;
      result.confirmedOrderIds.push(candidate.orderId);
      return;
    }
    if (candidate.orderAgeMs >= ctx.abandonAfterMs) {
      result.markedUnpaid += 1;
      return;
    }
    result.deferred += 1;
  } catch (err) {
    result.errors += 1;
    ctx.options.logger?.warn(
      { err, orderId: candidate.orderId },
      "Sabadell reconciliation dry-run failed to query PAYCOMET orderInfo",
    );
  }
}

async function markOrderReconciledByCron(
  ctx: ReconciliationContext,
  orderId: string,
): Promise<void> {
  await ctx.options.db
    .collection("orders")
    .updateOne(buildOrderIdFilter(orderId), {
      $set: {
        payedCheckTimestamp: ctx.nowMs,
        reconciledByCron: true,
      },
    })
    .catch((updateErr: unknown) => {
      ctx.options.logger?.warn(
        { err: updateErr, orderId },
        "Failed to persist reconciledByCron metadata on Sabadell order",
      );
    });
}

async function handleUncompletedPayment(
  candidate: CandidateOrder,
  ctx: ReconciliationContext,
  result: ReconcileSabadellPaymentsResult,
): Promise<void> {
  if (candidate.orderAgeMs < ctx.abandonAfterMs) {
    result.deferred += 1;
    return;
  }

  await ctx.options.db
    .collection("orders")
    .updateOne(
      { ...buildOrderIdFilter(candidate.orderId), payed: false },
      { $set: { payedCheckTimestamp: ctx.nowMs } },
    );
  result.markedUnpaid += 1;
}

async function handlePaymentMismatch(
  candidate: CandidateOrder,
  err: CheckoutError,
  ctx: ReconciliationContext,
  result: ReconcileSabadellPaymentsResult,
): Promise<void> {
  const { db, mailer, webmasterEmail, logger } = ctx.options;
  result.mismatches += 1;
  logger?.error(
    { err, orderId: candidate.orderId, userId: candidate.orderUserId },
    "Sabadell reconciliation detected payment amount/currency/terminal mismatch",
  );

  await db
    .collection("orders")
    .updateOne(
      { ...buildOrderIdFilter(candidate.orderId), payed: false },
      {
        $set: {
          payedCheckTimestamp: ctx.nowMs,
          sabadellReconcileError: err.message,
        },
      },
    )
    .catch((updateErr: unknown) => {
      logger?.warn(
        { err: updateErr, orderId: candidate.orderId },
        "Failed to persist sabadellReconcileError metadata",
      );
    });

  await sendWebmasterMismatchAlert({
    mailer,
    webmasterEmail,
    orderId: candidate.orderId,
    errorMessage: err.message,
    logger,
  });
}

async function handleReconciliationError(
  candidate: CandidateOrder,
  err: unknown,
  ctx: ReconciliationContext,
  result: ReconcileSabadellPaymentsResult,
): Promise<void> {
  if (err instanceof CheckoutError && err.code === "PAYMENT_NOT_COMPLETED") {
    await handleUncompletedPayment(candidate, ctx, result);
    return;
  }

  if (err instanceof CheckoutError && err.code === "PAYMENT_AMOUNT_MISMATCH") {
    await handlePaymentMismatch(candidate, err, ctx, result);
    return;
  }

  // Transient network/timeout/5xx error: do NOT mark payedCheckTimestamp so it retries next run.
  result.errors += 1;
  ctx.options.logger?.warn(
    { err, orderId: candidate.orderId },
    "Transient error during Sabadell order reconciliation; will retry on next run",
  );
}

async function reconcileLiveCandidate(
  candidate: CandidateOrder,
  ctx: ReconciliationContext,
  result: ReconcileSabadellPaymentsResult,
): Promise<void> {
  const { db, sabadell, mailer, orderReceiptTokens, webOrigin, apiOrigin, webmasterEmail, logger } =
    ctx.options;

  try {
    let transitionedByJob = false;
    const confirmation = await confirmSabadellOrder(db, sabadell, {
      orderId: candidate.orderId,
      trustedWebhook: true,
      mailer,
      orderReceiptTokens,
      webOrigin,
      apiOrigin,
      nowMs: ctx.nowMs,
      onTransitioned: () => {
        transitionedByJob = true;
      },
      logger,
    });

    if (!transitionedByJob) {
      return;
    }

    await markOrderReconciledByCron(ctx, candidate.orderId);
    result.confirmed += 1;
    result.confirmedOrderIds.push(candidate.orderId);

    logger?.info(
      {
        orderId: candidate.orderId,
        userId: candidate.orderUserId,
        amountCents: confirmation.amountCents,
      },
      "Reconciled previously unconfirmed Sabadell payment",
    );

    await sendWebmasterReconciledAlert({
      mailer,
      webmasterEmail,
      orderId: candidate.orderId,
      orderUserId: candidate.orderUserId,
      amountCents: confirmation.amountCents,
      customerEmail: confirmation.email,
      logger,
    });
  } catch (err) {
    await handleReconciliationError(candidate, err, ctx, result);
  }
}

/** Ensures a compound index for efficient unpaid-order reconciliation queries. */
export async function ensureSabadellReconciliationIndexes(db: Db): Promise<void> {
  await db.collection("orders").createIndex(
    { payed: 1, payedCheckTimestamp: 1, timestamp: -1 },
    {
      name: "orders_sabadell_reconcile",
      background: true,
    },
  );
}

/**
 * Reconciles unpaid Sabadell/PAYCOMET orders against PAYCOMET's `orderInfo` API.
 *
 * Improvements over the legacy 04:00 job:
 * - Runs on a short interval (default 15m) so orphaned payments are recovered quickly.
 * - Enforces a 5-minute grace period so active 3DS challenges are not interrupted.
 * - Defers non-completed orders until `abandonAfterMs` (2h) instead of permanently closing
 *   them on the first check; transient network/5xx errors never close an order.
 * - Bounds the MongoDB query to a 7-day lookback window and batch size limit.
 * - Reuses `confirmSabadellOrder` for atomic `payed: false -> true`, amount/currency/terminal
 *   verification, `cash` insertion, receipt + gift PDFs, and customer email dispatch.
 */
export async function reconcileSabadellPayments(
  options: ReconcileSabadellPaymentsOptions,
): Promise<ReconcileSabadellPaymentsResult> {
  const result = createEmptyReconciliationResult();
  const { db, sabadell, logger, dryRun = false } = options;

  if (!sabadell.isConfigured) {
    result.skipped = true;
    logger?.info({}, "Sabadell reconciliation skipped: PAYCOMET gateway is not configured");
    return result;
  }

  const window = resolveReconciliationWindow(options);
  const candidates = await fetchUnpaidCandidateOrders(db, window);
  result.scanned = candidates.length;
  if (candidates.length === 0) {
    return result;
  }

  const ctx: ReconciliationContext = {
    options,
    nowMs: window.nowMs,
    abandonAfterMs: window.abandonAfterMs,
  };

  for (const candidate of candidates) {
    if (dryRun) {
      await reconcileDryRunCandidate(candidate, ctx, result);
    } else {
      await reconcileLiveCandidate(candidate, ctx, result);
    }
  }

  logger?.info(
    {
      scanned: result.scanned,
      confirmed: result.confirmed,
      markedUnpaid: result.markedUnpaid,
      deferred: result.deferred,
      mismatches: result.mismatches,
      errors: result.errors,
    },
    "Sabadell payment reconciliation cycle finished",
  );

  return result;
}
