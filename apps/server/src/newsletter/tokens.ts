import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NewsletterLocale } from "@in-and-out/domain";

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

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

interface RawTokenPayload {
  a?: unknown;
  e?: unknown;
  l?: unknown;
  exp?: unknown;
}

/** Creates an HMAC-SHA256 signer/verifier for newsletter confirmation and one-click unsubscribe tokens. */
export function createNewsletterTokenService(secret?: string): NewsletterTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  const sign = (
    action: NewsletterTokenAction,
    email: string,
    locale: NewsletterLocale,
    ttlMs: number,
    nowMs = Date.now(),
  ): string => {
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

    const sig = createHmac("sha256", hmacSecret)
      .update(`newsletter:${encodedPayload}`)
      .digest("hex")
      .slice(0, 32);

    return `${encodedPayload}.${sig}`;
  };

  return {
    signConfirmToken(email, locale, nowMs = Date.now()) {
      return sign("confirm", email, locale, CONFIRM_TOKEN_TTL_MS, nowMs);
    },
    signUnsubscribeToken(email, locale, nowMs = Date.now()) {
      return sign("unsubscribe", email, locale, UNSUBSCRIBE_TOKEN_TTL_MS, nowMs);
    },
    verifyToken(token, expectedAction, nowMs = Date.now()) {
      const trimmed = token.trim();
      const dotIndex = trimmed.indexOf(".");
      if (dotIndex <= 0) return null;

      const encodedPayload = trimmed.slice(0, dotIndex);
      const sigPart = trimmed.slice(dotIndex + 1);
      if (!encodedPayload || sigPart.length !== 32) return null;

      const expectedSig = createHmac("sha256", hmacSecret)
        .update(`newsletter:${encodedPayload}`)
        .digest("hex")
        .slice(0, 32);

      if (!constantTimeEquals(expectedSig, sigPart)) {
        return null;
      }

      try {
        const parsed = JSON.parse(
          Buffer.from(encodedPayload, "base64url").toString("utf8"),
        ) as RawTokenPayload;
        const action = parsed.a === "confirm" || parsed.a === "unsubscribe" ? parsed.a : null;
        const email = typeof parsed.e === "string" ? parsed.e.trim().toLowerCase() : "";
        const locale = parsed.l === "en" ? "en" : parsed.l === "es" ? "es" : null;
        const exp = typeof parsed.exp === "number" ? parsed.exp : Number.NaN;

        if (!action || !email || !locale || !Number.isFinite(exp)) return null;
        if (expectedAction && action !== expectedAction) return null;
        if (exp < nowMs) return null;

        return { action, email, locale, exp };
      } catch {
        return null;
      }
    },
  };
}
