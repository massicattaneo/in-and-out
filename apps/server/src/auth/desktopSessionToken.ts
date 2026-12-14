import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import {
  desktopActorKindSchema,
  desktopAdminLevelSchema,
  formatDesktopSubject,
  resolveDesktopActorKind,
  type DesktopActorKind,
  type DesktopAdminLevel,
} from "@in-and-out/domain";

export interface DesktopSessionPayload {
  sid: string;
  userId: string;
  kind: DesktopActorKind;
  adminLevel: DesktopAdminLevel;
  subject: string;
  iat: number;
  exp: number;
}

export interface DesktopTokenActorInput {
  userId: string;
  adminLevel: DesktopAdminLevel;
  sid?: string;
}

export interface SignedDesktopSession {
  token: string;
  payload: DesktopSessionPayload;
}

export interface DesktopSessionTokenService {
  signSession: (actor: DesktopTokenActorInput, nowMs?: number) => SignedDesktopSession;
  signToken: (actor: DesktopTokenActorInput, nowMs?: number) => string;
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
  v?: unknown;
  sid?: unknown;
  u?: unknown;
  k?: unknown;
  l?: unknown;
  sub?: unknown;
  iat?: unknown;
  exp?: unknown;
}

/** Creates a full 256-bit HMAC-SHA256 signer/verifier for desktop OTP session bearer tokens. */
export function createDesktopSessionTokenService(secret?: string): DesktopSessionTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  const signSession = (actor: DesktopTokenActorInput, nowMs = Date.now()): SignedDesktopSession => {
    const userId = actor.userId.trim();
    const kind = resolveDesktopActorKind(actor.adminLevel);
    const subject = formatDesktopSubject(kind, userId);
    const sid = actor.sid?.trim() || randomUUID();
    const iat = Math.trunc(nowMs);
    const exp = Math.trunc(nowMs + DESKTOP_SESSION_TTL_MS);

    const encodedPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        sid,
        u: userId,
        k: kind,
        l: actor.adminLevel,
        sub: subject,
        iat,
        exp,
      }),
      "utf8",
    ).toString("base64url");

    const sig = createHmac("sha256", hmacSecret)
      .update(`desktop-session:v1:${encodedPayload}`)
      .digest("base64url");

    return {
      token: `${encodedPayload}.${sig}`,
      payload: {
        sid,
        userId,
        kind,
        adminLevel: actor.adminLevel,
        subject,
        iat,
        exp,
      },
    };
  };

  return {
    signSession,
    signToken(actor, nowMs = Date.now()) {
      return signSession(actor, nowMs).token;
    },
    verifyToken(token, nowMs = Date.now()) {
      const trimmed = token.trim();
      const dotIndex = trimmed.indexOf(".");
      if (dotIndex <= 0) return null;

      const encodedPayload = trimmed.slice(0, dotIndex);
      const sigPart = trimmed.slice(dotIndex + 1);
      if (!encodedPayload || sigPart.length < 32) return null;

      const expectedSig = createHmac("sha256", hmacSecret)
        .update(`desktop-session:v1:${encodedPayload}`)
        .digest("base64url");

      if (!constantTimeEquals(expectedSig, sigPart)) {
        return null;
      }

      try {
        const parsed = JSON.parse(
          Buffer.from(encodedPayload, "base64url").toString("utf8"),
        ) as RawDesktopTokenPayload;
        if (parsed.v !== 1) return null;

        const sid = typeof parsed.sid === "string" ? parsed.sid.trim() : "";
        const userId = typeof parsed.u === "string" ? parsed.u.trim() : "";
        const parsedKind = desktopActorKindSchema.safeParse(parsed.k);
        const parsedLevel = desktopAdminLevelSchema.safeParse(parsed.l);
        const subject = typeof parsed.sub === "string" ? parsed.sub.trim() : "";
        const iat = typeof parsed.iat === "number" ? parsed.iat : Number.NaN;
        const exp = typeof parsed.exp === "number" ? parsed.exp : Number.NaN;

        if (
          !sid ||
          !userId ||
          !parsedKind.success ||
          !parsedLevel.success ||
          !Number.isFinite(iat) ||
          !Number.isFinite(exp) ||
          exp < nowMs
        ) {
          return null;
        }

        if (resolveDesktopActorKind(parsedLevel.data) !== parsedKind.data) {
          return null;
        }
        if (subject !== formatDesktopSubject(parsedKind.data, userId)) {
          return null;
        }

        return {
          sid,
          userId,
          kind: parsedKind.data,
          adminLevel: parsedLevel.data,
          subject,
          iat,
          exp,
        };
      } catch {
        return null;
      }
    },
  };
}
