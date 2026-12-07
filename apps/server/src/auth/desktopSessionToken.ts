import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface DesktopSessionPayload {
  userId: string;
  exp: number;
}

export interface DesktopSessionTokenService {
  signToken: (userId: string, nowMs?: number) => string;
  verifyToken: (token: string, nowMs?: number) => DesktopSessionPayload | null;
}

const DESKTOP_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

interface RawDesktopTokenPayload {
  u?: unknown;
  exp?: unknown;
}

/** Creates an HMAC-SHA256 signer/verifier for desktop OTP session bearer tokens. */
export function createDesktopSessionTokenService(secret?: string): DesktopSessionTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  return {
    signToken(userId, nowMs = Date.now()) {
      const cleanUserId = userId.trim();
      const encodedPayload = Buffer.from(
        JSON.stringify({
          u: cleanUserId,
          exp: Math.trunc(nowMs + DESKTOP_SESSION_TTL_MS),
        }),
        "utf8",
      ).toString("base64url");

      const sig = createHmac("sha256", hmacSecret)
        .update(`desktop-session:${encodedPayload}`)
        .digest("hex")
        .slice(0, 32);

      return `${encodedPayload}.${sig}`;
    },
    verifyToken(token, nowMs = Date.now()) {
      const trimmed = token.trim();
      const dotIndex = trimmed.indexOf(".");
      if (dotIndex <= 0) return null;

      const encodedPayload = trimmed.slice(0, dotIndex);
      const sigPart = trimmed.slice(dotIndex + 1);
      if (!encodedPayload || sigPart.length !== 32) return null;

      const expectedSig = createHmac("sha256", hmacSecret)
        .update(`desktop-session:${encodedPayload}`)
        .digest("hex")
        .slice(0, 32);

      if (!constantTimeEquals(expectedSig, sigPart)) {
        return null;
      }

      try {
        const parsed = JSON.parse(
          Buffer.from(encodedPayload, "base64url").toString("utf8"),
        ) as RawDesktopTokenPayload;
        const userId = typeof parsed.u === "string" ? parsed.u.trim() : "";
        const exp = typeof parsed.exp === "number" ? parsed.exp : NaN;
        if (!userId || !Number.isFinite(exp) || exp < nowMs) return null;
        return { userId, exp };
      } catch {
        return null;
      }
    },
  };
}
