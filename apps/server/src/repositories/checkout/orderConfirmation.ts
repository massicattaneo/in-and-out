import {
  centsToEur,
  type AuthSessionUser,
  type CheckoutOrderConfirmation,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document } from "mongodb";
import type { AuthMailer } from "../../auth/mailer.js";
import type { SabadellClient, SabadellOrderInfoResponse } from "../../payments/sabadell.js";
import type { OrderReceiptTokenService } from "../../pdf/orderReceiptToken.js";
import { normalizeEmail } from "../customerAccount.js";
import { buildOrderIdFilter, CheckoutError } from "./checkoutError.js";
import { dispatchOrderConfirmationEmail } from "./orderConfirmationEmail.js";
import { mapOrderToConfirmation, resolveOrderItemTitles } from "./orderReceiptPdf.js";

export interface ConfirmSabadellOrderOptions {
  orderId: string;
  returnToken?: string;
  authenticatedCustomer?: AuthSessionUser | null;
  trustedWebhook?: boolean;
  mailer?: AuthMailer;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin: string;
  apiOrigin?: string;
  nowMs?: number;
  /** Invoked only for the caller that atomically won the `payed: false -> true` transition. */
  onTransitioned?: () => void;
  logger?: { warn: (obj: Record<string, unknown>, msg: string) => void };
}

interface RecordOrderCashParams {
  db: Db;
  orderDoc: Document;
  orderId: string;
  orderUserId: string;
  amountCents: number;
  nowMs: number;
}

interface OrderAuthorizationParams {
  orderId: string;
  orderEmail: string;
  orderUserId: string;
  sabadell: SabadellClient;
  options: ConfirmSabadellOrderOptions;
  nowMs: number;
}

type VerifiedSabadellPayment = NonNullable<SabadellOrderInfoResponse["payment"]>;

function extractCartEntryIds(entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry: { id?: unknown }) => (typeof entry?.id === "string" ? entry.id : ""))
    .filter(Boolean);
}

function collectOrderCashCartIds(orderDoc: Document): string[] {
  const directCartIds = extractCartEntryIds(orderDoc.cart);
  const giftCartIds = Array.isArray(orderDoc.gifts)
    ? orderDoc.gifts.flatMap((gift: { cart?: unknown }) => extractCartEntryIds(gift?.cart))
    : [];

  return [...directCartIds, ...giftCartIds];
}

async function ensureOrderCashRecorded(params: RecordOrderCashParams): Promise<void> {
  const existingCash = await params.db.collection("cash").findOne({ orderId: params.orderId });
  if (existingCash) return;

  await params.db.collection("cash").insertOne({
    _id: new ObjectId(),
    clientId: params.orderUserId,
    date: params.nowMs,
    description: "Compra online",
    type: "sabadell",
    user: "online",
    amount: centsToEur(params.amountCents),
    orderId: params.orderId,
    cart: collectOrderCashCartIds(params.orderDoc),
  });
}

function customerOwnsOrder(
  customer: AuthSessionUser | null | undefined,
  orderEmail: string,
  orderUserId: string,
): boolean {
  if (!customer || !customer.emailVerified) return false;
  if (customer.email === orderEmail) return true;
  return Boolean(customer.legacyUserId && customer.legacyUserId === orderUserId);
}

function assertCallerAuthorizedForOrder(params: OrderAuthorizationParams): void {
  if (params.options.trustedWebhook) return;

  const hasValidToken = Boolean(
    params.options.returnToken &&
    params.sabadell.verifyReturnToken(params.orderId, params.options.returnToken, params.nowMs),
  );
  if (hasValidToken) return;

  if (
    customerOwnsOrder(params.options.authenticatedCustomer, params.orderEmail, params.orderUserId)
  ) {
    return;
  }

  throw new CheckoutError("FORBIDDEN", "Not authorized to confirm this order", 403);
}

function isSabadellPaymentCompleted(report: SabadellOrderInfoResponse): boolean {
  const payment = report.payment;
  if (report.errorCode !== 0 || !payment || payment.state !== 1) {
    return false;
  }
  return payment.response === "OK" || payment.stateName === "Completado";
}

function assertSabadellPaymentMatchesOrder(
  payment: VerifiedSabadellPayment,
  cleanOrderId: string,
  expectedAmount: unknown,
  expectedTerminal: number,
): void {
  if (payment.order && String(payment.order) !== cleanOrderId) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET order reference mismatch", 400);
  }
  if (payment.terminal !== undefined && Number(payment.terminal) !== expectedTerminal) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET terminal mismatch", 400);
  }
  if (payment.currency && String(payment.currency).toUpperCase() !== "EUR") {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET currency mismatch", 400);
  }
  if (Number(payment.amount) !== Number(expectedAmount)) {
    throw new CheckoutError("PAYMENT_AMOUNT_MISMATCH", "PAYCOMET amount mismatch", 400);
  }
}

async function verifySabadellPayment(
  sabadell: SabadellClient,
  existingOrder: Document,
  cleanOrderId: string,
): Promise<VerifiedSabadellPayment> {
  if (!sabadell.isConfigured) {
    throw new CheckoutError("GATEWAY_UNAVAILABLE", "Sabadell gateway is not configured", 503);
  }

  const paymentReport = await sabadell.orderInfo(cleanOrderId);
  if (!isSabadellPaymentCompleted(paymentReport) || !paymentReport.payment) {
    throw new CheckoutError(
      "PAYMENT_NOT_COMPLETED",
      "Payment is not completed according to Banco Sabadell",
      402,
    );
  }

  assertSabadellPaymentMatchesOrder(
    paymentReport.payment,
    cleanOrderId,
    existingOrder.amount,
    sabadell.terminal,
  );
  return paymentReport.payment;
}

async function markBuyerOnlinePurchase(
  db: Db,
  orderUserId: string,
  purchaseTimestamp: number,
): Promise<void> {
  if (!orderUserId) return;

  const userFilter = ObjectId.isValid(orderUserId)
    ? { _id: new ObjectId(orderUserId) }
    : { _id: orderUserId as unknown as ObjectId };
  await db.collection("users").updateOne(userFilter, {
    $set: {
      lastBoughtOnline: purchaseTimestamp,
      isSmartInactive: false,
    },
  });
}

async function runPostTransitionSideEffects(params: {
  db: Db;
  finalizedDoc: Document;
  orderId: string;
  orderUserId: string;
  confirmation: CheckoutOrderConfirmation;
  receiptToken?: string;
  options: ConfirmSabadellOrderOptions;
  nowMs: number;
}): Promise<void> {
  params.options.onTransitioned?.();
  await ensureOrderCashRecorded({
    db: params.db,
    orderDoc: params.finalizedDoc,
    orderId: params.orderId,
    orderUserId: params.orderUserId,
    amountCents: params.confirmation.amountCents,
    nowMs: params.nowMs,
  });

  await markBuyerOnlinePurchase(
    params.db,
    params.orderUserId,
    params.confirmation.timestamp || params.nowMs,
  );

  if (params.options.mailer && params.confirmation.email) {
    await dispatchOrderConfirmationEmail({
      db: params.db,
      finalizedDoc: params.finalizedDoc,
      orderId: params.orderId,
      confirmation: params.confirmation,
      mailer: params.options.mailer,
      webOrigin: params.options.webOrigin,
      apiOrigin: params.options.apiOrigin,
      receiptToken: params.receiptToken,
      logger: params.options.logger,
    });
  }
}

async function loadAndAuthorizeOrder(
  db: Db,
  sabadell: SabadellClient,
  options: ConfirmSabadellOrderOptions,
  nowMs: number,
): Promise<{
  cleanOrderId: string;
  idFilter: Record<string, unknown>;
  existing: Document;
  orderUserId: string;
}> {
  const cleanOrderId = options.orderId.trim();
  if (!cleanOrderId) {
    throw new CheckoutError("ORDER_NOT_FOUND", "Order ID is required", 400);
  }

  const idFilter = buildOrderIdFilter(cleanOrderId);
  const existing = await db.collection("orders").findOne(idFilter);
  if (!existing) {
    throw new CheckoutError("ORDER_NOT_FOUND", "Order not found", 404);
  }

  const orderEmail = typeof existing.email === "string" ? normalizeEmail(existing.email) : "";
  const orderUserId = existing.userId ? String(existing.userId) : "";
  assertCallerAuthorizedForOrder({
    orderId: cleanOrderId,
    orderEmail,
    orderUserId,
    sabadell,
    options,
    nowMs,
  });

  return { cleanOrderId, idFilter, existing, orderUserId };
}

async function transitionOrderToPaid(
  db: Db,
  idFilter: Record<string, unknown>,
  payment: VerifiedSabadellPayment,
  nowMs: number,
): Promise<Document | null> {
  return db.collection("orders").findOneAndUpdate(
    { ...idFilter, payed: false },
    {
      $set: {
        payed: true,
        payedAt: nowMs,
        sabadellState: payment.stateName ?? "Completado",
        ...(payment.authCode ? { sabadellAuthCode: payment.authCode } : {}),
      },
    },
    { returnDocument: "after" },
  );
}

/**
 * Verifies an order with PAYCOMET server-to-server (`orderInfo`), atomically transitions
 * `payed: false -> true`, records `cash`, and dispatches confirmation email + Gift PDFs.
 */
export async function confirmSabadellOrder(
  db: Db,
  sabadell: SabadellClient,
  options: ConfirmSabadellOrderOptions,
): Promise<CheckoutOrderConfirmation> {
  const nowMs = options.nowMs ?? Date.now();
  const { cleanOrderId, idFilter, existing, orderUserId } = await loadAndAuthorizeOrder(
    db,
    sabadell,
    options,
    nowMs,
  );

  const receiptToken = options.orderReceiptTokens?.signToken(cleanOrderId);
  if (existing.payed === true) {
    const items = await resolveOrderItemTitles(db, existing);
    const confirmation = mapOrderToConfirmation(existing, items, receiptToken);
    // Crash recovery: if a previous run died after flipping `payed: true` before writing `cash`, heal it now.
    await ensureOrderCashRecorded({
      db,
      orderDoc: existing,
      orderId: cleanOrderId,
      orderUserId,
      amountCents: confirmation.amountCents,
      nowMs,
    });
    return confirmation;
  }

  const payment = await verifySabadellPayment(sabadell, existing, cleanOrderId);
  const updated = await transitionOrderToPaid(db, idFilter, payment, nowMs);
  const finalizedDoc = updated ?? (await db.collection("orders").findOne(idFilter)) ?? existing;
  const items = await resolveOrderItemTitles(db, finalizedDoc);
  const confirmation = mapOrderToConfirmation(finalizedDoc, items, receiptToken);

  // Only the caller that won the atomic `payed: false -> true` transition writes cash & sends email.
  if (updated) {
    await runPostTransitionSideEffects({
      db,
      finalizedDoc,
      orderId: cleanOrderId,
      orderUserId,
      confirmation,
      receiptToken,
      options,
      nowMs,
    });
  }

  return confirmation;
}
