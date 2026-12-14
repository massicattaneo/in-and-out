import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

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

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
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
  return constantTimeEquals(expected, params.signature.trim().toLowerCase());
}

/** Creates a PAYCOMET / Banco Sabadell REST client with strict timeouts and HMAC return tokens. */
export function createSabadellClient(options: CreateSabadellClientOptions = {}): SabadellClient {
  const apiKey = options.apiKey?.trim() || "";
  const terminal = options.terminal ?? 0;
  const jetId = options.jetId?.trim() || null;
  const testMode = options.testMode ?? true;
  const forceNonSecure = options.forceNonSecure ?? false;
  const fetchFn = options.fetchImpl ?? fetch;
  const isConfigured = Boolean(apiKey && terminal > 0 && jetId);

  // Ephemeral random fallback ensures tests/unconfigured dev still have unique non-static HMAC keys.
  const hmacSecret = options.tokenSecret?.trim() || apiKey || randomBytes(32).toString("hex");

  const signReturnToken = (orderId: string, issuedAtMs = Date.now()): string => {
    const ts = Math.trunc(issuedAtMs).toString(36);
    const mac = createHmac("sha256", hmacSecret)
      .update(`sabadell-return:${orderId}:${ts}`)
      .digest("hex")
      .slice(0, 32);
    return `${ts}.${mac}`;
  };

  const verifyReturnToken = (orderId: string, token: string, nowMs = Date.now()): boolean => {
    const trimmed = token.trim();
    const dotIndex = trimmed.indexOf(".");
    if (dotIndex <= 0) return false;
    const tsPart = trimmed.slice(0, dotIndex);
    const sigPart = trimmed.slice(dotIndex + 1);
    if (!sigPart || sigPart.length !== 32) return false;

    const issuedAtMs = Number.parseInt(tsPart, 36);
    if (!Number.isFinite(issuedAtMs) || issuedAtMs <= 0) return false;
    if (nowMs - issuedAtMs > RETURN_TOKEN_MAX_AGE_MS || issuedAtMs - nowMs > 60_000) {
      return false;
    }

    const expected = createHmac("sha256", hmacSecret)
      .update(`sabadell-return:${orderId}:${tsPart}`)
      .digest("hex")
      .slice(0, 32);
    return constantTimeEquals(expected, sigPart);
  };

  const postJson = async <T>(path: string, body: unknown): Promise<T> => {
    if (!isConfigured) {
      throw new Error("Sabadell PAYCOMET gateway is not configured");
    }
    const res = await fetchFn(`${PAYCOMET_REST_BASE_URL}${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "PAYCOMET-API-TOKEN": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = (await res.json()) as T;
    return data;
  };

  return {
    isConfigured,
    terminal,
    jetId,
    testMode,
    merchantCode: options.merchantCode,
    password: options.password,
    signReturnToken,
    verifyReturnToken,
    addUser(jetToken: string) {
      return postJson<SabadellAddUserResponse>("/v1/cards", {
        terminal,
        jetToken,
      });
    },
    executePurchase(input: SabadellExecutePurchaseInput) {
      const cleanIp =
        input.originalIp && input.originalIp !== "unknown" ? input.originalIp : "127.0.0.1";
      return postJson<SabadellExecutePurchaseResponse>("/v1/payments", {
        payment: {
          terminal,
          amount: String(input.amountCents),
          idUser: input.idUser,
          tokenUser: input.tokenUser,
          order: input.orderId,
          methodId: "1",
          originalIp: cleanIp,
          currency: "EUR",
          secure: forceNonSecure ? 0 : 1,
          userInteraction: 1,
          urlOk: input.urlOk.slice(0, 255),
          urlKo: input.urlKo.slice(0, 255),
          ...(input.productDescription
            ? { productDescription: input.productDescription.slice(0, 128) }
            : {}),
          ...(input.customerEmail || input.customerId
            ? {
                merchantData: {
                  customer: {
                    ...(input.customerId ? { id: input.customerId } : {}),
                    ...(input.customerEmail ? { email: input.customerEmail } : {}),
                  },
                },
              }
            : {}),
        },
      });
    },
    orderInfo(orderId: string) {
      return postJson<SabadellOrderInfoResponse>(
        `/v1/payments/${encodeURIComponent(orderId)}/info`,
        {
          payment: {
            order: orderId,
            terminal,
          },
        },
      );
    },
  };
}
