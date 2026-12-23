import { createHmac, randomBytes, randomUUID } from "node:crypto";
import {
  desktopActorKindSchema,
  desktopAdminLevelSchema,
  formatDesktopSubject,
  resolveDesktopActorKind,
  type DesktopActorKind,
  type DesktopAdminLevel,
} from "@in-and-out/domain";
import { constantTimeEqualUtf8 } from "../security/constantTime.js";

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

  const signSession = (actor: DesktopTokenActorInput, nowMs = Date.now()): SignedDesktopSession =>
    signDesktopSessionToken(actor, hmacSecret, nowMs);

  return {
    signSession,
    signToken(actor, nowMs = Date.now()) {
      return signSession(actor, nowMs).token;
    },
    verifyToken(token, nowMs = Date.now()) {
      return verifyDesktopSessionToken(token, hmacSecret, nowMs);
    },
  };
}

function computeDesktopTokenSignature(encodedPayload: string, hmacSecret: string): string {
  return createHmac("sha256", hmacSecret)
    .update(`desktop-session:v1:${encodedPayload}`)
    .digest("base64url");
}

function signDesktopSessionToken(
  actor: DesktopTokenActorInput,
  hmacSecret: string,
  nowMs: number,
): SignedDesktopSession {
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

  const sig = computeDesktopTokenSignature(encodedPayload, hmacSecret);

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
}

function verifyDesktopSessionToken(
  token: string,
  hmacSecret: string,
  nowMs: number,
): DesktopSessionPayload | null {
  const tokenParts = splitSignedDesktopToken(token);
  if (!tokenParts) return null;

  const expectedSig = computeDesktopTokenSignature(tokenParts.encodedPayload, hmacSecret);
  if (!constantTimeEqualUtf8(expectedSig, tokenParts.sigPart)) {
    return null;
  }

  const parsedPayload = decodeRawDesktopTokenPayload(tokenParts.encodedPayload);
  if (!parsedPayload) return null;

  return validateDesktopTokenPayload(parsedPayload, nowMs);
}

function splitSignedDesktopToken(
  token: string,
): { encodedPayload: string; sigPart: string } | null {
  const trimmed = token.trim();
  const dotIndex = trimmed.indexOf(".");
  if (dotIndex <= 0) return null;

  const encodedPayload = trimmed.slice(0, dotIndex);
  const sigPart = trimmed.slice(dotIndex + 1);
  if (!encodedPayload || sigPart.length < 32) return null;

  return { encodedPayload, sigPart };
}

function decodeRawDesktopTokenPayload(encodedPayload: string): RawDesktopTokenPayload | null {
  try {
    const decoded: unknown = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (!decoded || typeof decoded !== "object") return null;
    return decoded as RawDesktopTokenPayload;
  } catch {
    return null;
  }
}

function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function validateDesktopTokenPayload(
  parsed: RawDesktopTokenPayload,
  nowMs: number,
): DesktopSessionPayload | null {
  if (parsed.v !== 1) return null;

  const iat = readFiniteNumber(parsed.iat);
  const exp = readFiniteNumber(parsed.exp);
  if (iat === null || exp === null || exp < nowMs) {
    return null;
  }

  const identity = parseDesktopTokenIdentity(parsed);
  if (!identity) return null;

  return { ...identity, iat, exp };
}

function parseDesktopTokenIdentity(
  parsed: RawDesktopTokenPayload,
): Omit<DesktopSessionPayload, "iat" | "exp"> | null {
  const sid = readTrimmedString(parsed.sid);
  const userId = readTrimmedString(parsed.u);
  const subject = readTrimmedString(parsed.sub);
  const parsedKind = desktopActorKindSchema.safeParse(parsed.k);
  const parsedLevel = desktopAdminLevelSchema.safeParse(parsed.l);

  if (!sid || !userId || !parsedKind.success || !parsedLevel.success) {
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
  };
}
