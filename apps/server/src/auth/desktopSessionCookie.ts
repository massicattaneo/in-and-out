import type { DesktopActorKind } from "@in-and-out/domain";
import type { DesktopSessionPayload, DesktopSessionTokenService } from "./desktopSessionToken.js";

export const ADMIN_SESSION_COOKIE = "inout_admin_session";
export const CENTER_SESSION_COOKIE = "inout_center_session";
export const WORKER_SESSION_COOKIE = "inout_worker_session";

const DESKTOP_SESSION_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export type DesktopCookieAuthMode = "admin" | "desktop" | "worker";

export function cookieNameForActorKind(kind: DesktopActorKind): string {
  switch (kind) {
    case "admin":
      return ADMIN_SESSION_COOKIE;
    case "center":
      return CENTER_SESSION_COOKIE;
    case "worker":
      return WORKER_SESSION_COOKIE;
  }
}

export function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader || authHeader.length < 7) return null;
  if (authHeader.slice(0, 6).toLowerCase() !== "bearer") return null;
  const rest = authHeader.slice(6);
  if (rest.trimStart() === rest) return null;
  return rest.trim() || null;
}

export function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies.set(key, decodeURIComponent(rawValue));
    } catch {
      cookies.set(key, rawValue);
    }
  }
  return cookies;
}

function cookieNamesForMode(mode: DesktopCookieAuthMode): readonly string[] {
  switch (mode) {
    case "admin":
      return [ADMIN_SESSION_COOKIE];
    case "desktop":
      return [CENTER_SESSION_COOKIE, ADMIN_SESSION_COOKIE];
    case "worker":
      return [WORKER_SESSION_COOKIE];
  }
}

/**
 * Resolves a verified desktop session from either `Authorization: Bearer <token>` (for tests /
 * non-browser clients) or the HttpOnly session cookies allowed for the given auth mode:
 * - `admin`: `inout_admin_session` only
 * - `desktop` (center): `inout_center_session`, falling back to `inout_admin_session`
 * - `worker`: `inout_worker_session` only
 */
export function resolveDesktopSessionFromRequest(
  headers: Headers,
  tokenService: DesktopSessionTokenService,
  mode: DesktopCookieAuthMode,
  nowMs?: number,
): DesktopSessionPayload | null {
  const bearer = extractBearerToken(headers);
  if (bearer) {
    const verified = tokenService.verifyToken(bearer, nowMs);
    if (verified) return verified;
  }

  const cookies = parseCookieHeader(headers.get("cookie"));
  if (cookies.size === 0) return null;

  for (const cookieName of cookieNamesForMode(mode)) {
    const rawToken = cookies.get(cookieName);
    if (!rawToken) continue;
    const verified = tokenService.verifyToken(rawToken, nowMs);
    if (verified) return verified;
  }

  return null;
}

export function isHttpsRequest(headers: Headers, requestUrl?: string): boolean {
  const forwardedProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https") return true;
  if (forwardedProto === "http") return false;
  return Boolean(requestUrl?.startsWith("https://"));
}

export function resolveCookieDomain(override?: string): string | undefined {
  const raw = override ?? process.env.COOKIE_DOMAIN;
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

export interface DesktopCookieSerializeOptions {
  secure: boolean;
  domain?: string;
  maxAgeSeconds?: number;
}

export function serializeDesktopSessionCookie(
  kind: DesktopActorKind,
  token: string,
  options: DesktopCookieSerializeOptions,
): string {
  const name = cookieNameForActorKind(kind);
  const maxAge = options.maxAgeSeconds ?? DESKTOP_SESSION_COOKIE_MAX_AGE_SECONDS;
  const parts = [`${name}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (options.domain) {
    parts.push(`Domain=${options.domain}`);
  }
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function serializeClearDesktopSessionCookie(
  kind: DesktopActorKind,
  options: Omit<DesktopCookieSerializeOptions, "maxAgeSeconds">,
): string {
  return serializeDesktopSessionCookie(kind, "", {
    ...options,
    maxAgeSeconds: 0,
  });
}
