import { ObjectId, type Db } from "mongodb";
import type { AuthMailer } from "../auth/mailer.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import type { SabadellClient } from "../payments/sabadell.js";
import { CheckoutError, confirmSabadellOrder } from "../repositories/checkout.js";
import type { JobLogger } from "./dailyScheduler.js";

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOrderIdFilter(orderId: string): Record<string, unknown> {
  if (ObjectId.isValid(orderId)) {
    return { $or: [{ _id: new ObjectId(orderId) }, { _id: orderId as unknown as ObjectId }] };
  }
  return { _id: orderId as unknown as ObjectId };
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
  const {
    db,
    sabadell,
    mailer,
    orderReceiptTokens,
    webOrigin,
    apiOrigin,
    webmasterEmail,
    logger,
    dryRun = false,
  } = options;

  const result: ReconcileSabadellPaymentsResult = {
    skipped: false,
    scanned: 0,
    confirmed: 0,
    markedUnpaid: 0,
    deferred: 0,
    mismatches: 0,
    errors: 0,
    confirmedOrderIds: [],
  };

  if (!sabadell.isConfigured) {
    result.skipped = true;
    logger?.info({}, "Sabadell reconciliation skipped: PAYCOMET gateway is not configured");
    return result;
  }

  const nowMs = options.nowMs ?? Date.now();
  const minAgeMs = Math.max(0, options.minAgeMs ?? DEFAULT_MIN_AGE_MS);
  const abandonAfterMs = Math.max(minAgeMs, options.abandonAfterMs ?? DEFAULT_ABANDON_AFTER_MS);
  const lookbackMs = Math.max(abandonAfterMs, options.lookbackMs ?? DEFAULT_LOOKBACK_MS);
  const batchLimit = Math.max(1, options.batchLimit ?? DEFAULT_BATCH_LIMIT);

  const candidates = await db
    .collection("orders")
    .find({
      payed: false,
      payedCheckTimestamp: { $exists: false },
      timestamp: {
        $gte: nowMs - lookbackMs,
        $lte: nowMs - minAgeMs,
      },
    })
    .sort({ timestamp: 1 })
    .limit(batchLimit)
    .toArray();

  result.scanned = candidates.length;
  if (candidates.length === 0) {
    return result;
  }

  for (const order of candidates) {
    const orderId = String(order._id);
    const orderTimestamp =
      typeof order.timestamp === "number" && Number.isFinite(order.timestamp)
        ? order.timestamp
        : 0;
    const orderAgeMs = nowMs - orderTimestamp;
    const orderUserId = order.userId ? String(order.userId) : "";

    if (dryRun) {
      try {
        const info = await sabadell.orderInfo(orderId);
        const payment = info.payment;
        const isCompleted =
          info.errorCode === 0 &&
          payment &&
          payment.state === 1 &&
          (payment.response === "OK" || payment.stateName === "Completado");
        if (isCompleted) {
          result.confirmed += 1;
          result.confirmedOrderIds.push(orderId);
        } else if (orderAgeMs >= abandonAfterMs) {
          result.markedUnpaid += 1;
        } else {
          result.deferred += 1;
        }
      } catch (err) {
        result.errors += 1;
        logger?.warn(
          { err, orderId },
          "Sabadell reconciliation dry-run failed to query PAYCOMET orderInfo",
        );
      }
      continue;
    }

    try {
      const confirmation = await confirmSabadellOrder(db, sabadell, {
        orderId,
        trustedWebhook: true,
        mailer,
        orderReceiptTokens,
        webOrigin,
        apiOrigin,
        logger,
      });

      await db
        .collection("orders")
        .updateOne(buildOrderIdFilter(orderId), {
          $set: {
            payedCheckTimestamp: nowMs,
            reconciledByCron: true,
          },
        })
        .catch(() => {});

      result.confirmed += 1;
      result.confirmedOrderIds.push(orderId);

      logger?.info(
        {
          orderId,
          userId: orderUserId,
          amountCents: confirmation.amountCents,
        },
        "Reconciled previously unconfirmed Sabadell payment",
      );

      if (mailer && webmasterEmail) {
        const eurAmount = (confirmation.amountCents / 100).toFixed(2);
        const clientLink = orderUserId
          ? `https://admin.inandoutbelleza.es/admin/es/clientes/${encodeURIComponent(orderUserId)}`
          : "";
        const textLines = [
          `Order ${orderId} (€${eurAmount}) was confirmed by the Sabadell reconciliation job.`,
          confirmation.email ? `Customer email: ${confirmation.email}` : "",
          clientLink ? `See client: ${clientLink}` : "",
        ].filter(Boolean);
        const htmlLines = [
          `<p>Order <strong>${escapeHtml(orderId)}</strong> (€${escapeHtml(eurAmount)}) was confirmed by the Sabadell reconciliation job.</p>`,
          confirmation.email
            ? `<p>Customer email: ${escapeHtml(confirmation.email)}</p>`
            : "",
          clientLink
            ? `<p>See client: <a href="${escapeHtml(clientLink)}">${escapeHtml(clientLink)}</a></p>`
            : "",
        ].filter(Boolean);

        await mailer
          .sendEmail({
            to: webmasterEmail,
            subject: `[Sabadell Reconciled] Order ${orderId}`,
            text: textLines.join("\n"),
            html: htmlLines.join(""),
          })
          .catch((mailErr: unknown) => {
            logger?.warn(
              { err: mailErr, orderId },
              "Failed to send webmaster alert for reconciled Sabadell order",
            );
          });
      }
    } catch (err) {
      if (err instanceof CheckoutError && err.code === "PAYMENT_NOT_COMPLETED") {
        if (orderAgeMs >= abandonAfterMs) {
          await db
            .collection("orders")
            .updateOne(
              { ...buildOrderIdFilter(orderId), payed: false },
              { $set: { payedCheckTimestamp: nowMs } },
            );
          result.markedUnpaid += 1;
        } else {
          result.deferred += 1;
        }
        continue;
      }

      if (err instanceof CheckoutError && err.code === "PAYMENT_AMOUNT_MISMATCH") {
        result.mismatches += 1;
        logger?.error(
          { err, orderId, userId: orderUserId },
          "Sabadell reconciliation detected payment amount/currency/terminal mismatch",
        );
        await db
          .collection("orders")
          .updateOne(
            { ...buildOrderIdFilter(orderId), payed: false },
            {
              $set: {
                payedCheckTimestamp: nowMs,
                sabadellReconcileError: err.message,
              },
            },
          )
          .catch(() => {});

        if (mailer && webmasterEmail) {
          await mailer
            .sendEmail({
              to: webmasterEmail,
              subject: `[Sabadell Mismatch Alert] Order ${orderId}`,
              text: `Order ${orderId} failed reconciliation integrity check: ${err.message}`,
              html: `<p>Order <strong>${escapeHtml(orderId)}</strong> failed reconciliation integrity check: ${escapeHtml(err.message)}</p>`,
            })
            .catch(() => {});
        }
        continue;
      }

      // Transient network/timeout/5xx error: do NOT mark payedCheckTimestamp so it retries next run.
      result.errors += 1;
      logger?.warn(
        { err, orderId },
        "Transient error during Sabadell order reconciliation; will retry on next run",
      );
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
