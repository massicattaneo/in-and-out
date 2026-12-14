import {
  checkoutSubmitInputSchema,
  extractClientIp,
  stripTrailingSlashes,
  type getPinoLogger,
} from "@in-and-out/domain";
import type { Hono } from "hono";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import type { AuthInstance } from "../auth/auth.js";
import type { AuthMailer } from "../auth/mailer.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import {
  validateChallengeUrl,
  verifyPaycometNotificationSignature,
  type SabadellClient,
} from "../payments/sabadell.js";
import {
  CheckoutError,
  confirmSabadellOrder,
  createPendingSabadellOrder,
  type CheckoutErrorCode,
} from "../repositories/checkout.js";
import { resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";

export interface RegisterSabadellCheckoutRoutesOptions {
  db?: Db;
  auth?: AuthInstance;
  mailer?: AuthMailer;
  sabadell?: SabadellClient;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin: string;
  apiOrigin?: string;
  corsOrigins: string[];
  logger: ReturnType<typeof getPinoLogger>;
}

const confirmRequestSchema = z.object({
  orderId: z.string().trim().min(1).max(64),
  token: z.string().trim().min(1).max(128).optional(),
});

const ERROR_CODE_TO_QUERY_SLUG: Record<CheckoutErrorCode, string> = {
  EMPTY_CART: "empty_cart",
  INVALID_CART_ITEM: "invalid_item",
  AUTH_REQUIRED: "auth_required",
  INVALID_SHIPPING: "invalid_shipping",
  PRICE_CHANGED: "price_changed",
  DUPLICATE_SUBMISSION: "duplicate_submission",
  ORDER_NOT_FOUND: "order_not_found",
  FORBIDDEN: "forbidden",
  PAYMENT_NOT_COMPLETED: "payment_not_completed",
  PAYMENT_AMOUNT_MISMATCH: "payment_amount_mismatch",
  GATEWAY_UNAVAILABLE: "gateway_unavailable",
};

function getCheckoutPath(locale: "es" | "en"): string {
  return locale === "en" ? "/en/checkout" : "/es/cesta";
}

function buildCheckoutRedirectUrl(
  webOrigin: string,
  locale: "es" | "en",
  params: Record<string, string>,
): string {
  const base = stripTrailingSlashes(webOrigin);
  const search = new URLSearchParams(params);
  return `${base}${getCheckoutPath(locale)}?${search.toString()}`;
}

function normalizeOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

function isAllowedFormOrigin(
  headers: Headers,
  requestUrl: string,
  webOrigin: string,
  corsOrigins: readonly string[],
): boolean {
  const originHeader = headers.get("origin");
  const refererHeader = headers.get("referer");
  const candidate =
    normalizeOrigin(originHeader ?? undefined) ?? normalizeOrigin(refererHeader ?? undefined);
  if (!candidate) {
    // Allow requests without Origin/Referer (e.g. non-browser integration tests),
    // while enforcing strict origin matching whenever a browser sends either header.
    return true;
  }

  const allowed = new Set<string>();
  const reqOrigin = normalizeOrigin(requestUrl);
  if (reqOrigin) allowed.add(reqOrigin);
  const webNorm = normalizeOrigin(webOrigin);
  if (webNorm) allowed.add(webNorm);
  for (const origin of corsOrigins) {
    const norm = normalizeOrigin(origin);
    if (norm) allowed.add(norm);
  }
  return allowed.has(candidate);
}

async function resolveSessionCustomer(
  auth: AuthInstance | undefined,
  db: Db | undefined,
  headers: Headers,
) {
  if (!auth || !db) return null;
  const session = await auth.api.getSession({ headers });
  if (!session?.user) return null;
  return resolveAuthenticatedCustomer(db, session.user);
}

/** Registers Sabadell/PAYCOMET checkout, confirmation, and webhook routes. */
export function registerSabadellCheckoutRoutes(
  app: Hono,
  options: RegisterSabadellCheckoutRoutesOptions,
) {
  app.post("/api/sabadell/checkout", async (c) => {
    const webOrigin = stripTrailingSlashes(options.webOrigin);
    let locale: "es" | "en" = "es";

    if (!isAllowedFormOrigin(c.req.raw.headers, c.req.url, webOrigin, options.corsOrigins)) {
      options.logger.warn(
        {
          origin: c.req.header("origin"),
          referer: c.req.header("referer"),
        },
        "Blocked Sabadell checkout POST from untrusted origin",
      );
      return c.json({ error: "Untrusted request origin", code: "FORBIDDEN" }, 403);
    }

    let rawBody: Record<string, string | File>;
    try {
      rawBody = await c.req.parseBody();
    } catch {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, { status: "ko", error: "invalid_payload" }),
        303,
      );
    }

    const rawLocale = typeof rawBody.locale === "string" ? rawBody.locale.trim() : "";
    if (rawLocale === "en") locale = "en";

    const rawCheckoutPayload =
      typeof rawBody.checkoutPayload === "string" ? rawBody.checkoutPayload : "";
    if (!rawCheckoutPayload || rawCheckoutPayload.length > 65_536) {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, { status: "ko", error: "invalid_payload" }),
        303,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawCheckoutPayload);
    } catch {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, { status: "ko", error: "invalid_payload" }),
        303,
      );
    }

    const parsedInput = checkoutSubmitInputSchema.safeParse(parsedJson);
    if (!parsedInput.success) {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, { status: "ko", error: "invalid_item" }),
        303,
      );
    }
    locale = parsedInput.data.locale;

    const paytpvToken = typeof rawBody.paytpvToken === "string" ? rawBody.paytpvToken.trim() : "";
    if (paytpvToken.length < 8 || paytpvToken.length > 512) {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, {
          status: "ko",
          error: "card_token_missing",
        }),
        303,
      );
    }

    if (!options.db || !options.sabadell?.isConfigured) {
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, {
          status: "ko",
          error: "gateway_unavailable",
        }),
        303,
      );
    }

    const db = options.db;
    const sabadell = options.sabadell;

    try {
      const authenticatedCustomer = await resolveSessionCustomer(
        options.auth,
        db,
        c.req.raw.headers,
      );

      const pending = await createPendingSabadellOrder(db, parsedInput.data, {
        authenticatedCustomer,
      });

      const returnToken = sabadell.signReturnToken(pending.orderId);
      const urlOk = buildCheckoutRedirectUrl(webOrigin, locale, {
        status: "ok",
        orderId: pending.orderId,
        token: returnToken,
      });
      const urlKo = buildCheckoutRedirectUrl(webOrigin, locale, {
        status: "ko",
        orderId: pending.orderId,
        error: "payment_declined",
      });

      const cardUser = await sabadell.addUser(paytpvToken);
      if (cardUser.errorCode !== 0 || !cardUser.idUser || !cardUser.tokenUser) {
        options.logger.warn(
          { orderId: pending.orderId, errorCode: cardUser.errorCode },
          "PAYCOMET addUser rejected card token",
        );
        await db
          .collection("orders")
          .updateOne(
            ObjectId.isValid(pending.orderId)
              ? { _id: new ObjectId(pending.orderId) }
              : { _id: pending.orderId as unknown as ObjectId },
            { $set: { payedCheckTimestamp: Date.now() } },
          )
          .catch(() => {});
        return c.redirect(
          buildCheckoutRedirectUrl(webOrigin, locale, {
            status: "ko",
            error: "card_rejected",
          }),
          303,
        );
      }

      const clientIp = extractClientIp(c.req.raw.headers, "127.0.0.1");
      const purchase = await sabadell.executePurchase({
        amountCents: pending.quote.totalCents,
        idUser: cardUser.idUser,
        tokenUser: cardUser.tokenUser,
        orderId: pending.orderId,
        originalIp: clientIp,
        urlOk,
        urlKo,
        productDescription: `In&Out Belleza #${pending.orderId.slice(-8).toUpperCase()}`,
        customerEmail: pending.email,
        customerId: pending.userId,
      });

      await db
        .collection("orders")
        .updateOne(
          ObjectId.isValid(pending.orderId)
            ? { _id: new ObjectId(pending.orderId) }
            : { _id: pending.orderId as unknown as ObjectId },
          {
            $set: {
              sabadellUserId: String(purchase.idUser ?? cardUser.idUser),
            },
          },
        )
        .catch(() => {});

      if (purchase.errorCode !== 0) {
        options.logger.warn(
          {
            orderId: pending.orderId,
            errorCode: purchase.errorCode,
            errorMessage: purchase.error?.message,
          },
          "PAYCOMET executePurchase failed",
        );
        return c.redirect(urlKo, 303);
      }

      if (purchase.challengeUrl) {
        const safeChallenge = validateChallengeUrl(purchase.challengeUrl);
        if (!safeChallenge) {
          options.logger.warn(
            { orderId: pending.orderId, challengeUrl: purchase.challengeUrl },
            "Blocked invalid PAYCOMET 3DS challengeUrl",
          );
          return c.redirect(
            buildCheckoutRedirectUrl(webOrigin, locale, {
              status: "ko",
              error: "gateway_unavailable",
            }),
            303,
          );
        }
        return c.redirect(safeChallenge, 303);
      }

      // Frictionless payment without 3DS challenge: confirm immediately if PAYCOMET reports completion.
      try {
        await confirmSabadellOrder(db, sabadell, {
          orderId: pending.orderId,
          returnToken,
          authenticatedCustomer,
          mailer: options.mailer,
          orderReceiptTokens: options.orderReceiptTokens,
          webOrigin,
          apiOrigin: options.apiOrigin,
          logger: options.logger,
        });
      } catch (confirmErr) {
        options.logger.warn(
          { err: confirmErr, orderId: pending.orderId },
          "Immediate frictionless order confirmation deferred to return redirect",
        );
      }

      return c.redirect(urlOk, 303);
    } catch (err) {
      if (err instanceof CheckoutError) {
        options.logger.warn(
          { code: err.code, message: err.message },
          "Sabadell checkout validation rejected request",
        );
        return c.redirect(
          buildCheckoutRedirectUrl(webOrigin, locale, {
            status: "ko",
            error: ERROR_CODE_TO_QUERY_SLUG[err.code] ?? "generic",
          }),
          303,
        );
      }

      options.logger.error({ err }, "Unexpected Sabadell checkout error");
      return c.redirect(
        buildCheckoutRedirectUrl(webOrigin, locale, { status: "ko", error: "generic" }),
        303,
      );
    }
  });

  app.post("/api/sabadell/confirm", async (c) => {
    if (!options.db || !options.sabadell) {
      return c.json({ error: "Sabadell gateway unavailable", code: "GATEWAY_UNAVAILABLE" }, 503);
    }

    let rawJson: unknown;
    try {
      rawJson = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload", code: "INVALID_PAYLOAD" }, 400);
    }

    const parsed = confirmRequestSchema.safeParse(rawJson);
    if (!parsed.success) {
      return c.json({ error: "Invalid confirmation request", code: "INVALID_PAYLOAD" }, 400);
    }

    try {
      const authenticatedCustomer = await resolveSessionCustomer(
        options.auth,
        options.db,
        c.req.raw.headers,
      );
      const confirmation = await confirmSabadellOrder(options.db, options.sabadell, {
        orderId: parsed.data.orderId,
        returnToken: parsed.data.token,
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
  });

  app.post("/api/sabadell/notify", async (c) => {
    if (!options.db || !options.sabadell?.isConfigured) {
      return c.json({ error: "Sabadell gateway unavailable" }, 503);
    }

    let fields: Record<string, unknown> = {};
    const contentType = c.req.header("content-type")?.toLowerCase() ?? "";
    try {
      if (contentType.includes("application/json")) {
        const json = await c.req.json();
        if (json && typeof json === "object") {
          fields = json as Record<string, unknown>;
        }
      } else {
        fields = await c.req.parseBody();
      }
    } catch {
      return c.json({ error: "Malformed notification payload" }, 400);
    }

    const getStr = (keys: string[]): string => {
      for (const key of keys) {
        const val = fields[key];
        if (typeof val === "string" && val.trim()) return val.trim();
        if (typeof val === "number") return String(val);
      }
      return "";
    };

    const orderId = getStr(["Order", "order"]);
    if (!orderId) {
      return c.json({ error: "Missing Order reference" }, 400);
    }

    if (options.sabadell.merchantCode && options.sabadell.password) {
      const signature = getStr(["NotificationHash", "Signature", "signature"]);
      const valid = verifyPaycometNotificationSignature({
        merchantCode: options.sabadell.merchantCode,
        password: options.sabadell.password,
        terminal: getStr(["TpvID", "Terminal", "terminal"]) || String(options.sabadell.terminal),
        transactionType: getStr(["TransactionType", "transactionType"]),
        order: orderId,
        amount: getStr(["Amount", "amount"]),
        currency: getStr(["Currency", "currency"]),
        signature,
      });
      if (!valid) {
        options.logger.warn({ orderId }, "Rejected PAYCOMET webhook with invalid signature");
        return c.json({ error: "Invalid notification signature" }, 403);
      }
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
  });
}
