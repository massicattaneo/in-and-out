import type { Context } from "hono";
import { z } from "zod";
import { CheckoutError, confirmSabadellOrder } from "../../repositories/checkout.js";
import { resolveSessionCustomer, type RegisterSabadellCheckoutRoutesOptions } from "./contracts.js";

const confirmRequestSchema = z.object({
  orderId: z.string().trim().min(1).max(64),
  token: z.string().trim().min(1).max(128).optional(),
});

type ConfirmRequestPayload = z.infer<typeof confirmRequestSchema>;

async function parseConfirmationBody(
  c: Context,
): Promise<{ ok: true; payload: ConfirmRequestPayload } | { ok: false; error: string }> {
  let rawJson: unknown;
  try {
    rawJson = await c.req.json();
  } catch {
    return { ok: false, error: "Invalid JSON payload" };
  }

  const parsed = confirmRequestSchema.safeParse(rawJson);
  if (!parsed.success) {
    return { ok: false, error: "Invalid confirmation request" };
  }

  return { ok: true, payload: parsed.data };
}

/** Handles `POST /api/sabadell/confirm` return-redirect order confirmations. */
export async function handleSabadellConfirm(
  c: Context,
  options: RegisterSabadellCheckoutRoutesOptions,
): Promise<Response> {
  if (!options.db || !options.sabadell) {
    return c.json({ error: "Sabadell gateway unavailable", code: "GATEWAY_UNAVAILABLE" }, 503);
  }

  const parsedBody = await parseConfirmationBody(c);
  if (!parsedBody.ok) {
    return c.json({ error: parsedBody.error, code: "INVALID_PAYLOAD" }, 400);
  }

  try {
    const authenticatedCustomer = await resolveSessionCustomer(
      options.auth,
      options.db,
      c.req.raw.headers,
    );
    const confirmation = await confirmSabadellOrder(options.db, options.sabadell, {
      orderId: parsedBody.payload.orderId,
      returnToken: parsedBody.payload.token,
      authenticatedCustomer,
      mailer: options.mailer,
      orderReceiptTokens: options.orderReceiptTokens,
      webOrigin: options.webOrigin,
      apiOrigin: options.apiOrigin,
      logger: options.logger,
    });
    return c.json(confirmation, 200);
  } catch (err) {
    if (err instanceof CheckoutError) {
      return c.json(
        { error: err.message, code: err.code },
        err.status as 400 | 401 | 402 | 403 | 404 | 503,
      );
    }
    options.logger.error({ err }, "Failed to confirm Sabadell order");
    return c.json({ error: "Failed to confirm order", code: "INTERNAL_ERROR" }, 500);
  }
}
