import {
  CHECKOUT_ERROR_CODE_TO_QUERY_SLUG,
  extractClientIp,
  stripTrailingSlashes,
} from "@in-and-out/domain";
import type { Context } from "hono";
import type { Db } from "mongodb";
import {
  validateChallengeUrl,
  type SabadellClient,
  type SabadellExecutePurchaseResponse,
} from "../../payments/sabadell.js";
import {
  CheckoutError,
  confirmSabadellOrder,
  createPendingSabadellOrder,
  type PendingSabadellOrderResult,
} from "../../repositories/checkout.js";
import { parseCheckoutSubmissionForm, type CheckoutSubmitInput } from "./checkoutFormParser.js";
import {
  buildCheckoutRedirectUrl,
  buildOrderIdFilter,
  isAllowedFormOrigin,
  resolveSessionCustomer,
  type CheckoutLocale,
  type RegisterSabadellCheckoutRoutesOptions,
  type ResolvedSessionCustomer,
  type SabadellLogger,
} from "./contracts.js";

interface ExecuteCardPurchaseParams {
  db: Db;
  sabadell: SabadellClient;
  pending: PendingSabadellOrderResult;
  paytpvToken: string;
  locale: CheckoutLocale;
  webOrigin: string;
  headers: Headers;
  authenticatedCustomer: ResolvedSessionCustomer;
  options: RegisterSabadellCheckoutRoutesOptions;
}

interface ResolvePurchaseOutcomeParams {
  db: Db;
  sabadell: SabadellClient;
  purchase: SabadellExecutePurchaseResponse;
  orderId: string;
  returnToken: string;
  urlOk: string;
  urlKo: string;
  webOrigin: string;
  locale: CheckoutLocale;
  authenticatedCustomer: ResolvedSessionCustomer;
  options: RegisterSabadellCheckoutRoutesOptions;
}

interface FrictionlessConfirmationParams {
  db: Db;
  sabadell: SabadellClient;
  orderId: string;
  returnToken: string;
  authenticatedCustomer: ResolvedSessionCustomer;
  webOrigin: string;
  options: RegisterSabadellCheckoutRoutesOptions;
}

interface SubmitCheckoutOrderParams {
  db: Db;
  sabadell: SabadellClient;
  input: CheckoutSubmitInput;
  paytpvToken: string;
  locale: CheckoutLocale;
  webOrigin: string;
  headers: Headers;
  options: RegisterSabadellCheckoutRoutesOptions;
}

const ERROR_CODE_TO_QUERY_SLUG = CHECKOUT_ERROR_CODE_TO_QUERY_SLUG;

async function recordCardRejectionTimestamp(
  db: Db,
  orderId: string,
  logger: SabadellLogger,
): Promise<void> {
  await db
    .collection("orders")
    .updateOne(buildOrderIdFilter(orderId), { $set: { payedCheckTimestamp: Date.now() } })
    .catch((updateErr: unknown) => {
      logger.warn(
        { err: updateErr, orderId },
        "Failed to persist payedCheckTimestamp after PAYCOMET card rejection",
      );
    });
}

async function recordSabadellUserId(params: {
  db: Db;
  orderId: string;
  sabadellUserId: string;
  logger: SabadellLogger;
}): Promise<void> {
  await params.db
    .collection("orders")
    .updateOne(buildOrderIdFilter(params.orderId), {
      $set: { sabadellUserId: params.sabadellUserId },
    })
    .catch((updateErr: unknown) => {
      params.logger.warn(
        { err: updateErr, orderId: params.orderId },
        "Failed to persist sabadellUserId metadata on order",
      );
    });
}

async function confirmFrictionlessPurchase(params: FrictionlessConfirmationParams): Promise<void> {
  // Frictionless payment without 3DS challenge: confirm immediately if PAYCOMET reports completion.
  try {
    await confirmSabadellOrder(params.db, params.sabadell, {
      orderId: params.orderId,
      returnToken: params.returnToken,
      authenticatedCustomer: params.authenticatedCustomer,
      mailer: params.options.mailer,
      orderReceiptTokens: params.options.orderReceiptTokens,
      webOrigin: params.webOrigin,
      apiOrigin: params.options.apiOrigin,
      logger: params.options.logger,
    });
  } catch (confirmErr) {
    params.options.logger.warn(
      { err: confirmErr, orderId: params.orderId },
      "Immediate frictionless order confirmation deferred to return redirect",
    );
  }
}

async function resolvePurchaseOutcomeUrl(params: ResolvePurchaseOutcomeParams): Promise<string> {
  if (params.purchase.errorCode !== 0) {
    params.options.logger.warn(
      {
        orderId: params.orderId,
        errorCode: params.purchase.errorCode,
        errorMessage: params.purchase.error?.message,
      },
      "PAYCOMET executePurchase failed",
    );
    return params.urlKo;
  }

  if (params.purchase.challengeUrl) {
    const safeChallenge = validateChallengeUrl(params.purchase.challengeUrl);
    if (!safeChallenge) {
      params.options.logger.warn(
        { orderId: params.orderId, challengeUrl: params.purchase.challengeUrl },
        "Blocked invalid PAYCOMET 3DS challengeUrl",
      );
      return buildCheckoutRedirectUrl(params.webOrigin, params.locale, {
        status: "ko",
        error: "gateway_unavailable",
      });
    }
    return safeChallenge;
  }

  await confirmFrictionlessPurchase({
    db: params.db,
    sabadell: params.sabadell,
    orderId: params.orderId,
    returnToken: params.returnToken,
    authenticatedCustomer: params.authenticatedCustomer,
    webOrigin: params.webOrigin,
    options: params.options,
  });

  return params.urlOk;
}

async function executeCardPurchase(params: ExecuteCardPurchaseParams): Promise<string> {
  const { db, sabadell, pending, paytpvToken, locale, webOrigin, options } = params;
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
    await recordCardRejectionTimestamp(db, pending.orderId, options.logger);
    return buildCheckoutRedirectUrl(webOrigin, locale, {
      status: "ko",
      error: "card_rejected",
    });
  }

  const clientIp = extractClientIp(params.headers, "127.0.0.1");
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

  await recordSabadellUserId({
    db,
    orderId: pending.orderId,
    sabadellUserId: String(purchase.idUser ?? cardUser.idUser),
    logger: options.logger,
  });

  return resolvePurchaseOutcomeUrl({
    db,
    sabadell,
    purchase,
    orderId: pending.orderId,
    returnToken,
    urlOk,
    urlKo,
    webOrigin,
    locale,
    authenticatedCustomer: params.authenticatedCustomer,
    options,
  });
}

function mapCheckoutFailureToRedirectUrl(params: {
  err: unknown;
  webOrigin: string;
  locale: CheckoutLocale;
  logger: SabadellLogger;
}): string {
  if (params.err instanceof CheckoutError) {
    params.logger.warn(
      { code: params.err.code, message: params.err.message },
      "Sabadell checkout validation rejected request",
    );
    return buildCheckoutRedirectUrl(params.webOrigin, params.locale, {
      status: "ko",
      error: ERROR_CODE_TO_QUERY_SLUG[params.err.code] ?? "generic",
    });
  }

  params.logger.error({ err: params.err }, "Unexpected Sabadell checkout error");
  return buildCheckoutRedirectUrl(params.webOrigin, params.locale, {
    status: "ko",
    error: "generic",
  });
}

async function submitCheckoutOrder(params: SubmitCheckoutOrderParams): Promise<string> {
  try {
    const authenticatedCustomer = await resolveSessionCustomer(
      params.options.auth,
      params.db,
      params.headers,
    );
    const pending = await createPendingSabadellOrder(params.db, params.input, {
      authenticatedCustomer,
    });
    return await executeCardPurchase({
      db: params.db,
      sabadell: params.sabadell,
      pending,
      paytpvToken: params.paytpvToken,
      locale: params.locale,
      webOrigin: params.webOrigin,
      headers: params.headers,
      authenticatedCustomer,
      options: params.options,
    });
  } catch (err) {
    return mapCheckoutFailureToRedirectUrl({
      err,
      webOrigin: params.webOrigin,
      locale: params.locale,
      logger: params.options.logger,
    });
  }
}

/** Handles `POST /api/sabadell/checkout` JET-IFRAME payment form submissions. */
export async function handleSabadellCheckout(
  c: Context,
  options: RegisterSabadellCheckoutRoutesOptions,
): Promise<Response> {
  const webOrigin = stripTrailingSlashes(options.webOrigin);

  if (!isAllowedFormOrigin(c.req.raw.headers, c.req.url, webOrigin, options.corsOrigins)) {
    options.logger.warn(
      { origin: c.req.header("origin"), referer: c.req.header("referer") },
      "Blocked Sabadell checkout POST from untrusted origin",
    );
    return c.json({ error: "Untrusted request origin", code: "FORBIDDEN" }, 403);
  }

  const parsedForm = await parseCheckoutSubmissionForm(c);
  if (!parsedForm.ok) {
    return c.redirect(
      buildCheckoutRedirectUrl(webOrigin, parsedForm.locale, {
        status: "ko",
        error: parsedForm.errorSlug,
      }),
      303,
    );
  }

  if (!options.db || !options.sabadell?.isConfigured) {
    return c.redirect(
      buildCheckoutRedirectUrl(webOrigin, parsedForm.locale, {
        status: "ko",
        error: "gateway_unavailable",
      }),
      303,
    );
  }

  const redirectUrl = await submitCheckoutOrder({
    db: options.db,
    sabadell: options.sabadell,
    input: parsedForm.input,
    paytpvToken: parsedForm.paytpvToken,
    locale: parsedForm.locale,
    webOrigin,
    headers: c.req.raw.headers,
    options,
  });
  return c.redirect(redirectUrl, 303);
}
