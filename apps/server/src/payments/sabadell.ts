import { createHash, createHmac, randomBytes } from "node:crypto";
import { constantTimeEqualUtf8 } from "../security/constantTime.js";

export const PAYCOMET_REST_BASE_URL = "https://rest.paycomet.com";
export const PAYCOMET_JET_IFRAME_BASE_URL =
  "https://api.paycomet.com/gateway/paycomet.jetiframe.js";

const REQUEST_TIMEOUT_MS = 15_000;
const RETURN_TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface SabadellAddUserResponse {
  errorCode: number;
  idUser?: number;
  tokenUser?: string;
  error?: {
    message?: string;
    detail?: unknown;
  };
}

export interface SabadellExecutePurchaseInput {
  amountCents: number;
  idUser: number;
  tokenUser: string;
  orderId: string;
  originalIp: string;
  urlOk: string;
  urlKo: string;
  productDescription?: string;
  customerEmail?: string;
  customerId?: string;
}

export interface SabadellExecutePurchaseResponse {
  errorCode: number;
  amount?: number;
  currency?: string;
  methodId?: number;
  order?: string;
  authCode?: string;
  idUser?: number;
  tokenUser?: string;
  cardCountry?: string;
  challengeUrl?: string;
  error?: {
    message?: string;
    detail?: unknown;
  };
}

export interface SabadellOrderInfoResponse {
  errorCode: number;
  payment?: {
    order?: string;
    state?: number;
    stateName?: string;
    response?: string;
    terminal?: number;
    amount?: string | number;
    currency?: string;
    authCode?: string;
    errorCode?: number;
    errorDescription?: string;
    cardCountry?: string;
  };
  error?: {
    message?: string;
    detail?: unknown;
  };
}

export interface SabadellClient {
  readonly isConfigured: boolean;
  readonly terminal: number;
  readonly jetId: string | null;
  readonly testMode: boolean;
  readonly merchantCode?: string;
  readonly password?: string;
  signReturnToken: (orderId: string, issuedAtMs?: number) => string;
  verifyReturnToken: (orderId: string, token: string, nowMs?: number) => boolean;
  addUser: (jetToken: string) => Promise<SabadellAddUserResponse>;
  executePurchase: (
    input: SabadellExecutePurchaseInput,
  ) => Promise<SabadellExecutePurchaseResponse>;
  orderInfo: (orderId: string) => Promise<SabadellOrderInfoResponse>;
}

export interface CreateSabadellClientOptions {
  apiKey?: string;
  terminal?: number;
  jetId?: string;
  merchantCode?: string;
  password?: string;
  testMode?: boolean;
  forceNonSecure?: boolean;
  tokenSecret?: string;
  fetchImpl?: typeof fetch;
}

/** Validates that a 3DS challenge URL is a well-formed HTTPS URL before redirecting the user. */
export function validateChallengeUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Verifies PAYCOMET IPN/webhook SHA-512 signature when merchant code and password are configured. */
export function verifyPaycometNotificationSignature(params: {
  merchantCode: string;
  password: string;
  terminal: string;
  transactionType: string;
  order: string;
  amount: string;
  currency: string;
  signature: string;
}): boolean {
  if (!params.merchantCode || !params.password || !params.signature) return false;
  // NOSONAR — MD5 of merchant password is required by the PAYCOMET IPN SHA-512 signature spec.
  const md5Password = createHash("md5").update(params.password, "utf8").digest("hex"); // NOSONAR
  const payload =
    params.merchantCode +
    params.terminal +
    params.transactionType +
    params.order +
    params.amount +
    params.currency +
    md5Password;
  const expected = createHash("sha512").update(payload, "utf8").digest("hex").toLowerCase();
  return constantTimeEqualUtf8(expected, params.signature.trim().toLowerCase());
}

interface ResolvedSabadellConfig {
  apiKey: string;
  terminal: number;
  jetId: string | null;
  testMode: boolean;
  forceNonSecure: boolean;
  fetchFn: typeof fetch;
  isConfigured: boolean;
  hmacSecret: string;
}

function resolveHmacSecret(tokenSecret: string | undefined, apiKey: string): string {
  // Ephemeral random fallback ensures tests/unconfigured dev still have unique non-static HMAC keys.
  return tokenSecret?.trim() || apiKey || randomBytes(32).toString("hex");
}

function resolveSabadellConfig(options: CreateSabadellClientOptions): ResolvedSabadellConfig {
  const apiKey = options.apiKey?.trim() || "";
  const terminal = options.terminal ?? 0;
  const jetId = options.jetId?.trim() || null;
  const testMode = options.testMode ?? true;
  const forceNonSecure = options.forceNonSecure ?? false;
  const fetchFn = options.fetchImpl ?? fetch;
  const isConfigured = Boolean(apiKey && terminal > 0 && jetId);
  const hmacSecret = resolveHmacSecret(options.tokenSecret, apiKey);
  return {
    apiKey,
    terminal,
    jetId,
    testMode,
    forceNonSecure,
    fetchFn,
    isConfigured,
    hmacSecret,
  };
}

function computeReturnTokenMac(hmacSecret: string, orderId: string, tsPart: string): string {
  return createHmac("sha256", hmacSecret)
    .update(`sabadell-return:${orderId}:${tsPart}`)
    .digest("hex")
    .slice(0, 32);
}

function signSabadellReturnToken(hmacSecret: string, orderId: string, issuedAtMs: number): string {
  const tsPart = Math.trunc(issuedAtMs).toString(36);
  return `${tsPart}.${computeReturnTokenMac(hmacSecret, orderId, tsPart)}`;
}

function verifySabadellReturnToken(params: {
  hmacSecret: string;
  orderId: string;
  token: string;
  nowMs: number;
}): boolean {
  const trimmed = params.token.trim();
  const dotIndex = trimmed.indexOf(".");
  if (dotIndex <= 0) return false;
  const tsPart = trimmed.slice(0, dotIndex);
  const sigPart = trimmed.slice(dotIndex + 1);
  if (!sigPart || sigPart.length !== 32) return false;

  const issuedAtMs = Number.parseInt(tsPart, 36);
  if (!Number.isFinite(issuedAtMs) || issuedAtMs <= 0) return false;
  if (params.nowMs - issuedAtMs > RETURN_TOKEN_MAX_AGE_MS || issuedAtMs - params.nowMs > 60_000) {
    return false;
  }

  const expected = computeReturnTokenMac(params.hmacSecret, params.orderId, tsPart);
  return constantTimeEqualUtf8(expected, sigPart);
}

async function postPaycometRequest<T>(
  config: Pick<ResolvedSabadellConfig, "apiKey" | "isConfigured" | "fetchFn">,
  path: string,
  body: unknown,
): Promise<T> {
  if (!config.isConfigured) {
    throw new Error("Sabadell PAYCOMET gateway is not configured");
  }
  const res = await config.fetchFn(`${PAYCOMET_REST_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "PAYCOMET-API-TOKEN": config.apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return (await res.json()) as T;
}

function buildMerchantCustomerBlock(
  input: Pick<SabadellExecutePurchaseInput, "customerEmail" | "customerId">,
): Record<string, unknown> {
  if (!input.customerEmail && !input.customerId) return {};
  return {
    merchantData: {
      customer: {
        ...(input.customerId ? { id: input.customerId } : {}),
        ...(input.customerEmail ? { email: input.customerEmail } : {}),
      },
    },
  };
}

function buildExecutePurchasePayload(
  config: Pick<ResolvedSabadellConfig, "terminal" | "forceNonSecure">,
  input: SabadellExecutePurchaseInput,
): Record<string, unknown> {
  const cleanIp =
    input.originalIp && input.originalIp !== "unknown" ? input.originalIp : "127.0.0.1";
  return {
    payment: {
      terminal: config.terminal,
      amount: String(input.amountCents),
      idUser: input.idUser,
      tokenUser: input.tokenUser,
      order: input.orderId,
      methodId: "1",
      originalIp: cleanIp,
      currency: "EUR",
      secure: config.forceNonSecure ? 0 : 1,
      userInteraction: 1,
      urlOk: input.urlOk.slice(0, 255),
      urlKo: input.urlKo.slice(0, 255),
      ...(input.productDescription
        ? { productDescription: input.productDescription.slice(0, 128) }
        : {}),
      ...buildMerchantCustomerBlock(input),
    },
  };
}

/** Creates a PAYCOMET / Banco Sabadell REST client with strict timeouts and HMAC return tokens. */
export function createSabadellClient(options: CreateSabadellClientOptions = {}): SabadellClient {
  const config = resolveSabadellConfig(options);

  return {
    isConfigured: config.isConfigured,
    terminal: config.terminal,
    jetId: config.jetId,
    testMode: config.testMode,
    merchantCode: options.merchantCode,
    password: options.password,
    signReturnToken: (orderId: string, issuedAtMs = Date.now()) =>
      signSabadellReturnToken(config.hmacSecret, orderId, issuedAtMs),
    verifyReturnToken: (orderId: string, token: string, nowMs = Date.now()) =>
      verifySabadellReturnToken({
        hmacSecret: config.hmacSecret,
        orderId,
        token,
        nowMs,
      }),
    addUser(jetToken: string) {
      return postPaycometRequest<SabadellAddUserResponse>(config, "/v1/cards", {
        terminal: config.terminal,
        jetToken,
      });
    },
    executePurchase(input: SabadellExecutePurchaseInput) {
      return postPaycometRequest<SabadellExecutePurchaseResponse>(
        config,
        "/v1/payments",
        buildExecutePurchasePayload(config, input),
      );
    },
    orderInfo(orderId: string) {
      return postPaycometRequest<SabadellOrderInfoResponse>(
        config,
        `/v1/payments/${encodeURIComponent(orderId)}/info`,
        {
          payment: {
            order: orderId,
            terminal: config.terminal,
          },
        },
      );
    },
  };
}
