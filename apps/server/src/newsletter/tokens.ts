import { createHmac, randomBytes } from "node:crypto";
import type { NewsletterLocale } from "@in-and-out/domain";
import { constantTimeEqualUtf8 } from "../security/constantTime.js";

export type NewsletterTokenAction = "confirm" | "unsubscribe";

export interface NewsletterTokenPayload {
  action: NewsletterTokenAction;
  email: string;
  locale: NewsletterLocale;
  exp: number;
}

export interface NewsletterTokenService {
  signConfirmToken: (email: string, locale: NewsletterLocale, nowMs?: number) => string;
  signUnsubscribeToken: (email: string, locale: NewsletterLocale, nowMs?: number) => string;
  verifyToken: (
    token: string,
    expectedAction?: NewsletterTokenAction,
    nowMs?: number,
  ) => NewsletterTokenPayload | null;
}

const CONFIRM_TOKEN_TTL_MS = 48 * 60 * 60 * 1000;
const UNSUBSCRIBE_TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000;

interface RawTokenPayload {
  a?: unknown;
  e?: unknown;
  l?: unknown;
  exp?: unknown;
}

interface SignNewsletterTokenParams {
  hmacSecret: string;
  action: NewsletterTokenAction;
  email: string;
  locale: NewsletterLocale;
  ttlMs: number;
  nowMs: number;
}

interface VerifyNewsletterTokenParams {
  hmacSecret: string;
  token: string;
  expectedAction?: NewsletterTokenAction;
  nowMs: number;
}

function computeTokenSignature(hmacSecret: string, encodedPayload: string): string {
  return createHmac("sha256", hmacSecret)
    .update(`newsletter:${encodedPayload}`)
    .digest("hex")
    .slice(0, 32);
}

function signNewsletterToken(params: SignNewsletterTokenParams): string {
  const { hmacSecret, action, email, locale, ttlMs, nowMs } = params;
  const normalizedEmail = email.trim().toLowerCase();
  const encodedPayload = Buffer.from(
    JSON.stringify({
      a: action,
      e: normalizedEmail,
      l: locale,
      exp: Math.trunc(nowMs + ttlMs),
    }),
    "utf8",
  ).toString("base64url");

  const sig = computeTokenSignature(hmacSecret, encodedPayload);
  return `${encodedPayload}.${sig}`;
}

function splitSignedToken(token: string): { encodedPayload: string; sigPart: string } | null {
  const trimmed = token.trim();
  const dotIndex = trimmed.indexOf(".");
  if (dotIndex <= 0) return null;

  const encodedPayload = trimmed.slice(0, dotIndex);
  const sigPart = trimmed.slice(dotIndex + 1);
  if (!encodedPayload || sigPart.length !== 32) return null;

  return { encodedPayload, sigPart };
}

function parseTokenAction(value: unknown): NewsletterTokenAction | null {
  return value === "confirm" || value === "unsubscribe" ? value : null;
}

function parseTokenLocale(value: unknown): NewsletterLocale | null {
  return value === "en" || value === "es" ? value : null;
}

function parseTokenPayload(encodedPayload: string): NewsletterTokenPayload | null {
  let parsed: RawTokenPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as RawTokenPayload;
  } catch {
    return null;
  }

  const action = parseTokenAction(parsed.a);
  const email = typeof parsed.e === "string" ? parsed.e.trim().toLowerCase() : "";
  const locale = parseTokenLocale(parsed.l);
  const exp = typeof parsed.exp === "number" ? parsed.exp : Number.NaN;

  if (!action || !email || !locale || !Number.isFinite(exp)) return null;
  return { action, email, locale, exp };
}

function verifyNewsletterToken(params: VerifyNewsletterTokenParams): NewsletterTokenPayload | null {
  const { hmacSecret, token, expectedAction, nowMs } = params;
  const parts = splitSignedToken(token);
  if (!parts) return null;

  const expectedSig = computeTokenSignature(hmacSecret, parts.encodedPayload);
  if (!constantTimeEqualUtf8(expectedSig, parts.sigPart)) return null;

  const payload = parseTokenPayload(parts.encodedPayload);
  if (!payload) return null;
  if (expectedAction && payload.action !== expectedAction) return null;
  if (payload.exp < nowMs) return null;

  return payload;
}

/** Creates an HMAC-SHA256 signer/verifier for newsletter confirmation and one-click unsubscribe tokens. */
export function createNewsletterTokenService(secret?: string): NewsletterTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  return {
    signConfirmToken(email, locale, nowMs = Date.now()) {
      return signNewsletterToken({
        hmacSecret,
        action: "confirm",
        email,
        locale,
        ttlMs: CONFIRM_TOKEN_TTL_MS,
        nowMs,
      });
    },
    signUnsubscribeToken(email, locale, nowMs = Date.now()) {
      return signNewsletterToken({
        hmacSecret,
        action: "unsubscribe",
        email,
        locale,
        ttlMs: UNSUBSCRIBE_TOKEN_TTL_MS,
        nowMs,
      });
    },
    verifyToken(token, expectedAction, nowMs = Date.now()) {
      return verifyNewsletterToken({ hmacSecret, token, expectedAction, nowMs });
    },
  };
}
