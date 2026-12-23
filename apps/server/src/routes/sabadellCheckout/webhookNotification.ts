import type { Context } from "hono";
import { z } from "zod";
import {
  verifyPaycometNotificationSignature,
  type SabadellClient,
} from "../../payments/sabadell.js";
import { CheckoutError, confirmSabadellOrder } from "../../repositories/checkout.js";
import type { RegisterSabadellCheckoutRoutesOptions, SabadellLogger } from "./contracts.js";

const paycometFieldValueSchema = z.union([z.string(), z.number()]);
const paycometNotifyPayloadSchema = z.record(z.string(), paycometFieldValueSchema.optional());

type PaycometNotifyFields = z.infer<typeof paycometNotifyPayloadSchema>;

async function readNotifyFields(c: Context): Promise<PaycometNotifyFields | null> {
  let rawFields: unknown;
  const contentType = c.req.header("content-type")?.toLowerCase() ?? "";
  try {
    rawFields = contentType.includes("application/json")
      ? await c.req.json()
      : await c.req.parseBody();
  } catch {
    return null;
  }

  const parsedFields = paycometNotifyPayloadSchema.safeParse(rawFields);
  return parsedFields.success ? parsedFields.data : null;
}

function extractNotifyField(fields: PaycometNotifyFields, keys: readonly string[]): string {
  for (const key of keys) {
    const val = fields[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number") return String(val);
  }
  return "";
}

function verifyWebhookSignature(
  fields: PaycometNotifyFields,
  orderId: string,
  sabadell: SabadellClient,
  logger: SabadellLogger,
): boolean {
  if (!sabadell.merchantCode || !sabadell.password) {
    logger.warn(
      { orderId },
      "PAYCOMET webhook signature check skipped (SABADELL_MERCHANT_CODE/PASSWORD unset); verifying via server-to-server orderInfo",
    );
    return true;
  }

  const signature = extractNotifyField(fields, ["NotificationHash", "Signature", "signature"]);
  const valid = verifyPaycometNotificationSignature({
    merchantCode: sabadell.merchantCode,
    password: sabadell.password,
    terminal:
      extractNotifyField(fields, ["TpvID", "Terminal", "terminal"]) || String(sabadell.terminal),
    transactionType: extractNotifyField(fields, ["TransactionType", "transactionType"]),
    order: orderId,
    amount: extractNotifyField(fields, ["Amount", "amount"]),
    currency: extractNotifyField(fields, ["Currency", "currency"]),
    signature,
  });

  if (!valid) {
    logger.warn({ orderId }, "Rejected PAYCOMET webhook with invalid signature");
    return false;
  }
  return true;
}

/** Handles `POST /api/sabadell/notify` PAYCOMET server-to-server IPN webhooks. */
export async function handleSabadellNotify(
  c: Context,
  options: RegisterSabadellCheckoutRoutesOptions,
): Promise<Response> {
  if (!options.db || !options.sabadell?.isConfigured) {
    return c.json({ error: "Sabadell gateway unavailable" }, 503);
  }

  const fields = await readNotifyFields(c);
  if (!fields) {
    return c.json({ error: "Malformed notification payload" }, 400);
  }

  const orderId = extractNotifyField(fields, ["Order", "order"]);
  if (!orderId) {
    return c.json({ error: "Missing Order reference" }, 400);
  }

  if (!verifyWebhookSignature(fields, orderId, options.sabadell, options.logger)) {
    return c.json({ error: "Invalid notification signature" }, 403);
  }

  try {
    await confirmSabadellOrder(options.db, options.sabadell, {
      orderId,
      trustedWebhook: true,
      mailer: options.mailer,
      orderReceiptTokens: options.orderReceiptTokens,
      webOrigin: options.webOrigin,
      apiOrigin: options.apiOrigin,
      logger: options.logger,
    });
    return c.json({ ok: true }, 200);
  } catch (err) {
    if (err instanceof CheckoutError && err.code === "PAYMENT_NOT_COMPLETED") {
      return c.json({ ok: false, code: err.code }, 200);
    }
    options.logger.warn({ err, orderId }, "PAYCOMET webhook verification failed");
    return c.json({ error: "Unable to process notification" }, 400);
  }
}
